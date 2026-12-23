import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { zipSync, strToU8 } from "fflate";
const shell = "<!doctype html>" + document.documentElement.outerHTML,
  app = document.querySelector("#app"),
  packed = JSON.parse(document.querySelector("#packed").textContent);
const id = () => crypto.randomUUID(),
  room = (name) => ({
    name,
    id: id(),
    chapter: "Chapter 1",
    tint: "#23434a",
    bg: "",
    music: "",
    objects: [],
    x: 120,
    y: 280,
  }),
  entity = (kind, name, x, y) => ({
    kind,
    name,
    x,
    y,
    id: id(),
    w: 120,
    h: 60,
    target: "",
    model: "",
    hp: 30,
    damage: 5,
    reward: "",
    enter: false,
    events: [],
  });
function fresh() {
  let a = room("Transit hall"),
    b = room("Signal room"),
    k = entity("Item", "Brass key", 300, 354),
    d = entity("Door", "Control door", 790, 166),
    w = entity("Wall", "Ticket desk", 460, 220),
    e = entity("Enemy", "Sentinel", 500, 330),
    c = entity("Event", "Transmitter", 820, 188);
  w.w = 245;
  w.h = 108;
  d.target = b.id;
  d.events = [
    { op: "Require", value: k.name },
    { op: "Say", value: "The lock clicks open." },
  ];
  c.events = [
    { op: "Require", value: "Fuse" },
    { op: "End", value: "Signal restored. The last train is on its way." },
  ];
  e.reward = "Fuse";
  a.objects = [k, d, w];
  b.objects = [e, c];
  return {
    version: 1,
    title: "The last train",
    rooms: [a, b],
    start: a.id,
    models: [],
    sounds: [],
    calls: [],
    items: [
      { id: id(), name: "Sidearm", type: "Weapon", power: 12 },
      { id: id(), name: "Field vest", type: "Armor", power: 2 },
      { id: id(), name: "Pulse", type: "Ability", power: 24 },
    ],
    health: 100,
    energy: 3,
  };
}
let saving;
window.studioDesktop?.onSave((state) => {
  if (state === "completed") {
    if (saving === JSON.stringify(p)) dirty = false;
    tip("Saved to disk");
  } else tip("Save " + state);
  saving = null;
});
let p = packed || fresh(),
  tab = "Field",
  r = p.rooms[0],
  obj = r.objects[0],
  selected = {},
  undo = [],
  redo = [],
  timer,
  game,
  cleanup = [],
  msgTimer,
  dirty = false;
const $ = (tag, parent, txt, cls) => {
  let n = document.createElement(tag);
  if (txt != null) n.textContent = txt;
  if (cls) n.className = cls;
  parent.append(n);
  return n;
};
function tip(t) {
  let n = document.querySelector("#note");
  n.textContent = t;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => (n.textContent = ""), 6000);
}
function btn(parent, t, f, cl) {
  let b = $("button", parent, t, cl);
  b.onclick = async () => {
    try {
      await f();
    } catch (e) {
      tip(e.message);
    }
  };
  return b;
}
const row = (n) => $("div", n, null, "row"),
  card = (n) => $("div", n, null, "card"),
  h = (n, t) => $("h3", n, t),
  hint = (n, t) => $("p", n, t);
function mark() {
  undo.push(structuredClone(p));
  if (undo.length > 25) undo.shift();
  redo = [];
  dirty = true;
}
function edit(f) {
  mark();
  f();
  render();
}
function load(data) {
  let current = r.id,
    who = obj?.id;
  p = data;
  r = p.rooms.find((a) => a.id === current) || p.rooms[0];
  obj = r.objects.find((a) => a.id === who);
  render();
}
function history(a, b) {
  if (a.length) {
    b.push(p);
    dirty = true;
    load(a.pop());
  }
}
function field(n, t, o, key, options, after = render) {
  let label = $("label", n, t),
    v = o[key],
    input = $(
      Array.isArray(options)
        ? "select"
        : options === "textblock"
          ? "textarea"
          : "input",
      label,
    );
  if (Array.isArray(options))
    for (let x of options) input.add(new Option(x.name ?? x, x.id ?? x));
  else if (typeof v === "number") input.type = "number";
  else if (typeof v === "boolean") {
    input.type = "checkbox";
    input.checked = v;
  } else if (options === "color") input.type = "color";
  input.value = v ?? "";
  input.onchange = () => {
    mark();
    o[key] =
      typeof v === "number"
        ? Number(input.value)
        : typeof v === "boolean"
          ? input.checked
          : input.value;
    after();
  };
  return input;
}
function pick(accept, handle) {
  let f = document.createElement("input");
  f.type = "file";
  f.accept = accept;
  f.onchange = async () => {
    try {
      if (f.files[0]) await handle(f.files[0]);
    } catch (e) {
      tip(e.message);
    }
  };
  f.click();
}
function data(file) {
  return new Promise((resolve, reject) => {
    let reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function save(name, body) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const none = (list) => [{ name: "— None —", id: "" }, ...list],
  safe = (s) => s.replace(/[^a-z0-9_-]/gi, "_").slice(0, 52) || "project";
function issues() {
  let errors = [],
    seen = new Set([p.start]);
  if (!p.rooms.some((x) => x.id === p.start))
    errors.push("Choose a starting room.");
  for (let a of p.rooms) {
    if (blocked(a, a.x, a.y)) errors.push(a.name + " • Spawn blocked");
    for (let o of a.objects) {
      if (o.kind === "Door" && !p.rooms.some((x) => x.id === o.target))
        errors.push(a.name + " • Link " + o.name);
      if (o.model && !p.models.some((x) => x.id === o.model))
        errors.push(o.name + " • Missing model");
      for (let s of o.events)
        if (
          (s.op === "Go" && !p.rooms.some((x) => x.id === s.value)) ||
          (s.op === "Sound" && !p.sounds.some((x) => x.id === s.value))
        )
          errors.push(o.name + " • Missing " + s.op + " target");
    }
  }
  for (let i = 0; i < p.rooms.length; i++)
    for (let a of p.rooms)
      if (seen.has(a.id))
        for (let o of a.objects) {
          if (o.kind === "Door") seen.add(o.target);
          for (let s of o.events) if (s.op === "Go") seen.add(s.value);
        }
  for (let a of p.rooms)
    if (!seen.has(a.id)) errors.push(a.name + " • Unreachable from start");
  return errors;
}
function playable() {
  return shell.replace(
    ">null</script>",
    () => ">" + JSON.stringify(p).replaceAll("<", "\\u003c") + "</script>",
  );
}
function exportZip() {
  let files = {
    "project.json": strToU8(JSON.stringify(p)),
    "Play.html": strToU8(playable()),
  };
  let text = "format = 2\n";
  for (let c of p.calls) {
    text +=
      "\n[studio/" +
      c.id +
      "]\ncaller = " +
      c.caller +
      "\nkind = story\ntone = serious\nday = " +
      c.day +
      "\npriority = 20\nonce = yes\n";
    for (let [i, line] of c.lines.split(/\r?\n/).entries())
      if (line.trim())
        text += (i % 2 ? "aya: " : "them: ") + line.trim() + "\n";
  }
  if (p.calls.length)
    files["pe_calls/" + safe(p.title) + ".txt"] = strToU8(text);
  for (let m of p.models)
    if (m.ext === "glb")
      files["costumes/" + safe(m.name) + "_" + m.id.slice(0, 6) + ".glb"] =
        new Uint8Array(awaitBytes(m.src));
  files["README.txt"] = strToU8(
    "Open Play.html offline. Open project.json in Expansion Studio to edit. Copy pe_calls to the PC profile. Place compatible GLBs from costumes in F1 > Import > Open the folder and scan. The studio campaign runs inside Play.html only.",
  );
  save(safe(p.title) + ".zip", zipSync(files, { level: 3 }));
}
function awaitBytes(src) {
  return Uint8Array.from(atob(src.split(",")[1]), (c) => c.charCodeAt(0))
    .buffer;
}
function verify(v) {
  if (v?.version !== 1 || !v.rooms?.length)
    throw Error("Expected a Studio v1 project.");
  for (let a of [v.rooms, v.models, v.items, v.sounds, v.calls])
    for (let x of a) {
      if (typeof x.name !== "string" || !/^[-\w]+$/.test(x.id))
        throw Error("Invalid record");
    }
  for (let a of v.rooms) {
    if (a.bg && !/^data:image\/(png|jpeg|webp);base64,/.test(a.bg))
      throw Error("Embedded images only");
    for (let o of a.objects)
      if (!Array.isArray(o.events)) throw Error("Invalid events");
  }
  for (let a of [...v.models, ...v.sounds])
    if (a.src && !a.src.startsWith("data:"))
      throw Error("Embedded assets only");
  return v;
}
function render() {
  cleanup.splice(0).forEach((f) => f());
  app.replaceChildren();
  if (game) return playView();
  if (packed) {
    let a = $("article", app);
    a.id = "play";
    $("h2", a, p.title);
    btn(a, "Start campaign", () => start(p.start), "primary");
    return;
  }
  let bar = $("header", app);
  $("strong", bar, "◈  Expansion Studio");
  $("i", bar, p.title, "grow");
  btn(bar, "New", () => {
    if (confirm("Start a blank project? Save your current work first.")) {
      let v = fresh();
      v.rooms = [room("First room")];
      v.start = v.rooms[0].id;
      v.title = "Untitled";
      mark();
      load(v);
    }
  });
  btn(bar, "Open", () =>
    pick(".json", async (file) => {
      let v = verify(JSON.parse(await file.text()));
      mark();
      load(v);
    }),
  );
  btn(bar, "Save", () => {
    saving = JSON.stringify(p);
    save(safe(p.title) + ".json", saving);
    if (!window.studioDesktop) dirty = false;
  });
  btn(bar, "↶", () => history(undo, redo)).disabled = !undo.length;
  btn(bar, "↷", () => history(redo, undo)).disabled = !redo.length;
  btn(bar, "Export ZIP", () => {
    let faults = issues();
    if (
      !faults.length ||
      confirm(faults.join("\n") + "\nExport with warnings?")
    )
      exportZip();
  });
  btn(bar, "▶ Playtest", () => start(p.start), "primary");
  let nav = $("nav", app),
    tabs = [
      "Field",
      "Events",
      "Campaign",
      "Models",
      "Music",
      "Sounds",
      "Equipment",
      "Calls",
    ];
  tabs.forEach((t) =>
    btn(
      nav,
      t,
      () => {
        tab = t;
        render();
      },
      t === tab ? "active" : "",
    ),
  );
  let main = $("main", app),
    left = $("aside", main),
    mid = $("article", main),
    right = $("aside", main);
  if (["Field", "Events", "Campaign"].includes(tab)) {
    h(left, "Campaign rooms");
    for (let a of p.rooms)
      btn(
        left,
        (p.start === a.id ? "◆ " : "") + a.name,
        () => {
          r = a;
          obj = a.objects[0];
          render();
        },
        r === a ? "active" : "",
      );
    btn(left, "＋ Add room", () =>
      edit(() => {
        r = room("Room " + (p.rooms.length + 1));
        p.rooms.push(r);
        obj = null;
      }),
    );
    h(left, "In this room");
    for (let o of r.objects)
      btn(
        left,
        o.name,
        () => {
          obj = o;
          render();
        },
        o === obj ? "active" : "",
      );
    if (tab === "Campaign") {
      $("h2", mid, "Campaign map");
      field(right, "Title", p, "title");
      field(right, "First room", p, "start", p.rooms);
      field(right, "Starting HP", p, "health");
      field(right, "Ability charges", p, "energy");
      for (let a of p.rooms) {
        let box = card(mid);
        h(box, a.chapter);
        btn(box, a.name, () => {
          r = a;
          obj = null;
          tab = "Field";
          render();
        });
        for (let o of a.objects)
          if (o.kind === "Door")
            hint(
              box,
              o.name +
                " → " +
                (p.rooms.find((x) => x.id === o.target)?.name || "Unlinked"),
            );
      }
      h(right, "Validation");
      hint(right, issues().join("\n") || "Room links and spawns look good.");
      return;
    }
    if (tab === "Events") return events(mid, right);
    fieldView(mid, right);
    return;
  }
  library(left, mid, right);
}
const colors = {
  Door: "#75c8ff",
  Enemy: "#ff877a",
  Event: "#cbafff",
  Item: "#f9cf75",
  NPC: "#79e1be",
  Wall: "#77899a",
  Spawn: "#fff",
};
function blocked(a, x, y) {
  return (
    x < 10 ||
    x > 950 ||
    y < 10 ||
    y > 530 ||
    a.objects.some(
      (o) =>
        o.kind === "Wall" &&
        Math.abs(o.x - x) < o.w / 2 + 9 &&
        Math.abs(o.y - y) < o.h / 2 + 9,
    )
  );
}
function draw(n, a) {
  let cv = $("canvas", n);
  cv.width = 960;
  cv.height = 540;
  cv.id = "field";
  let g = cv.getContext("2d"),
    img = new Image();
  if (a.bg) {
    img.onload = paint;
    img.src = a.bg;
  }
  function paint() {
    g.fillStyle = a.tint;
    g.fillRect(0, 0, 960, 540);
    if (img.naturalWidth) g.drawImage(img, 0, 0, 960, 540);
    else {
      let grad = g.createRadialGradient(480, 205, 20, 480, 270, 530);
      grad.addColorStop(0, "#10172511");
      grad.addColorStop(1, "#020609cc");
      g.fillStyle = grad;
      g.fillRect(0, 0, 960, 540);
      g.strokeStyle = "#ffffff12";
      for (let i = 0; i < 960; i += 30) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, 540);
        g.moveTo(0, i);
        g.lineTo(960, i);
        g.stroke();
      }
    }
    for (let o of [
      ...a.objects,
      game
        ? { kind: "Spawn", name: "You", x: game.x, y: game.y }
        : { kind: "Spawn", name: "Start", x: a.x, y: a.y },
    ]) {
      if (game?.done.has(o.id) || (game && o.kind === "Event" && o.enter))
        continue;
      let c = colors[o.kind];
      g.save();
      g.translate(o.x, o.y);
      g.fillStyle = c;
      g.strokeStyle = c;
      if (o.kind === "Wall") {
        g.fillStyle = "#13212dc0";
        g.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
        g.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h);
      } else {
        g.beginPath();
        g.arc(0, 0, 17, 0, 7);
        g.fill();
        g.fillStyle = "#13212d";
        g.font = "bold 18px system-ui";
        g.textAlign = "center";
        g.fillText(
          {
            Spawn: "◆",
            Item: "+",
            Door: "↗",
            NPC: "…",
            Enemy: "!",
            Event: "?",
          }[o.kind],
          0,
          6,
        );
      }
      if (o === obj && !game) {
        g.strokeStyle = "white";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, 23, 0, 7);
        g.stroke();
      }
      if (o.kind !== "Wall") {
        g.font = "bold 16px system-ui";
        g.textAlign = "center";
        let w = g.measureText(o.name).width + 20,
          y = o.y < 60 ? 24 : -51,
          x = Math.max(w / 2 - o.x, Math.min(960 - o.x - w / 2, 0));
        g.fillStyle = "#0b111bdd";
        g.fillRect(x - w / 2, y, w, 24);
        g.fillStyle = c;
        g.fillText(o.name, x, y + 18);
      }
      g.restore();
    }
  }
  paint();
  return { cv, paint };
}
function fieldView(mid, right) {
  let top = row(mid);
  $("h2", top, r.name, "grow");
  btn(top, "Room settings", () => {
    obj = null;
    render();
  });
  btn(top, "▶ Test room", () => start(r.id));
  let { cv, paint } = draw(mid, r),
    drag;
  const pos = (e) => {
    let b = cv.getBoundingClientRect();
    return [
      Math.round(((e.clientX - b.x) * 960) / b.width),
      Math.round(((e.clientY - b.y) * 540) / b.height),
    ];
  };
  cv.onpointerdown = (e) => {
    let [x, y] = pos(e);
    obj = r.objects
      .slice()
      .reverse()
      .find((o) =>
        o.kind === "Wall"
          ? Math.abs(x - o.x) < o.w / 2 && Math.abs(y - o.y) < o.h / 2
          : Math.hypot(o.x - x, o.y - y) < 25,
      );
    drag = obj || (Math.hypot(x - r.x, y - r.y) < 24 ? r : null);
    if (drag) {
      mark();
      cv.setPointerCapture(e.pointerId);
    }
    paint();
  };
  cv.onpointermove = (e) => {
    if (drag) {
      let [x, y] = pos(e);
      drag.x = Math.min(950, Math.max(10, x));
      drag.y = Math.min(530, Math.max(10, y));
      paint();
    }
  };
  cv.onpointerup = cv.onpointercancel = () => {
    drag = null;
    render();
  };
  h(mid, "Place an object");
  let line = row(mid);
  for (let kind of Object.keys(colors).slice(0, -1))
    btn(line, "＋ " + kind, () =>
      edit(() => {
        obj = entity(kind, kind + " " + (r.objects.length + 1), 480, 270);
        r.objects.push(obj);
      }),
    ).style.color = colors[kind];
  hint(
    mid,
    "Drag markers to position them. Drag Start to set the entry point. Click empty space to edit the room. Walls block movement.",
  );
  if (!obj) {
    h(right, "Room settings");
    field(right, "Name", r, "name");
    field(right, "Chapter", r, "chapter");
    field(right, "Floor tint", r, "tint", "color");
    field(right, "Ambience", r, "music", none(p.sounds));
    btn(right, "Import background", () =>
      pick("image/png,image/jpeg,image/webp", async (f) => {
        let src = await data(f);
        edit(() => (r.bg = src));
      }),
    );
    if (r.bg) btn(right, "Clear image", () => edit(() => (r.bg = "")));
    if (p.rooms.length > 1)
      btn(
        right,
        "Delete room",
        () => {
          if (confirm("Remove room and its objects?"))
            edit(() => {
              p.rooms.splice(p.rooms.indexOf(r), 1);
              if (r.id === p.start) p.start = p.rooms[0].id;
              r = p.rooms[0];
            });
        },
        "danger",
      );
    return;
  }
  h(right, obj.kind);
  field(right, "Name", obj, "name");
  let xy = $("div", right, null, "cols");
  field(xy, "X", obj, "x");
  field(xy, "Y", obj, "y");
  if (obj.kind === "Door")
    field(right, "Destination", obj, "target", none(p.rooms));
  if (obj.kind === "Wall") {
    field(right, "Width", obj, "w");
    field(right, "Depth", obj, "h");
  } else {
    if (obj.kind === "Enemy") {
      field(right, "Health", obj, "hp");
      field(right, "Attack", obj, "damage");
      field(right, "Drop item", obj, "reward");
    }
    if (obj.kind === "Event") {
      obj.enter ??= false;
      field(right, "Run once on first room entry", obj, "enter");
    }
    field(right, "Portrait model", obj, "model", none(p.models));
    btn(right, "Edit events (" + obj.events.length + ")", () => {
      tab = "Events";
      render();
    });
  }
  btn(right, "Duplicate", () =>
    edit(() => {
      obj = { ...structuredClone(obj), id: id(), x: Math.min(940, obj.x + 45) };
      r.objects.push(obj);
    }),
  );
  btn(
    right,
    "Delete object",
    () =>
      edit(() => {
        r.objects.splice(r.objects.indexOf(obj), 1);
        obj = null;
      }),
    "danger",
  );
}
function events(mid, right) {
  $("h2", mid, obj?.name || "Choose an object");
  if (!obj || obj.kind === "Wall") {
    hint(mid, "Select an interactive object or add one in Field.");
    return;
  }
  hint(
    mid,
    "Commands run in order before the object’s default action. Require stops the sequence if an item or flag is missing.",
  );
  let list = obj.events,
    inputs = {
      Choice: "Ask a yes/no question (No exits)",
      Say: "Dialogue",
      Require: "Item or flag",
      Give: "Item",
      Take: "Item",
      Flag: "Flag",
      Sound: "Audio",
      Go: "Destination",
      Heal: "HP",
      Wait: "Seconds",
      Focus: "Camera target (None resets)",
      Walk: "Walk toward marker",
      Fade: "Darkness % (0 restores view)",
      End: "Closing text",
    };
  for (let [i, s] of list.entries()) {
    let box = card(mid),
      line = row(box);
    $("strong", line, i + 1 + "  " + s.op, "grow");
    for (let delta of [-1, 1])
      btn(line, delta > 0 ? "↓" : "↑", () =>
        edit(() => list.splice(i + delta, 0, ...list.splice(i, 1))),
      ).disabled = !list[i + delta];
    btn(line, "Remove", () => edit(() => list.splice(i, 1)));
    field(
      box,
      inputs[s.op],
      s,
      "value",
      s.op === "Go"
        ? none(p.rooms)
        : ["Focus", "Walk"].includes(s.op)
          ? none(r.objects)
          : s.op === "Sound"
            ? none(p.sounds)
            : ["Say", "End"].includes(s.op)
              ? "textblock"
              : null,
    );
  }
  h(right, "Add a command");
  for (let op of Object.keys(inputs))
    btn(right, "＋ " + op, () =>
      edit(() =>
        list.push({
          op,
          value:
            op === "Heal" ? 10 : op === "Wait" ? 1 : op === "Fade" ? 100 : "",
        }),
      ),
    );
  btn(right, "▶ Test room", () => start(r.id), "primary");
}
function library(left, mid, right) {
  let key = {
      Models: "models",
      Music: "sounds",
      Sounds: "sounds",
      Equipment: "items",
      Calls: "calls",
    }[tab],
    list = p[key],
    visible = list.filter((x) => key !== "sounds" || x.type === tab),
    item = visible.find((x) => x.id === selected[tab]) || visible[0];
  function add(x) {
    edit(() => {
      x.id = id();
      list.push(x);
      selected[tab] = x.id;
    });
  }
  h(left, tab);
  for (let x of visible)
    btn(
      left,
      x.name,
      () => {
        selected[tab] = x.id;
        render();
      },
      x === item ? "active" : "",
    );
  if (key === "items")
    btn(left, "＋ Add item", () =>
      add({ name: "New item", power: 5, type: "Weapon" }),
    );
  if (key === "calls")
    btn(left, "＋ Write call", () =>
      add({
        name: "New call",
        day: 1,
        caller: "Daniel",
        lines: "Are you there?\nI can hear you.",
      }),
    );
  if (tab === "Music")
    btn(left, "＋ New pattern", () =>
      add({
        name: "Loop",
        type: tab,
        bpm: 100,
        wave: "sine",
        notes: Array(128).fill(0),
        volume: 60,
        rate: 100,
        loop: true,
      }),
    );
  if (key === "sounds" || key === "models")
    btn(left, "＋ Import file", () =>
      pick(
        key === "models" ? ".obj,.fbx,.glb" : ".wav,.ogg,.mp3,.m4a",
        async (f) => {
          let src = await data(f);
          add({
            name: f.name.split(".")[0],
            src,
            ext: f.name.split(".").pop().toLowerCase(),
            type: tab,
            scale: 100,
            yaw: 0,
            clip: 0,
            volume: 75,
            rate: 100,
            loop: tab === "Music",
            from: 0,
            to: 0,
          });
        },
      ),
    );
  $("h2", mid, item?.name || tab);
  if (!item) {
    hint(
      mid,
      {
        Models:
          "Import a self-contained GLB, OBJ or FBX model to preview it and adjust its orientation.",
        Music: "Compose a loop or import a recording.",
        Sounds: "Import WAV, OGG, MP3 or M4A audio.",
        Calls: "Write a conversation for the PC port after a phone save.",
      }[tab],
    );
    return;
  }
  field(right, "Name", item, "name");
  if (key === "items") {
    field(right, "Type", item, "type", [
      "Weapon",
      "Armor",
      "Ability",
      "Medicine",
    ]);
    field(right, "Power", item, "power");
    hint(
      mid,
      "The highest-power weapon, armor and ability apply automatically in battle. Each medicine starts in your inventory.",
    );
    for (let a of list)
      hint(card(mid), a.name + "  ·  " + a.type + "  /  " + a.power);
  }
  if (key === "calls") {
    field(right, "Caller", item, "caller", [
      "Daniel",
      "Wayne",
      "Cathy",
      "Baker",
      "Maeda",
    ]);
    field(right, "Day", item, "day").max = 6;
    field(
      mid,
      "Alternating lines, starting with the caller",
      item,
      "lines",
      "textblock",
    ).rows = 6;
    item.lines
      .split("\n")
      .forEach((s, i) =>
        hint(card(mid), (i % 2 ? "Aya" : item.caller) + "  ·  " + s),
      );
    hint(right, "Export ZIP includes pe_calls text for the PC port.");
  }
  if (key === "models") modelView(mid, right, item);
  if (key === "sounds") audioView(mid, right, item);
  btn(
    right,
    "Remove " + item.name,
    () => edit(() => list.splice(list.indexOf(item), 1)),
    "danger",
  );
}

let ctx;
function sound(a) {
  if (!a) return () => {};
  ctx ??= new AudioContext();
  ctx.resume();
  let gain = ctx.createGain();
  gain.gain.value = Math.min(1, Math.max(0, a.volume / 100));
  gain.connect(ctx.destination);
  let stopped = false,
    handle,
    source;
  if (a.notes) {
    let step = 0,
      dt = 15 / Math.max(30, Math.min(300, a.bpm));
    function tick() {
      for (let j = 0; j < 8; j++)
        if (a.notes[j * 16 + step]) {
          let osc = ctx.createOscillator(),
            env = ctx.createGain();
          osc.frequency.value = [523, 494, 440, 392, 349, 330, 294, 262][j];
          osc.type = a.wave;
          osc.connect(env);
          env.connect(gain);
          env.gain.value = 0.18;
          env.gain.exponentialRampToValueAtTime(
            0.0001,
            ctx.currentTime + dt * 1.8,
          );
          osc.start();
          osc.stop(ctx.currentTime + dt * 2);
        }
      step = (step + 1) % 16;
      if (step || a.loop) handle = setTimeout(tick, dt * 1000);
    }
    tick();
  } else
    ctx
      .decodeAudioData(awaitBytes(a.src))
      .then((buf) => {
        if (stopped) return;
        source = ctx.createBufferSource();
        source.buffer = buf;
        source.playbackRate.value = Math.max(0.05, a.rate / 100);
        source.loop = a.loop;
        source.loopStart = Math.max(0, a.from);
        source.loopEnd = a.to || buf.duration;
        source.connect(gain);
        if (a.loop) source.start(0, source.loopStart);
        else
          source.start(
            0,
            source.loopStart,
            Math.max(0.01, source.loopEnd - source.loopStart),
          );
      })
      .catch(() => tip("Unable to decode audio"));
  return () => {
    stopped = true;
    clearTimeout(handle);
    source?.stop();
    gain.disconnect();
  };
}
function audioView(mid, right, a) {
  let stop = () => {},
    bar = row(mid);
  btn(
    bar,
    "▶ Preview",
    () => {
      stop();
      stop = sound(a);
    },
    "primary",
  );
  btn(bar, "■ Stop", () => stop());
  cleanup.push(() => stop());
  field(right, "Volume %", a, "volume");
  field(right, "Loop", a, "loop");
  btn(bar, "Save WAV", async () => {
    let wav = await renderAudio(a);
    save(safe(a.name) + ".wav", wav);
  });
  if (a.notes) {
    field(right, "Tempo BPM", a, "bpm");
    field(right, "Voice", a, "wave", [
      "sine",
      "triangle",
      "square",
      "sawtooth",
    ]);
    hint(
      mid,
      "16 steps • Click cells to toggle notes. Top to bottom C5 to C4.",
    );
    for (let i = 0; i < 8; i++) {
      let line = $("div", mid, null, "grid");
      for (let j = 0; j < 16; j++) {
        let k = i * 16 + j;
        let b = btn(
          line,
          "",
          () => {
            mark();
            a.notes[k] = +!a.notes[k];
            b.classList.toggle("active");
            app.querySelector("header button:nth-of-type(4)").disabled = false;
          },
          a.notes[k] ? "active" : "",
        );
        b.title = "CBAGFEDC"[i] + " step " + (j + 1);
        b.setAttribute("aria-label", b.title);
      }
    }
  } else {
    field(right, "Speed / pitch %", a, "rate");
    field(right, "Start (seconds)", a, "from");
    field(right, "End (0 = full length)", a, "to");
    let audio = $("audio", mid);
    audio.controls = true;
    audio.src = a.src;
    hint(
      mid,
      "The audio strip plays the original. Preview applies your changes.",
    );
    cleanup.push(() => audio.pause());
  }
  hint(right, "Choose this track in Room settings or add a Sound event.");
}
async function modelView(mid, right, a, portrait = false) {
  let disposed = false,
    renderer,
    root,
    controls;
  try {
    let manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (!/^(blob:|data:)/.test(url))
        throw Error("Embed textures in the model first.");
      return url;
    });
    let bytes = awaitBytes(a.src),
      animations = [];
    if (a.ext === "glb") {
      let gltf = await new GLTFLoader(manager).parseAsync(bytes, "");
      root = gltf.scene;
      animations = gltf.animations;
    } else if (a.ext === "obj")
      root = new OBJLoader(manager).parse(new TextDecoder().decode(bytes));
    else if (a.ext === "fbx") {
      root = new FBXLoader(manager).parse(bytes, "");
      animations = root.animations;
    } else throw Error("Use GLB, OBJ or FBX.");
    if (!mid.isConnected) return;
    let count = 0,
      bones = 0;
    root.traverse((m) => {
      if (m.isMesh)
        count += (m.geometry.index || m.geometry.attributes.position).count / 3;
      if (m.isBone) bones++;
    });
    if (!portrait) {
      hint(
        mid,
        Math.round(count) +
          " triangles · " +
          bones +
          " bones · " +
          animations.length +
          " clips",
      );
      field(right, "Uniform scale %", a, "scale");
      field(right, "Yaw °", a, "yaw");
      if (animations.length) {
        field(
          right,
          "Preview animation",
          a,
          "clip",
          animations.map((x, i) => ({ id: i, name: x.name || "Clip " + i })),
        );
        a.speed ??= 100;
        field(right, "Clip speed %", a, "speed");
        let clip = animations[a.clip];
        if (clip) {
          for (let track of clip.tracks)
            track.scale(100 / Math.max(1, a.speed));
          clip.resetDuration();
        }
      }
      btn(right, "Bake as new GLB", async () => {
        let wrap = new T.Group();
        wrap.rotation.y = (a.yaw * Math.PI) / 180;
        wrap.scale.setScalar(a.scale / 100);
        wrap.add(root);
        try {
          let out = await new GLTFExporter().parseAsync(wrap, {
            binary: true,
            animations,
          });
          let src = await data(new Blob([out], { type: "model/gltf-binary" }));
          edit(() => {
            let x = {
              ...a,
              src,
              id: id(),
              name: a.name + " baked",
              ext: "glb",
              yaw: 0,
              scale: 100,
              speed: 100,
            };
            p.models.push(x);
            selected.Models = x.id;
          });
        } finally {
          center.add(root);
        }
      });
      hint(
        right,
        "Drag to orbit. Scroll to zoom. Bake before exporting changes to the port. Costumes need a humanoid rig and around 4,500 triangles or fewer.",
      );
    }
    let scene = new T.Scene(),
      camera = new T.PerspectiveCamera(38, 1.6, 0.01, 100),
      pivot = new T.Group();
    let bounds = new T.Box3().setFromObject(root),
      size = bounds.getSize(new T.Vector3()).length() || 1;
    let center = new T.Group();
    center.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-1);
    center.add(root);
    pivot.add(center);
    pivot.scale.setScalar(((a.scale / 100) * 2) / size);
    pivot.rotation.y = (a.yaw * Math.PI) / 180;
    scene.add(pivot, new T.HemisphereLight(0xffffff, 0x9999bb, 2));
    let light = new T.DirectionalLight(0xffffff, 2);
    light.position.set(3, 5, 6);
    scene.add(light);
    camera.position.z = 3.3;
    renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setSize(800, 500, false);
    renderer.setClearColor(0x10181f);
    mid.append(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    let mixer = new T.AnimationMixer(root),
      clock = new T.Clock();
    if (animations[a.clip]) mixer.clipAction(animations[a.clip]).play();
    renderer.setAnimationLoop(() => {
      mixer.update(clock.getDelta());
      controls.update();
      renderer.render(scene, camera);
    });
    cleanup.push(() => {
      renderer.setAnimationLoop(null);
      controls.dispose();
      root.traverse((m) => {
        m.geometry?.dispose();
        for (let mat of [m.material].flat())
          if (mat) {
            mat.map?.dispose();
            mat.dispose();
          }
      });
      renderer.dispose();
    });
  } catch (e) {
    hint(mid, "Model preview unavailable. " + e.message);
  }
}
function start(roomId) {
  game = {
    hp: p.health,
    energy: p.energy,
    bag: new Set(
      p.items.filter((i) => i.type === "Medicine").map((i) => i.name),
    ),
    done: new Set(),
    seen: new Set(),
    roomId,
  };
  render();
}
function playView() {
  let state = game,
    a = p.rooms.find((x) => x.id === state.roomId) || p.rooms[0];
  state.x ??= a.x;
  state.y ??= a.y;
  let mid = $("article", app);
  mid.id = "play";
  let bar = row(mid);
  $("h2", bar, a.name, "grow");
  btn(bar, packed ? "Restart" : "Stop test", () => {
    game = null;
    render();
  });
  let stats = hint(mid, ""),
    { paint, cv } = draw(mid, a),
    box = card(mid),
    keys = new Set(),
    focus = null,
    busy = false,
    wait;
  let frame = document.createElement("div");
  frame.style.overflow = "hidden";
  cv.before(frame);
  frame.append(cv);
  cv.style.transition = "transform 350ms ease, opacity 350ms ease";
  btn(bar, "Save progress", () => {
    if (busy) return tip("Finish the interaction first.");
    save(
      safe(p.title) + "-progress.json",
      JSON.stringify({
        ...state,
        bag: [...state.bag],
        done: [...state.done],
        seen: [...state.seen],
        campaign: p.start,
      }),
    );
  });
  btn(bar, "Load progress", () =>
    pick(".json", async (file) => {
      let v = JSON.parse(await file.text()),
        place = p.rooms.find((x) => x.id === v.roomId);
      if (
        !place ||
        v.campaign !== p.start ||
        ![v.x, v.y, v.hp, v.energy].every(Number.isFinite) ||
        blocked(place, v.x, v.y)
      )
        throw Error("This save does not fit the current campaign.");
      game = {
        ...v,
        bag: new Set(v.bag),
        done: new Set(v.done),
        seen: new Set(v.seen),
      };
      render();
    }),
  );
  let music = sound(p.sounds.find((x) => x.id === a.music));
  cleanup.push(music);
  function status() {
    stats.textContent =
      "HP " +
      state.hp +
      "  ·  Charges " +
      state.energy +
      "  ·  Bag  " +
      ([...state.bag].join(", ") || "empty");
    paint();
  }
  function prompt(text, choices) {
    busy = true;
    keys.clear();
    box.replaceChildren();
    $("div", box, text);
    return new Promise((resolve) => {
      for (let label of choices)
        btn(box, label, () => resolve(label), "primary");
    });
  }
  let portrait;
  function idle() {
    portrait?.remove();
    cv.style.transform = "none";
    cv.style.opacity = "1";
    busy = false;
    focus = null;
    box.replaceChildren();
    hint(
      box,
      "Move with arrows or WASD. Approach a marker and press E to interact.",
    );
    status();
    near();
  }
  function near() {
    if (busy) return;
    let next = a.objects
      .filter((o) => o.kind !== "Wall" && !o.enter && !state.done.has(o.id))
      .map((o) => [o, Math.hypot(o.x - state.x, o.y - state.y)])
      .sort((a, b) => a[1] - b[1])[0];
    let o = next?.[1] < 62 ? next[0] : null;
    if (o === focus) return;
    focus = o;
    box.replaceChildren();
    if (o) btn(box, "E  ·  " + o.name, () => interact(o), "primary");
    else
      hint(
        box,
        "Move with arrows or WASD. Approach a marker and press E to interact.",
      );
  }
  function go(id) {
    if (!p.rooms.some((x) => x.id === id)) {
      tip("Link this door first.");
      idle();
      return;
    }
    state.roomId = id;
    state.x = null;
    state.y = null;
    render();
  }
  async function interact(o) {
    if (busy) return;
    busy = true;
    keys.clear();
    let model = p.models.find((m) => m.id === o.model);
    if (model) {
      let preview = card(mid);
      preview.style.maxWidth = "300px";
      box.before(preview);
      modelView(preview, null, model, true);
      portrait = preview;
    }
    for (let s of o.events) {
      let v = s.value;
      switch (s.op) {
        case "Choice":
          if ((await prompt(v, ["Yes", "No"])) === "No") return idle();
          break;
        case "Say":
          await prompt(v, ["Continue"]);
          break;
        case "Require":
          if (!state.bag.has(v)) {
            await prompt("Requires " + v, ["Back"]);
            return idle();
          }
          break;
        case "Give":
        case "Flag":
          state.bag.add(v);
          break;
        case "Take":
          state.bag.delete(v);
          break;
        case "Heal":
          state.hp = Math.min(p.health, state.hp + Number(v));
          break;
        case "Go":
          return go(v);
        case "Fade":
          cv.style.opacity = String(
            1 - Math.min(100, Math.max(0, Number(v))) / 100,
          );
          await new Promise((resolve) => (wait = setTimeout(resolve, 360)));
          break;
        case "Focus": {
          let target = a.objects.find((x) => x.id === v);
          cv.style.transformOrigin = target
            ? target.x / 9.6 + "% " + target.y / 5.4 + "%"
            : "center";
          cv.style.transform = target ? "scale(1.65)" : "none";
          await new Promise((resolve) => (wait = setTimeout(resolve, 360)));
          break;
        }
        case "Walk": {
          let target = a.objects.find((x) => x.id === v);
          if (!target) break;
          let x = state.x,
            y = state.y,
            steps = Math.ceil(Math.hypot(target.x - x, target.y - y) / 4);
          for (let i = 1; i <= steps; i++) {
            let nx = x + ((target.x - x) * i) / steps,
              ny = y + ((target.y - y) * i) / steps;
            if (blocked(a, nx, ny)) break;
            state.x = nx;
            state.y = ny;
            paint();
            await new Promise((resolve) => (wait = setTimeout(resolve, 16)));
          }
          break;
        }
        case "Wait":
          box.textContent = "…";
          await new Promise(
            (resolve) => (wait = setTimeout(resolve, 1000 * v)),
          );
          break;
        case "End":
          return prompt(v, []);
        case "Sound":
          cleanup.push(sound(p.sounds.find((x) => x.id === v)));
          break;
      }
      status();
    }
    if (o.kind === "Door") return go(o.target);
    if (o.kind === "Item") {
      state.bag.add(o.name);
      state.done.add(o.id);
      await prompt("Collected " + o.name, ["Continue"]);
    }
    if (o.kind === "Enemy") {
      let power = (t) =>
          Math.max(
            0,
            ...p.items.filter((i) => i.type === t).map((i) => i.power),
          ),
        hp = o.hp;
      while (hp > 0) {
        let med = p.items.find(
            (i) => i.type === "Medicine" && state.bag.has(i.name),
          ),
          choice = await prompt(o.name + " · HP " + hp, [
            "Attack",
            ...(state.energy && power("Ability") ? ["Ability"] : []),
            ...(med ? ["Heal"] : []),
            "Retreat",
          ]);
        if (choice === "Retreat") return idle();
        if (choice === "Heal") {
          state.bag.delete(med.name);
          state.hp = Math.min(state.hp + med.power, p.health);
        } else if (choice === "Ability") {
          hp -= power("Ability");
          state.energy--;
        } else hp -= Math.max(1, power("Weapon"));
        if (hp > 0) state.hp -= Math.max(1, o.damage - power("Armor"));
        status();
        if (state.hp <= 0) return prompt("Defeated", []);
      }
      state.done.add(o.id);
      if (o.reward) state.bag.add(o.reward);
      await prompt("Won" + (o.reward ? " · Received " + o.reward : ""), [
        "Continue",
      ]);
    }
    idle();
  }
  let keydown = (e) => {
      if (busy) return;
      let key = e.key.toLowerCase();
      if (key.startsWith("arrow")) e.preventDefault();
      if (key === "e" && focus) interact(focus);
      else keys.add(key);
    },
    keyup = (e) => keys.delete(e.key.toLowerCase()),
    blur = () => keys.clear();
  window.addEventListener("keydown", keydown);
  window.addEventListener("keyup", keyup);
  window.addEventListener("blur", blur);
  let t = setInterval(() => {
    if (busy) return;
    let has = (k, l) => keys.has(k) || keys.has(l),
      x = 4 * (has("d", "arrowright") - has("a", "arrowleft")),
      y = 4 * (has("s", "arrowdown") - has("w", "arrowup"));
    if (!x && !y) return;
    if (!blocked(a, state.x + x, state.y)) state.x += x;
    if (!blocked(a, state.x, state.y + y)) state.y += y;
    paint();
    near();
  }, 16);
  cleanup.push(() => {
    clearInterval(t);
    clearTimeout(wait);
    window.removeEventListener("keydown", keydown);
    window.removeEventListener("keyup", keyup);
    window.removeEventListener("blur", blur);
  });
  idle();
  let entries = a.objects.filter(
    (o) => o.kind === "Event" && o.enter && !state.seen.has(o.id),
  );
  if (entries.length) {
    for (let o of entries) state.seen.add(o.id);
    interact({ events: entries.flatMap((o) => o.events) });
  }
}
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
render();

async function renderAudio(a) {
  let rate = 44100,
    buf,
    secs;
  if (a.notes) secs = 240 / Math.max(30, Math.min(300, a.bpm));
  else {
    ctx ??= new AudioContext();
    buf = await ctx.decodeAudioData(awaitBytes(a.src));
    secs =
      (Math.min(buf.duration, a.to || buf.duration) - Math.max(0, a.from)) /
      Math.max(0.05, a.rate / 100);
  }
  if (!(secs > 0 && secs <= 600))
    throw Error("Choose a range between 0 and 600 seconds.");
  let offline = new OfflineAudioContext(2, Math.ceil(rate * secs), rate),
    gain = offline.createGain();
  gain.gain.value = Math.min(1, Math.max(0, a.volume / 100));
  gain.connect(offline.destination);
  if (buf) {
    let source = offline.createBufferSource();
    source.buffer = buf;
    source.playbackRate.value = Math.max(0.05, a.rate / 100);
    source.connect(gain);
    source.start(0, Math.max(0, a.from));
  } else
    a.notes.forEach((on, i) => {
      if (!on) return;
      let t = ((i % 16) * secs) / 16,
        osc = offline.createOscillator(),
        env = offline.createGain();
      osc.type = a.wave;
      osc.frequency.value = [523, 494, 440, 392, 349, 330, 294, 262][
        Math.floor(i / 16)
      ];
      env.gain.setValueAtTime(0.18, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + (secs / 16) * 1.8);
      osc.connect(env);
      env.connect(gain);
      osc.start(t);
      osc.stop(t + secs / 8);
    });
  let result = await offline.startRendering(),
    length = result.length * 4,
    bytes = new Uint8Array(44 + length),
    view = new DataView(bytes.buffer);
  bytes.set(strToU8("RIFF"));
  bytes.set(strToU8("WAVEfmt "), 8);
  bytes.set(strToU8("data"), 36);
  for (let [offset, value] of [
    [4, length + 36],
    [16, 16],
    [24, rate],
    [28, rate * 4],
    [40, length],
  ])
    view.setUint32(offset, value, true);
  for (let [offset, value] of [
    [20, 1],
    [22, 2],
    [32, 4],
    [34, 16],
  ])
    view.setUint16(offset, value, true);
  for (let c = 0; c < 2; c++) {
    let floats = result.getChannelData(c);
    for (let i = 0; i < floats.length; i++)
      view.setInt16(
        44 + 4 * i + 2 * c,
        Math.round(32767 * Math.max(-1, Math.min(1, floats[i]))),
        true,
      );
  }
  return bytes;
}
