import {storyRoom,compileStory,legacyNames,simpleStory} from "./story.mjs";
import {menus,inspector} from './menus.mjs';
import {roomViews,terrain} from "./views.mjs";
import {openTimeline,bakeTimelines} from "./timeline.mjs";
import { bakeActor } from "./actor.mjs";
import { swap } from "./swap.mjs";
import { advanceNpc, walkPath } from "./npc.mjs";
import { compile, dialogueEditor } from "./dialogue.js";
import { readDisc, display, pickFloor, unprojectGround } from "./disc.js";
import { liveScene } from "./live.js";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { drafts, writeDraft, readDraft, removeDraft } from "./drafts.js";
import { zipSync, strToU8, unzipSync, strFromU8 } from "fflate";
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
  let a = room("First room");
  return {
    version: 1,
    draftId: id(),
    title: "Untitled expansion",
    rooms: [a],
    start: a.id,
    models: [],
    enemies: [],
    sounds: [],
    calls: [],
    items: [],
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
p.enemies ??= [];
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
let draftTimer,
  revision = 0,
  draftMessage = "Local drafts",
  snap = false,
  showGrid = false;
function draftStatus(message) {
  draftMessage = message;
  const label = document.querySelector("#draftStatus");
  if (label) label.textContent = message;
}
function queueDraft() {
  if (packed) return;
  clearTimeout(draftTimer);
  const current = ++revision;
  draftStatus("Saving draft…");
  draftTimer = setTimeout(async () => {
    try {
      await writeDraft(p);
      if (revision === current) draftStatus("Draft saved");
    } catch {
      if (revision === current) draftStatus("Draft failed • Save JSON");
    }
  }, 500);
}
async function flushDraft() {
  clearTimeout(draftTimer);
  if (dirty) await writeDraft(p);
}
async function recover() {
  let dialog = $("dialog", app);
  let top = row(dialog);
  $("strong", top, "Local drafts", "grow");
  btn(top, "Close", () => dialog.close());
  dialog.onclose = () => dialog.remove();
  let list = $("div", dialog);
  async function refresh() {
    list.replaceChildren();
    let entries = (await drafts()).sort((a, b) => b.time - a.time);
    if (!entries.length)
      hint(
        list,
        "Edits are saved on this device. Save a JSON file to keep an independent copy.",
      );
    for (let entry of entries) {
      let line = row(card(list));
      let info = $("div", line, null, "grow");
      $("b", info, entry.title);
      $(
        "div",
        info,
        entry.rooms + " rooms · " + new Date(entry.time).toLocaleString(),
      );
      btn(
        line,
        "Restore",
        async () => {
          let v = verify(await readDraft(entry.key));
          if (
            dirty &&
            !confirm(
              "Restore this draft? The current project will stay in your undo history.",
            )
          )
            return;
          dialog.close();
          mark();
          tab = "Field";
          load(v);
        },
        "primary",
      );
      btn(
        line,
        "Delete",
        async () => {
          if (confirm("Delete this recovery copy from this device?")) {
            await removeDraft(entry.key);
            await refresh();
          }
        },
        "danger",
      );
    }
  }
  await refresh();
  dialog.showModal();
}
async function openProject(file) {
  let source;
  if (file.name.toLowerCase().endsWith(".zip")) {
    let files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) =>
        entry.name === "project.json" && entry.originalSize <= 268435456,
    });
    if (!files["project.json"])
      throw Error("Choose a Studio ZIP with project.json under 256 MiB.");
    source = strFromU8(files["project.json"]);
  } else source = await file.text();
  let v = verify(JSON.parse(source));
  if (
    dirty &&
    !confirm("Open this project? Your current edits will stay in undo history.")
  )
    return;
  await flushDraft().catch(() => tip("Current draft could not be saved."));
  v.draftId = id();
  mark();
  tab = "Field";
  load(v);
}
function mark() {
  queueDraft();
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
  data.enemies ??= [];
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
    queueDraft();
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
  if (p.health <= 0 || p.energy < 0)
    errors.push("Check starting health and ability charges.");
  let supply = new Set(
    p.items.filter((x) => x.type === "Medicine").map((x) => x.name),
  );
  for (let o of p.rooms.flatMap((room) => room.objects)) {
    if (o.kind === "Item") supply.add(o.name);
    if (
      o.kind === "Enemy" &&
      (p.enemies.find((e) => e.id === o.enemyId)?.reward || o.reward)
    )
      supply.add(p.enemies.find((e) => e.id === o.enemyId)?.reward || o.reward);
    for (let e of o.events)
      if (["Give", "Flag"].includes(e.op)) supply.add(e.value);
  }
  if (!p.rooms.some((x) => x.id === p.start))
    errors.push("Choose a starting room.");
  for (const enemy of p.enemies) {
    if (enemy.model && !p.models.some((m) => m.id === enemy.model))
      errors.push(enemy.name + " • Missing enemy model");
    if (!Number.isFinite(enemy.hp) || enemy.hp < 1 || enemy.hp > 1000000)
      errors.push(enemy.name + " • Invalid health");
    if (
      enemy.script.some(
        (a) =>
          !Number.isFinite(a.value) ||
          a.value < 0 ||
          a.value > 1000000 ||
          !Number.isFinite(a.below) ||
          a.below < 1 ||
          a.below > 100,
      )
    )
      errors.push(enemy.name + " • Invalid battle script");
  }
  for (let a of p.rooms) {
    if (a.music && !p.sounds.some((x) => x.id === a.music))
      errors.push(a.name + " • Missing music");
    if(a.ambience&&!p.sounds.some(x=>x.id===a.ambience))errors.push(a.name+" • Missing ambience");
    for (let o of a.objects) {
      let where = a.name + " / " + o.name + " • ";
      if (o.x < 0 || o.y < 0 || o.x > 960 || o.y > 540)
        errors.push(where + "Outside field");
      if (o.kind === "Wall" && (o.w <= 0 || o.h <= 0))
        errors.push(where + "Invalid wall size");
      if (o.kind === "NPC" && o.route?.some((q) => blocked(a, q.x, q.y)))
        errors.push(where + "Route point is blocked");
      if (
        o.kind === "Enemy" &&
        o.enemyId &&
        !p.enemies.some((e) => e.id === o.enemyId)
      )
        errors.push(where + "Missing enemy definition");
      if (o.kind === "Enemy" && !o.enemyId && o.hp <= 0)
        errors.push(where + "Invalid enemy HP");
      for (let e of o.events) {
        const kind={MoveNPC:"NPC",Unlock:"Door",Battle:"Enemy"}[e.op];
        if(kind&&!a.objects.some(x=>x.id===e.value&&x.kind===kind))errors.push(where+"Choose a "+kind);
        if(e.op==="MoveNPC"&&(!Number.isFinite(e.x)||!Number.isFinite(e.y)||blocked(a,e.x,e.y)))errors.push(where+"Invalid NPC destination");
        if(e.op==="Decision"&&(!e.value||!e.yes||!e.no||e.yes===e.no))errors.push(where+"Check the question and answers");
        if(e.when&&!p.rooms.some(room=>room.objects.some(x=>x.events.some(d=>d.op==="Decision"&&[d.key+"/yes",d.key+"/no"].includes(e.when)))))errors.push(where+"Missing decision");
        if (e.op === "Require" && !supply.has(e.value))
          errors.push(where + "No source for " + e.value);
        if (
          (e.op === "Walk" || (e.op === "Focus" && e.value)) &&
          !a.objects.some((x) => x.id === e.value)
        )
          errors.push(where + "Missing " + e.op + " marker");
      }
    }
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
  if (Object.keys(p.dialogue || {}).length)
    files["lang/Studio-Dialogue.pelang"] = compile(p.dialogue, discs);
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
    "Open Play.html offline with your North American disc image. Open project.json in Expansion Studio to edit. Install lang/Studio-Dialogue.pelang if present via F1 > Language. Copy pe_calls to the PC profile. Place compatible GLBs from costumes in F1 > Import > Open the folder and scan. The studio campaign runs inside Play.html only.",
  );
  save(safe(p.title) + ".zip", zipSync(files, { level: 3 }));
}
function freeNativeNumber() {
  const used=new Set(p.rooms.map(a=>a.nativeVirtual));
  for (let n=451;n<=999;n++) if (!used.has(n)) return n;
  throw Error("All Studio room numbers are in use.");
}
function world(room, point, label) {
  if (label && !room.walkTriangles?.some(t => inWalkTriangle(t,point.x,point.y)))
    throw Error(room.name + " • Move " + label + " onto the walk mesh.");
  // Studio stretches a 320×224 field over the whole 960×540 canvas.
  const k=2896/4096;
  const scene={width:320,height:224,camera:{projection:room.lens,
    rotation:[1,0,0,0,k,-k,0,k,k],translation:[0,0,room.depth]}};
  const q=unprojectGround(scene,480+(Math.min(point.x,959.999)-480)*540/672,
    Math.min(point.y,539.999),0);
  if (!q) throw Error(room.name + " • Floor point outside camera range.");
  return q;
}
function fieldRows(room) {
  if (![room.lens,room.depth].every(Number.isInteger) || room.lens<200 || room.lens>800 ||
      room.depth<1000 || room.depth>6000) throw Error(room.name+" • Check camera settings.");
  const mesh=room.walkTriangles;
  if (!mesh?.length || mesh.length>1024) throw Error(room.name+" • Draw a walk area with 3–18 corners.");
  const start=world(room,room,"Start");
  const live=room.enemySurface;
  const rows=[[room.nativeVirtual,2,room.lens,room.depth,start.x,start.z,mesh.length,live?"v2":"v1"].join("\t")];
  for (const tri of mesh) {
    const [a,b,c]=tri.map(q=>world(room,q));
    if ((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)>=0)
      throw Error(room.name+" • A floor triangle collapsed. Space corners farther apart.");
    const heights=live?[a,b,c].map(q=>live[q.x+","+q.z]):[];
    if(heights.some(h=>!Number.isInteger(h)||Math.abs(h)>1000))
      throw Error("Re-sample terrain after changing the floor or lens.");
    rows.push([a.x,a.z,b.x,b.z,c.x,c.z,...heights,"f"].join("\t"));
  }
  return rows;
}
function nativeRoomRef(room) {
  if (room.independent && room.nativeVirtual) return {map:room.nativeVirtual,camera:0};
  const source = room.source || room.nativeSource;
  return source ? { ...source, map: room.nativeVirtual || source.map } : null;
}
function nativeRoomsText() {
  const rows=[], seen=new Set();
  for (const room of p.rooms.filter(r => r.nativeVirtual)) {
    const source=room.source || room.nativeSource;
    if (room.independent && !room.bg) throw Error(room.name+" • Import a background.");
    if (room.independent && room.objects.filter(o=>o.kind==="NPC" && o.nativeDonor).length>16)
      throw Error(room.name+" • Choose up to 16 native NPCs.");
    if (!Number.isInteger(room.nativeVirtual) || room.nativeVirtual<451 || room.nativeVirtual>999 || !room.bg || (!room.independent && (!source || !room.nativeSource)))
      throw Error(room.name + " needs a unique room number 451–999, an original disc template and a replacement background.");
    if (seen.has(room.nativeVirtual)) throw Error("Two Studio rooms use room number " + room.nativeVirtual + ".");
    seen.add(room.nativeVirtual);
    if (room.independent) rows.push(...fieldRows(room));
    else rows.push(room.nativeVirtual + "\t" + source.map);
  }
  return rows.length ? "# Studio rooms. Independent fields use a return map and floor data.\n" + rows.join("\n") + "\n" : "";
}
async function nativeBackgroundFiles(required = true) {
  const files = {},
    rooms = p.rooms.filter(room=>(room.bg&&(room.nativeSource||room.independent))||
      (nativeRoomRef(room)&&Object.values(room.angles||{}).some(Boolean)));
  if (!rooms.length && required)
    throw Error("Import a background for a linked disc scene first.");
  for (const room of rooms) {
    const base = nativeRoomRef(room);
    for (let angle=0;angle<=3;angle++){
    const src=angle?room.angles?.[angle]:room.bg;
    if(!src)continue;
    const ref={...base,camera:angle?(room.independent?angle:127+angle):base.camera},
      name = `M${String(ref.map).padStart(3, "0")}-C${String(ref.camera).padStart(3, "0")}.png`;
    if (files[name])
      throw Error("Two rooms target " + name + ". Export them separately.");
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 320, 240);
    ctx.drawImage(image, 0, 8, 320, 224);
    const png = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!png) throw Error("Could not create " + name);
    files[name] = new Uint8Array(await png.arrayBuffer());
    }
  }
  return files;
}
async function exportNativeBackgrounds() {
  const files = await nativeBackgroundFiles();
  const rooms = nativeRoomsText();
  if (rooms) files["Studio-Rooms.tsv"] = strToU8(rooms);
  files["README.txt"] = strToU8(
    "Copy the PNG files to Game/Studio-Content/fields. Copy Studio-Rooms.tsv, if present, to Game/Studio-Content. Run Game/Start-Live. Only independent rooms replace camera, collision and scene tasks.\n",
  );
  save(safe(p.title) + "-native-backgrounds.zip", zipSync(files));
}
function storyPrefix(object) {
  if (!object.events?.length) return "";
  const commands={Require:"?",Give:"+",Flag:"+",Take:"-"};
  const names=legacyNames(p);
  if (names.length>32) throw Error("Use up to 32 different native story flags.");
  if (object.events.length>16) throw Error(object.name+" has more than 16 native commands.");
  let id=2166136261;
  for (const b of new TextEncoder().encode(JSON.stringify([p.start,names])))
    id=Math.imul(id^b,16777619)>>>0;
  const code=object.events.map(e=>{
    if (e.when || !Object.hasOwn(commands,e.op)) throw Error(object.name+" • "+e.op+" is a Studio-only command. Use Flag, Require, Give or Take on native interactions.");
    if (typeof e.value!=="string" || !e.value.trim() || e.value.trim()!==e.value)
      throw Error(object.name+" • Enter a flag name without leading or trailing spaces.");
    return commands[e.op]+String.fromCharCode(65+names.indexOf(e.value));
  }).join("");
  return "@"+(id||1).toString(16).padStart(8,"0")+":"+code+"|";
}
function nativeChoice(npc,room) {
  if (!npc.choiceEnabled) return [];
  if (typeof npc.prompt!=="string" || !/^[\x20-\x7e]{1,26}$/.test(npc.prompt))
    throw Error(npc.name+" needs a short choice question (1–26 plain English characters).");
  const branch = text => {
    const lines=String(text??"").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if (!lines.length || lines.join("|").length>1024 || lines.some(line=>{
      if (!/^[\x20-\x7e]{1,256}$/.test(line) || line.includes("|")) return true;
      if (!line.startsWith("/")) return false;
      const cut=line.match(/^\/cut ([0-3])$/);
      if(cut)return !room.independent || !(+cut[1]?room.angles?.[cut[1]]:room.bg);
      const curve=line.match(/^\/curve (\d{3}) (-?\d{1,3}) (-?\d{1,3}) (\d{3}) (-?\d{1,3}) (-?\d{1,3}) (\d{1,3})$/);
      if(curve){
        const [,a,b,c,d,e,f,n]=curve.map(Number);
        const valid=(z,x,y)=>z>=100 && z<=200 && Math.abs(x)*100<=(z-100)*160 && Math.abs(y)*100<=(z-100)*112;
        return !room.independent || !valid(a,b,c) || !valid(d,e,f) || n<1 || n>600;
      }
      const shot=line.match(/^\/camera (\d{3}) (-?\d{1,3}) (-?\d{1,3}) (\d{1,3})$/);
      if (shot) {
        const [,zoom,x,y,frames]=shot.map(Number);
        return !room.independent || zoom<100 || zoom>200 || Math.abs(x)>(zoom-100)*1.6 ||
          Math.abs(y)>(zoom-100)*1.12 || frames<1 || frames>600;
      }
      const command=line.match(/^\/(turn|wait) (\d{1,4})$/);
      return !command || Number(command[2])>4095;
    })) throw Error(npc.name+" • Use 1–256 plain English characters per line, /turn or /wait with 0–4095. For /cut 1–3 attach the matching angle in Room settings. For independent rooms, use /camera 150 -30 0 45. Keep the picture inside the frame. No | characters. Maximum 1024 per branch.");
    return lines.join("|");
  };
  const yes=branch(npc.yesScene);
  let fight="";
  if(npc.afterYesFight){
    if(npc.afterYesFight==="disc") fight="|/fight 1";
    else {
      const e=p.enemies.find(e=>e.id===npc.afterYesFight);
      if(!e?.nativePack || !/^[\x20-\x7e]{1,31}$/.test(e.nativePack) || e.nativePack.includes("|"))
        throw Error(npc.name+" needs a linked enemy with a valid native pack name.");
      if(!(room.independent && npc.localBattle) && ![1,2,3].includes(npc.fightCount))throw Error("Choose 1–3 enemies.");
      if (room.independent && npc.localBattle) {
        const spots=new Set();
        const team=[{id:e.id,point:npc.battleSpawn},...(npc.allies||[])];
        if (team.length>6) throw Error("An arena can hold six opponents.");
        const records=team.map(({id,point:q},i)=>{
          const name=p.enemies.find(x=>x.id===id)?.nativePack;
          if(!name || !/^[ -~]{1,31}$/.test(name) || name.includes("|"))
            throw Error("Select a valid enemy pack for opponent "+(i+1));
          if (!q || ![q.x,q.y].every(Number.isFinite) || blocked(room,q.x,q.y))
            throw Error(npc.name+" • Pick a walkable spawn for opponent "+(i+1));
          const point=world(room,q,"Battle spawn");
          const pos=point.x+" "+point.z+" ";
          if(spots.has(pos))throw Error("Each enemy needs a separate spawn.");
          spots.add(pos);
          return pos+name.length+":"+name;
        });
        fight="|/arena team "+records.join("");
      } else fight="|/fight "+npc.fightCount+" "+e.nativePack;
    }
  }
  if(yes.length+fight.length>1024)throw Error(npc.name+" • Shorten the Yes scene.");
  return ["?"+npc.prompt,yes+fight,branch(npc.noScene)];
}
function nativeNpcsText(required = true) {
  const rows = [];
  for (const room of p.rooms)
    for (const npc of room.objects.filter(
      (o) => o.kind === "NPC" && o.nativeDonor,
    )) {
      const ref = nativeRoomRef(room);
      if (!ref) throw Error(room.name + " needs a linked native scene.");
      if (npc.nativeDonor==="custom" && !p.models.some(m=>m.id===npc.model))
        throw Error(npc.name+" • Select an imported NPC model.");
      const donor = { custom:[0,rows.length+1], torres: [52, 3], wayne: [48, 2] }[npc.nativeDonor];
      const pos=room.independent ? world(room,npc,npc.name) : null;
      const coords = pos ? [pos.x,0,pos.z,npc.nativeYaw,npc.nativeRadius] : [
        npc.nativeX,
        npc.nativeY,
        npc.nativeZ,
        npc.nativeYaw,
        npc.nativeRadius,
      ];
      if (
        !donor ||
        coords.some((n) => !Number.isInteger(n)) ||
        coords.slice(0, 3).some((n) => n < -32768 || n > 32767) ||
        npc.nativeYaw < 0 ||
        npc.nativeYaw > 4095 ||
        npc.nativeRadius < 1 ||
        npc.nativeRadius > 2000
      )
        throw Error(
          npc.name + " needs valid native coordinates, yaw and talk radius.",
        );
      if (
        !/^[\x20-\x7e]{1,63}$/.test(npc.name) ||
        !/^[\x20-\x7e]{1,256}$/.test(npc.dialogue || "")
      )
        throw Error(
          npc.name +
            " needs a name and dialogue in plain English characters on one line.",
        );
      const route = room.independent ? (npc.route || []).map(q=>world(room,q,npc.name+" route")) : npc.nativeRoute || [];
      if (!Array.isArray(route) || route.length > 16 || route.some((q) =>
        !q || ![q.x,q.z].every(Number.isInteger) || [q.x,q.z].some((n) => n < -32768 || n > 32767)))
        throw Error(npc.name + " has an invalid native route. Pick up to 16 floor points.");
      rows.push((storyRoom(room)&&!simpleStory(npc)?"":storyPrefix(npc))+
        [
          ref.map,
          npc.nativeAllViews ? -1 : ref.camera,
          donor[0],
          donor[1],
          1,
          ...coords,
          npc.name,
          npc.dialogue,
          ...nativeChoice(npc,room),
          ...(route.length ? [route.map((q) => `${q.x},${q.z}`).join(";")] : []),
        ].join("\t"),
      );
    }
  if (!rows.length && required)
    throw Error("Choose a native game model and position for an NPC first.");
  if (!rows.length) return "";
  const perMap = new Map();
  for (const row of rows) {
    const map = row.replace(/^@[^|]+\|/,"").split("\t")[0];
    perMap.set(map, (perMap.get(map) || 0) + 1);
  }
  if ([...perMap.values()].some((count) => count > 16))
    throw Error(
      "A native scene can have at most 16 Studio NPCs. Other mods may use some slots.",
    );
  if (rows.length > 128)
    throw Error("Native NPC files can contain at most 128 entries.");
  return (
    "# Studio NPCs. Requires the matching PC port and Disc 1.\n" +
    rows.join("\n") +
    "\n"
  );
}
async function actorFiles(){
  const files={};
  let slot=0,total=0;
  for(const room of p.rooms) for(const npc of room.objects){
    if(npc.kind!=="NPC" || !npc.nativeDonor) continue;
    slot++;
    if(npc.nativeDonor!=="custom") continue;
    try{
      const bytes=await bakeActor(p.models.find(m=>m.id===npc.model),npc,loadNpcAsset);
      total+=bytes.length;
      if(total>64*1024*1024)throw Error("Reduce the combined NPC animation size to under 64 MB.");
      files["actors/N"+String(slot).padStart(3,"0")+".snm"]=bytes;
    }catch(e){throw Error(npc.name+" • "+e.message);}
  }
  return files;
}
async function exportNativeNpcs() {
  if(p.rooms.some(r=>r.objects.some(o=>o.nativeDonor==="custom"))){
    const rows=nativeNpcsText();
    const files=await actorFiles();
    files["Studio-NPCs.tsv"]=strToU8(rows);
    return save("Studio-NPCs.zip",zipSync(files,{level:3}));
  }
  save("Studio-NPCs.tsv", nativeNpcsText());
}
function nativeDoorsText(required = true) {
  const rows = [];
  for (const room of p.rooms) for (const item of room.objects.filter(o => o.kind === "Door" && o.nativeDoor)) {
    const pos=room.independent ? world(room,item,item.name) : null;
    const door=pos ? {...item,nativeX:pos.x,nativeY:0,nativeZ:pos.z} : item;
    const ref = nativeRoomRef(room);
    if (!ref) throw Error(door.name + " needs a linked native scene.");
    if (![door.nativeX,door.nativeY,door.nativeZ,door.nativeRadius,door.nativeDestination].every(Number.isInteger) ||
        [door.nativeX,door.nativeY,door.nativeZ].some(n => n < -32768 || n > 32767) ||
        door.nativeRadius < 1 || door.nativeRadius > 2000 || door.nativeDestination < 1 || door.nativeDestination > 999 || door.nativeDestination === ref.map ||
        (door.nativeDestination>450 && !p.rooms.some(r => r.nativeVirtual===door.nativeDestination)))
      throw Error(door.name + " needs a native floor position, radius and a different existing map or Studio room (1–999).");
    rows.push((storyRoom(room)&&(door.locked||!simpleStory(door))?"":storyPrefix(door))+[ref.map,door.nativeAllViews ? -1 : ref.camera,door.nativeX,door.nativeY,door.nativeZ,door.nativeRadius,door.nativeDestination].join("\t"));
  }
  if (rows.length > 128) throw Error("Native exit files can contain at most 128 exits.");
  if (!rows.length && required) throw Error("Enable a native exit and choose its position first.");
  return rows.length ? "# Studio exits: source map, camera, X, Y, Z, radius, target map.\n" + rows.join("\n") + "\n" : "";
}
function exportNativeDoors() { save("Studio-Doors.tsv", nativeDoorsText()); }
const motionFields=[
  ["bone","Bone index",0,31,0],["axis","Axis (0 X, 1 Y, 2 Z)",0,2,1],
  ["wind","Wind-up degrees",-180,180,-30],["strike","Strike degrees",-180,180,60],
  ["hit","Impact frame",2,119,12],["duration","Total frames",3,120,26],
];
function nativeAction(a){
  const code=[a.op==="Heal"?-2:a.op==="Wait"?-1:a.nativeIndex,a.value,a.below].join(":");
  if(a.op!=="Attack" || !a.animateStrike)return code;
  const values=motionFields.map(([key,label,min,max])=>{
    if(!Number.isInteger(a[key]) || a[key]<min || a[key]>max)throw Error("Check "+label);
    return a[key];
  });
  if(a.hit>=a.duration)throw Error("Impact must be before the end of the attack.");
  return "~"+values.join(":")+":"+code;
}
const behaviorFields=[
  ["speed","Movement per frame",0,200,10],
  ["charge","Charge per frame (9000 fills bar)",1,2000,45],
  ["radius","Body radius",20,4000,250],
  ["nativeDefense","Defense", -1,9999,-1],
  ["nativeExp","Experience reward",-1,65535,-1],
  ["nativeReach","All attack ranges",-1,30000,-1],
];
function nativeBattlesText(required = true) {
  const rows = [];
  for (const enemy of p.enemies.filter((e) => e.nativePack)) {
    if (
      !/^[\x20-\x7e]{1,31}$/.test(enemy.nativePack) ||
      !Number.isInteger(enemy.hp) ||
      enemy.hp < 1 ||
      enemy.hp > 1000000 ||
      enemy.script.length < 1 ||
      enemy.script.length > 16
    )
      throw Error(
        enemy.name + " needs a native pack name, HP and 1–16 actions.",
      );
    if (
      enemy.script.some(
        (a) =>
          !["Attack", "Heal", "Wait"].includes(a.op) ||
          (a.op === "Attack" &&
            (!Number.isInteger(a.nativeIndex) || a.nativeIndex < 0 || a.nativeIndex > 3)) ||
          !Number.isInteger(a.value) ||
          a.value < 0 ||
          a.value > 65535 ||
          !Number.isInteger(a.below) ||
          a.below < 1 ||
          a.below > 100,
      )
    )
      throw Error(
        enemy.name +
          " needs Attack, Heal or Wait actions with valid integer values. Message is available in Studio playtests.",
      );
    const behavior=[];
    if (enemy.overrideBehavior) {
      for (const [key,label,min,max] of behaviorFields)
        if (!Number.isInteger(enemy[key]) || enemy[key]<min || enemy[key]>max)
          throw Error(enemy.name+" needs "+label+" between "+min+" and "+max);
      behavior.push("@"+[enemy.speed,enemy.charge,enemy.radius,Number(!!enemy.stagger),enemy.nativeDefense,enemy.nativeExp,enemy.nativeReach].join(":"));
    }
    if (rows.some((r) => r.startsWith(enemy.nativePack + "\t")))
      throw Error("Each native pack name must be unique.");
    if(enemy.script.some(a=>a.timeline) && !enemy.packZip)throw Error("Attach the pack for "+enemy.name+" to export its timeline.");
    rows.push(
      [
        enemy.nativePack,
        enemy.hp,
        enemy.script.length,
        ...behavior,
        ...enemy.script.map(nativeAction),
      ].join("\t"),
    );
  }
  if (!rows.length && required)
    throw Error("Enter a native imported-enemy pack name first.");
  if (!rows.length) return "";
  return (
    "# Studio native enemy attack rules. Existing imported enemy packs are required.\n" +
    rows.join("\n") +
    "\n"
  );
}
function exportNativeBattles() {
  save("Studio-Battles.tsv", nativeBattlesText());
}
function readPack(url){
  if(typeof url!=="string" || !/^data:[^,]*;base64,/.test(url) || url.length>12000000)throw Error("Invalid enemy ZIP.");
  let total=0;
  const files=unzipSync(Uint8Array.from(atob(url.split(",")[1]),c=>c.charCodeAt(0)),{filter:f=>{
    if (f.name.endsWith("/"))return false;
    if(!/^(enemy\.json|model\.bin|texture\.bin|anims\/[\w-]+\.bin|credits\.txt)$/.test(f.name)
       || (total+=f.originalSize)>8000000)throw Error("Use a model, texture, enemy.json and anims folder at ZIP root (8 MB max).");
    return true;
  }});
  if(!files["model.bin"] || !files["texture.bin"] || !files["enemy.json"])throw Error("Incomplete enemy ZIP.");
  const info=JSON.parse(strFromU8(files["enemy.json"]));
  if(info.format!==1 || !info.anims?.idle || !info.attacks?.length ||
     Object.values(info.anims).some(path=>!files[path]) || info.sounds?.length)
    throw Error("Use a format 1 enemy pack with idle, attacks and no sounds.");
  return {files,name:info.name};
}
async function gameContentFiles() {
  const rooms = nativeRoomsText(),
    npcs = nativeNpcsText(false),
    doors = nativeDoorsText(false),
    battles = nativeBattlesText(false),
    fields = await nativeBackgroundFiles(false),
    files = await actorFiles();
  for (const [name, contents] of Object.entries(fields))
    files["fields/" + name] = contents;
  for(const [i,e] of p.enemies.entries()) if(e.packZip && e.nativePack){
    const pack=readPack(e.packZip);
    bakeTimelines(pack.files,e.script);
    if(pack.name!==e.nativePack)throw Error("Restore the original pack name for "+e.name);
    for(const [path,bytes] of Object.entries(pack.files))files["foes/E"+String(i).padStart(3,"0")+"/"+path]=bytes;
  }
  const scenes=new Map();
  compileStory(p,world,room=>{
    scenes.set(room,null);
    return {x:0,z:0};
  });
  for(const room of scenes.keys()){
    const ref=room.source||room.nativeSource;
    if(!discs.has(ref?.serial))throw Error(room.name+" • Open the source disc to project event positions.");
    scenes.set(room,await resolveScene(ref));
  }
  const {clips,script}=compileStory(p,world,(room,t,name,camera)=>{
    const scene=scenes.get(room);
    if(camera){
      const scale=Math.min(960/scene.width,540/scene.height);
      return {x:Math.round((t.x-480)/scale),z:Math.round((t.y-270)/scale)};
    }
    const point=pickFloor(scene,t.x,t.y);
    if(!point)throw Error(room.name+" • Place "+name+" on a walkable triangle in the original view.");
    return {x:Math.round(point.x/65536),z:Math.round(point.z/65536)};
  });
  if(script){
    files["Studio-Story.tsv"]=strToU8(script);
    if(!rooms)files["Studio-Rooms.tsv"]=strToU8("# Disc story and audio only.\n");
  }
  let total=0;
  for(const [track,n] of clips){
    const wav=await renderAudio(track);
    if((total+=wav.length)>128*1024*1024)throw Error("Trim the room recordings to 128 MB combined.");
    files["audio/A"+String(n).padStart(3,"0")+".wav"]=wav;
  }
  if (rooms) files["Studio-Rooms.tsv"] = strToU8(rooms);
  if (npcs) files["Studio-NPCs.tsv"] = strToU8(npcs);
  if (doors) files["Studio-Doors.tsv"] = strToU8(doors);
  if (battles) files["Studio-Battles.tsv"] = strToU8(battles);
  if (!Object.keys(files).length)
    throw Error("Choose a native background, NPC, exit or imported enemy first.");
  files["READ-ME.txt"] = strToU8(
    "Use the 0.27 game for visual scripts and audio. Keep Studio-Story.tsv and audio together. Give inventory item adds a base item. Give story key stores a flag. Extract this ZIP into the Game/Studio-Content folder beside the bundled game executable. Start the game using Game/Start-Live. The first time, turn on All mods in F1 > Manage mods and restart. Enable RE rooms, PE Enhancements and Enemy import as needed.\n\nIndependent rooms use the Studio floor and camera. Legacy rooms keep their original scripts and collision. Exits lead between linked existing scenes and configured Studio rooms. Press the interact button near the sparkle. Destination entry and story behavior depend on the original room scripts, so test with a disposable save.\n\nNative interactions use Give or Flag to set story flags, Require to test them and Take to clear them. Use matching project files for each save. Keep the actors folder beside Studio-NPCs.tsv for imported models. Disc NPCs use their idle animation. Keep Disc 1 available. Check height and interaction in game. Native routes use separately selected points, loop to the start, and stop at floor boundaries. Movement uses the donor idle animation and a fixed height; test each route in game. Independent fields use Studio routes.\n\nKeep the foes directory beside Studio-Battles.tsv for attached enemy packs. Other packs must be installed separately. Attack, Heal and Wait actions are exported. Wait skips one charged turn. For scene battles choose Yes at the NPC prompt. Leave random battles enabled.\n\nTo remove these changes, move the extracted files out of Studio-Content. Restart the game after changes. Keep separate backups of your projects and game saves.\n",
  );
  return files;
}
async function exportGameContent() {
  save(
    safe(p.title) + "-game-content.zip",
    zipSync(await gameContentFiles(), { level: 3 }),
  );
}
async function installGameContent() {
  const result = await window.studioDesktop.installGameContent(
    await gameContentFiles(),
  );
  if (result.error) throw Error(result.error);
  if (result.cancelled) return;
  tip(
    "Installed. Run Game/Start-Live to play." +
      (result.backup ? " Previous Studio content was backed up." : ""),
  );
}
function awaitBytes(src) {
  return Uint8Array.from(atob(src.split(",")[1]), (c) => c.charCodeAt(0))
    .buffer;
}
function verify(v) {
  if (v?.version !== 1 || !v.rooms?.length)
    throw Error("Expected a Studio v1 project.");
  if (
    typeof v.title !== "string" ||
    !Number.isFinite(v.health) ||
    !Number.isFinite(v.energy)
  )
    throw Error("Invalid campaign settings");
  if (
    v.dialogue &&
    (typeof v.dialogue !== "object" ||
      Array.isArray(v.dialogue) ||
      Object.entries(v.dialogue).some(
        ([k, value]) =>
          !/^([a-f0-9]{8})\/[0-9]{3}(?:\/[0-9]{3})?$/.test(k) ||
          typeof value !== "string",
      ))
  )
    throw Error("Invalid dialogue edits");
  if (
    v.enemies != null &&
    (!Array.isArray(v.enemies) || v.enemies.length > 500)
  )
    throw Error("Invalid enemy library");
  for (const enemy of v.enemies || []) {
    if (
      typeof enemy.model !== "string" ||
      !Number.isFinite(enemy.hp) ||
      enemy.hp < 1 ||
      enemy.hp > 1000000 ||
      typeof enemy.reward !== "string" ||
      !Number.isInteger(enemy.npcClip) ||
      enemy.npcClip < 0 ||
      enemy.npcClip > 10000 ||
      !Array.isArray(enemy.script) ||
      enemy.script.length > 100 ||
      enemy.script.some(
        (a) =>
          !a ||
          !["Attack", "Heal", "Wait", "Message"].includes(a.op) ||
          typeof a.name !== "string" ||
          !Number.isFinite(a.value) ||
          a.value < 0 ||
          a.value > 1000000 ||
          !Number.isFinite(a.below) ||
          a.below < 1 ||
          a.below > 100,
      )
    )
      throw Error("Invalid enemy definition");
  }
  let ids = new Set();
  for (let room of v.rooms) {
    if (
      !Array.isArray(room.objects) ||
      ![room.x, room.y].every(Number.isFinite)
    )
      throw Error("Invalid room coordinates");
    if (room.walkArea != null && !validWalkArea(room.walkArea))
      throw Error("Invalid walkable area in " + room.name);
    if (room.walkTriangles != null) {
      if (
        !room.walkArea ||
        JSON.stringify(room.walkTriangles) !==
          JSON.stringify(makeWalkTriangles(room.walkArea))
      )
        throw Error("Invalid walk triangles in " + room.name);
    }
    for (let o of room.objects) {
      if (
        o.route != null &&
        (!Array.isArray(o.route) ||
          o.route.length > 100 ||
          o.route.some(
            (q) =>
              !q ||
              ![q.x, q.y].every(Number.isFinite) ||
              q.x < 0 ||
              q.x > 960 ||
              q.y < 0 ||
              q.y > 540,
          ))
      )
        throw Error("Invalid NPC route");
      if (o.nativeRoute != null && (!Array.isArray(o.nativeRoute) || o.nativeRoute.length > 16 ||
        o.nativeRoute.some(q => !q || ![q.x,q.z].every(Number.isInteger) || [q.x,q.z].some(n => n < -32768 || n > 32767) ||
          ![q.screenX,q.screenY].every(Number.isFinite) || q.screenX < 0 || q.screenX > 960 || q.screenY < 0 || q.screenY > 540)))
        throw Error("Invalid native NPC route");
      if (
        o.walkSpeed != null &&
        (!Number.isFinite(o.walkSpeed) || o.walkSpeed < 1 || o.walkSpeed > 300)
      )
        throw Error("Invalid NPC walking speed");
      if (
        o.npcClip != null &&
        (!Number.isInteger(o.npcClip) || o.npcClip < 0 || o.npcClip > 10000)
      )
        throw Error("Invalid NPC animation");
      for (const key of [
        "nativeX",
        "nativeY",
        "nativeZ",
        "nativeYaw",
        "nativeRadius",
      ])
        if (o[key] != null && !Number.isInteger(o[key]))
          throw Error("Invalid native NPC coordinate");
      if (o.nativeDoor != null && typeof o.nativeDoor !== "boolean") throw Error("Invalid native exit setting");
      if (o.nativeDestination != null && !Number.isInteger(o.nativeDestination)) throw Error("Invalid native exit destination");
      if (o.nativeAllViews != null && typeof o.nativeAllViews !== "boolean")
        throw Error("Invalid native NPC camera setting");
      if (
        o.nativeDonor != null &&
        !["", "torres", "wayne", "custom"].includes(o.nativeDonor)
      )
        throw Error("Invalid native game model");
      if (o.dialogue != null && typeof o.dialogue !== "string")
        throw Error("Invalid NPC dialogue");
      if (
        !Object.hasOwn(colors, o.kind) ||
        o.kind === "Spawn" ||
        ![o.x, o.y].every(Number.isFinite) ||
        !Array.isArray(o.events) ||
        o.events.some((e) => !e || typeof e.op !== "string")
      )
        throw Error("Invalid room object");
    }
  }
  for (let a of [
    v.rooms,
    v.models,
    ...(v.enemies ? [v.enemies] : []),
    v.items,
    v.sounds,
    v.calls,
    ...v.rooms.map((a) => a.objects),
  ])
    for (let x of a) {
      if (!x || typeof x.id !== "string" || ids.has(x.id))
        throw Error("Invalid or duplicate ID");
      ids.add(x.id);
      if (typeof x.name !== "string" || !/^[-\w]+$/.test(x.id))
        throw Error("Invalid record");
    }
  for (let a of v.rooms) {
    if ((a.independent!=null && typeof a.independent!=="boolean") || (a.independent && !a.nativeVirtual))
      throw Error("Invalid independent room setting");
    if (a.nativeVirtual != null && (!Number.isInteger(a.nativeVirtual) || a.nativeVirtual<451 || a.nativeVirtual>999)) throw Error("Invalid Studio native room number");
    for (const source of [a.source, a.nativeSource])
      if (
        source &&
        (!["SLUS_006.62", "SLUS_006.68"].includes(source.serial) ||
          !Number.isInteger(source.map) ||
          source.map < 1 ||
          source.map > 450 ||
          !Number.isInteger(source.camera) ||
          source.camera < 0 ||
          source.camera > 127)
      )
        throw Error("Invalid disc reference");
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
const discs = new Map(),
  cache = new Map();
let currentDisc,
  showFloor = false,
  clean = false,
  previewMap,
  previewIndex = 0;
function key(ref) {
  return [ref.serial, ref.map, ref.camera].join(":");
}
function resolveScene(ref) {
  let k = key(ref);
  if (!cache.has(k)) {
    if (cache.size >= 5) cache.delete(cache.keys().next().value);
    cache.set(
      k,
      discs
        .get(ref.serial)
        .load(ref.map, ref.camera)
        .catch((e) => {
          cache.delete(k);
          throw e;
        }),
    );
  }
  return cache.get(k);
}
function sceneRoom(entry, view) {
  const a = room(entry.label + " · Camera " + (view.j + 1));
  a.source = { serial: currentDisc.serial, map: entry.map, camera: view.j };
  a.x = 480;
  a.y = 350;
  return a;
}
function chooseDisc(progress) {
  pick(".bin,.iso", async (file) => {
    progress.textContent = "Checking disc…";
    try {
      let disc = await readDisc(file, (text) => (progress.textContent = text));
      discs.set(disc.serial, disc);
      currentDisc = disc;
      cache.clear();
      previewMap = disc.rooms[0].map;
      previewIndex = 0;
      if (!packed && !p.rooms[0].source && !dirty && !undo.length) {
        r = sceneRoom(disc.rooms[0], disc.rooms[0].views[0]);
        p.rooms = [r];
        p.start = r.id;
        obj = null;
        tab = "Disc scenes";
      }
      render();
    } catch (e) {
      progress.textContent = e.message;
    }
  });
}
function gate(missing) {
  let panel = $("article", app, null, "gate");
  $("i", panel, "EXPANSION STUDIO   /   0.22.0");
  $("h1", panel, packed ? p.title : "Open your game disc");
  hint(
    panel,
    "Choose your North American Parasite Eve BIN or ISO. Studio reads the game locally and leaves your disc image unchanged.",
  );
  if (missing) hint(panel, "Required for this project • " + missing);
  let status = hint(
    panel,
    "Disc 1 · SLUS_006.62     /     Disc 2 · SLUS_006.68",
  );
  btn(panel, "Choose disc image", () => chooseDisc(status), "primary");
  hint(
    panel,
    "For a BIN/CUE pair, choose the BIN file. CHD and Japanese releases are not supported by this reader.",
  );
  if (discs.size && !packed)
    btn(panel, "Back to mounted disc", () => {
      history(undo, redo);
    });
}
function libraryScenes(left, mid, right) {
  h(left, "Mounted discs");
  for (let d of discs.values())
    btn(
      left,
      d.serial,
      () => {
        currentDisc = d;
        previewMap = d.rooms[0].map;
        render();
      },
      d === currentDisc ? "active" : "",
    );
  let progress = hint(left, currentDisc.rooms.length + " maps with cameras");
  btn(left, "＋ Mount disc", () => chooseDisc(progress));
  h(left, "Maps");
  let filter = $("input", left);
  filter.placeholder = "Find map number";
  filter.style.width = "100%";
  let list = $("div", left, null, "maplist");
  function populate() {
    list.replaceChildren();
    for (let a of currentDisc.rooms)
      if (
        a.label.toLowerCase().includes(filter.value.toLowerCase()) ||
        String(a.map).includes(filter.value)
      )
        btn(
          list,
          a.label + "   ·   " + a.views.length + " views",
          () => {
            previewMap = a.map;
            previewIndex = 0;
            populate();
            preview();
          },
          a.map === previewMap ? "active" : "",
        );
  }
  filter.oninput = populate;
  populate();
  let request = 0;
  async function preview() {
    let nonce = ++request;
    mid.replaceChildren();
    right.replaceChildren();
    let a =
        currentDisc.rooms.find((x) => x.map === previewMap) ||
        currentDisc.rooms[0],
      v = a.views[previewIndex] || a.views[0];
    let top = row(mid);
    btn(
      top,
      "Dialogue",
      () => openDialogue({ serial: currentDisc.serial, map: a.map }),
      "primary",
    );
    $("h2", top, a.label + "  /  Camera " + (v.j + 1), "grow");
    btn(top, "Previous map", () => change(-1)).disabled =
      currentDisc.rooms.indexOf(a) === 0;
    btn(top, "Next map", () => change(1)).disabled =
      currentDisc.rooms.indexOf(a) === currentDisc.rooms.length - 1;
    function change(delta) {
      previewMap = currentDisc.rooms[currentDisc.rooms.indexOf(a) + delta].map;
      previewIndex = 0;
      populate();
      preview();
    }
    h(right, "Camera views");
    a.views.forEach((view, i) =>
      btn(
        right,
        "Camera " + (view.j + 1) + " · " + view.width + " × " + view.height,
        () => {
          previewIndex = i;
          preview();
        },
        view === v ? "active" : "",
      ),
    );
    let temp = sceneRoom(a, v),
      label = hint(mid, "Decoding the original tiles…");
    try {
      let scene = await resolveScene(temp.source);
      if (nonce !== request || !mid.isConnected) return;
      label.textContent =
        scene.tileCount +
        " tiles  ·  " +
        scene.floor.length +
        " projected floor triangles" +
        (scene.animated ? "  ·  Animation frozen" : "");
      let cv = $("canvas", mid);
      cv.width = 960;
      cv.height = 540;
      display(cv.getContext("2d"), scene, showFloor);
      if (!scene.tileCount)
        hint(
          mid,
          "This view has no static tiles. Check another camera or connect the game in Live scene.",
        );
      btn(right, showFloor ? "Hide floor" : "Show floor", () => {
        showFloor = !showFloor;
        preview();
      });
      if (showFloor && scene.floor.length) {
        const details = hint(
          right,
          "Select a green floor triangle to inspect coordinates.",
        );
        let target;
        const apply = btn(right, "Move player here", async () => {
          const bridge = window.sceneControls;
          let read = await bridge.request("inspect", []);
          if (read.error) throw Error(read.error);
          let map = Number(read.lines[0].match(/map=(\d+)/)?.[1]);
          if (!read.lines[0].includes("free=1") || map !== a.map)
            throw Error("Enter this map in free movement first.");
          const reply = await bridge.request("place", [target.x, target.z]);
          tip(reply.error || reply.lines[0]);
        });
        apply.disabled = true;
        cv.style.cursor = "crosshair";
        cv.onclick = (e) => {
          let rect = cv.getBoundingClientRect(),
            x = ((e.clientX - rect.x) * 960) / rect.width,
            y = ((e.clientY - rect.y) * 540) / rect.height;
          target = pickFloor(scene, x, y);
          apply.disabled = !target || !window.sceneControls;
          details.textContent = target
            ? "X " + target.x + " · Z " + target.z + " (16.16)"
            : "Choose a walkable triangle.";
          let g = cv.getContext("2d");
          display(g, scene, true);
          if (target) {
            g.beginPath();
            g.arc(x, y, 8, 0, 7);
            g.strokeStyle = "white";
            g.lineWidth = 3;
            g.stroke();
          }
        };
      }
      h(right, "Campaign");
      btn(
        right,
        "＋ Add as room",
        () =>
          edit(() => {
            r = temp;
            p.rooms.push(r);
            obj = null;
            tab = "Field";
          }),
        "primary",
      );
      btn(right, "Use in selected room", () =>
        edit(() => {
          const previous = r.source || r.nativeSource;
          if (previous && (previous.map !== temp.source.map || previous.camera !== temp.source.camera)) {
            for (const npc of r.objects.filter(o => o.kind === "NPC" || o.kind === "Door")) {
              if (previous.map !== temp.source.map) { delete npc.nativeX; delete npc.nativeZ; }
              delete npc.nativeRoute;
            }
          }
          r.source = temp.source;
          delete r.nativeSource;
          delete r.walkArea;
          delete r.walkTriangles;
          r.bg = "";
          obj = null;
          tab = "Field";
        }),
      );
      btn(right, "Link as native background target", () =>
        edit(() => {
          const previous = r.source || r.nativeSource;
          if (!r.source && previous && previous.map !== temp.source.map) {
            for (const npc of r.objects.filter(o => o.kind === "NPC" || o.kind === "Door")) {
              delete npc.nativeX; delete npc.nativeZ; delete npc.nativeRoute;
            }
          }
          r.nativeSource = { ...temp.source };
          tip("Linked " + a.label + " camera " + (v.j + 1) + ".");
        }),
      );
      hint(
        right,
        "Selected room · " +
          r.name +
          "\nExisting markers stay in place when switching the view.",
      );
      hint(
        mid,
        "Disc art stays on your computer. Projects save the disc, map and camera numbers.",
      );
    } catch (e) {
      label.textContent = "Unable to decode view. " + e.message;
    }
  }
  preview();
}
let dialogueMap = 1;
function openDialogue(source) {
  if (source && discs.has(source.serial))
    currentDisc = discs.get(source.serial);
  dialogueMap = source?.map ?? previewMap ?? currentDisc.rooms[0].map;
  tab = "Dialogue";
  render();
}
function render() {
  const old=app.querySelector("main.workbench");
  const identity=JSON.stringify([tab,r?.id,obj?.id,selected.Enemies]);
  const offsets=old?.dataset.identity===identity ? Array.from(old.children,c=>c.scrollTop) : null;
  cleanup.splice(0).forEach((f) => f());
  app.replaceChildren();
  const missing = p.rooms.find((a) => a.source && !discs.has(a.source.serial))
    ?.source.serial;
  if (!discs.size || missing) return gate(missing);
  if (game) return playView();
  if (packed) {
    let a = $("article", app);
    a.id = "play";
    $("h2", a, p.title);
    btn(a, "Start campaign", () => start(p.start), "primary");
    return;
  }
  let bar = $("header", app);
  $("strong", bar, "EXPANSION STUDIO");
  $("i", bar, p.title, "grow");
  $("small", bar, draftMessage).id = "draftStatus";
  btn(bar, "New", async () => {
    if (confirm("Start a blank project? Save your current work first.")) {
      await flushDraft().catch(() => tip("Draft unavailable"));
      tab = "Field";
      let v = fresh();
      let entry =
        currentDisc.rooms.find((x) => x.map === previewMap) ||
        currentDisc.rooms[0];
      v.rooms = [sceneRoom(entry, entry.views[previewIndex] || entry.views[0])];
      v.start = v.rooms[0].id;
      v.title = "Untitled";
      mark();
      load(v);
    }
  });
  btn(bar, "Open", () => pick(".json,.zip", openProject));
  btn(bar, "Drafts", recover);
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
  const nav=$("nav",app);
  nav.setAttribute("aria-label","Studio workspaces");
  menus({app,bar,nav,tab,btn,$,cleanup,rooms:p.rooms,
    go(t){
      if(t==="Dialogue")return openDialogue(tab==="Disc scenes"?null:r.source);
      tab=t;render();
    },
    jump(room,item){r=room;obj=item;tab="Field";render()}
  });
  let main = $("main", app),
    left = $("aside", main),
    mid = $("article", main),
    right = $("aside", main);
  if(["Field","Enemies","Events","Music","Sounds"].includes(tab)){
    main.classList.add("workbench");
    main.dataset.identity=identity;
    if(offsets) queueMicrotask(()=>Array.from(main.children,(c,i)=>{c.scrollTop=offsets[i];}));
  }
  if (tab === "Dialogue")
    return dialogueEditor({
      disc: currentDisc,
      map: dialogueMap,
      project: p,
      mark,
      queueDraft,
      save,
      compilePack: () => compile(p.dialogue, discs),
      select: (map) => openDialogue({ serial: currentDisc.serial, map }),
      left,
      mid,
      right,
      $,
      hint,
      h,
      btn,
      row,
      card,
    });
  if (tab === "Disc scenes") return libraryScenes(left, mid, right);
  if (tab === "Enemies") {enemyLibrary(left, mid, right);inspector(right,"Enemies");return;}
  if (tab === "Game content") return nativeContentView(left, mid, right);
  if (tab === "Live scene")
    return liveScene({
      left,
      mid,
      right,
      $,
      row,
      h,
      hint,
      btn,
      cleanup,
      tip,
      card,
      capture: (map) => {
        let entry = currentDisc.rooms.find((x) => x.map === map);
        if (!entry)
          return tip("Read a room that exists on the selected disc first.");
        previewMap = entry.map;
        previewIndex = 0;
        tab = "Disc scenes";
        render();
      },
    });
  if (["Field", "Events", "Campaign"].includes(tab)) {
    h(left, "Campaign rooms");
    const roomFilter=p.rooms.length>5?$("input",left):null;
    if(roomFilter){
      roomFilter.type="search";roomFilter.placeholder="Filter rooms";
      roomFilter.setAttribute("aria-label","Filter rooms");
      roomFilter.oninput=()=>left.querySelectorAll("[data-room]").forEach(b=>{
        b.hidden=!b.dataset.room.includes(roomFilter.value.toLowerCase().trim());
      });
    }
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
      ).dataset.room=(a.name+" "+(a.nativeVirtual||"")).toLowerCase();
    btn(left, "＋ Add room", () =>
      edit(() => {
        let entry =
          currentDisc.rooms.find((x) => x.map === previewMap) ||
          currentDisc.rooms[0];
        r = sceneRoom(entry, entry.views[previewIndex] || entry.views[0]);
        p.rooms.push(r);
        obj = null;
      }),
    );
    if (tab==="Field") btn(left,"＋ Independent room",()=> {
      const n=freeNativeNumber();
      edit(()=> {
        r={...room("Field "+n),x:480,y:270,nativeVirtual:n,independent:true,lens:320,depth:2400};
        p.rooms.push(r);
        obj=null;
        clean=false;
      });
    });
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
        if (a.source) btn(box, "Dialogue", () => openDialogue(a.source));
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
    inspector(right,"Field/"+(obj?.kind||"Room"));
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
function inWalkArea(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    const cross = (x - a.x) * (b.y - a.y) - (y - a.y) * (b.x - a.x);
    if (
      Math.abs(cross) < 1e-7 &&
      x >= Math.min(a.x, b.x) &&
      x <= Math.max(a.x, b.x) &&
      y >= Math.min(a.y, b.y) &&
      y <= Math.max(a.y, b.y)
    )
      return true;
    if (
      a.y > y !== b.y > y &&
      x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
function validWalkArea(points) {
  if (
    !Array.isArray(points) ||
    points.length < 3 ||
    points.length > 200 ||
    points.some(
      (p) =>
        !p ||
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        p.x < 0 ||
        p.x > 960 ||
        p.y < 0 ||
        p.y > 540,
    )
  )
    return false;
  const cross = (a, b, c) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 1) return false;
    area += a.x * b.y - b.x * a.y;
    for (let j = i + 1; j < points.length; j++) {
      if (j === i + 1 || (i === 0 && j === points.length - 1)) continue;
      const c = points[j],
        d = points[(j + 1) % points.length];
      const ab1 = cross(a, b, c),
        ab2 = cross(a, b, d),
        cd1 = cross(c, d, a),
        cd2 = cross(c, d, b);
      if (
        ab1 * ab2 <= 0 &&
        cd1 * cd2 <= 0 &&
        Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) <=
          Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) &&
        Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) <=
          Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y))
      )
        return false;
    }
  }
  return Math.abs(area) > 1;
}
function makeWalkTriangles(points) {
  const cross = (a, b, c) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const vertices = points.map((p) => ({ x: p.x, y: p.y }));
  let signed = 0;
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % vertices.length];
    signed += a.x * b.y - b.x * a.y;
  }
  if (signed < 0) vertices.reverse();
  let ears = [];
  while (vertices.length > 3) {
    let found = false;
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[(i + vertices.length - 1) % vertices.length],
        b = vertices[i],
        c = vertices[(i + 1) % vertices.length];
      if (cross(a, b, c) <= 1e-7) continue;
      if (
        vertices.some(
          (p, j) =>
            j !== i &&
            j !== (i + 1) % vertices.length &&
            j !== (i + vertices.length - 1) % vertices.length &&
            cross(a, b, p) >= -1e-7 &&
            cross(b, c, p) >= -1e-7 &&
            cross(c, a, p) >= -1e-7,
        )
      )
        continue;
      ears.push([a, b, c]);
      vertices.splice(i, 1);
      found = true;
      break;
    }
    if (!found)
      throw Error("Remove points that lie on the same straight line.");
  }
  ears.push(vertices);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  for (let level = 0; level < 3; level++)
    ears = ears.flatMap(([a, b, c]) => {
      const ab = mid(a, b),
        bc = mid(b, c),
        ca = mid(c, a);
      return [
        [a, ab, ca],
        [ab, b, bc],
        [ca, bc, c],
        [ab, bc, ca],
      ];
    });
  return ears;
}
function inWalkTriangle(t, x, y) {
  const side = (a, b) => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
  return (
    side(t[0], t[1]) >= -1e-6 &&
    side(t[1], t[2]) >= -1e-6 &&
    side(t[2], t[0]) >= -1e-6
  );
}
function blocked(a, x, y) {
  return (
    (a.walkArea &&
      !(a.walkTriangles
        ? a.walkTriangles.some((t) => inWalkTriangle(t, x, y))
        : inWalkArea(a.walkArea, x, y))) ||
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
const npcImages = new Map();
async function loadNpcAsset(asset) {
  const manager = new T.LoadingManager();
  manager.setURLModifier((url) => {
    if (!/^(blob:|data:)/.test(url)) throw Error("Embed model textures first.");
    return url;
  });
  const bytes = awaitBytes(asset.src);
  if (asset.ext === "glb") {
    const gltf = await new GLTFLoader(manager).parseAsync(bytes, "");
    return { root: gltf.scene, clips: gltf.animations };
  }
  if (asset.ext === "fbx") {
    const root = new FBXLoader(manager).parse(bytes, "");
    return { root, clips: root.animations || [] };
  }
  if (asset.ext === "obj")
    return {
      root: new OBJLoader(manager).parse(new TextDecoder().decode(bytes)),
      clips: [],
    };
  throw Error("Use a GLB, FBX or OBJ model.");
}
async function npcClipOptions(parent, asset, npc, title = "NPC animation") {
  const note = hint(parent, "Loading model animations…");
  try {
    const { root, clips } = await loadNpcAsset(asset);
    root.traverse((m) => {
      m.geometry?.dispose();
      for (const mat of [m.material].flat())
        if (mat) {
          mat.map?.dispose();
          mat.dispose();
        }
    });
    if (!note.isConnected) return;
    if (clips.length) {
      const input = field(
        parent,
        title,
        npc,
        "npcClip",
        clips.map((clip, i) => ({
          id: i,
          name: clip.name || "Clip " + (i + 1),
        })),
      );
      note.before(input.parentElement);
      note.remove();
    } else note.textContent = "This model has no embedded animation clips.";
  } catch (e) {
    if (note.isConnected)
      note.textContent = "Animation list unavailable: " + e.message;
  }
}
function initNpcImages(room, repaint) {
  let closed = false;
  const renderers = [];
  const npcs = room.objects.flatMap((o) => {
    if (o.kind === "NPC" && o.model) return [o];
    if (o.kind === "Enemy") {
      const enemy = p.enemies.find((e) => e.id === o.enemyId);
      if (enemy?.model) return [{ ...enemy, id: o.id, kind: o.kind }];
    }
    return [];
  });
  for (const npc of npcs) {
    const asset = p.models.find((m) => m.id === npc.model);
    if (!asset) continue;
    loadNpcAsset(asset)
      .then(({ root, clips }) => {
        if (closed) {
          root.traverse((m) => m.geometry?.dispose());
          return;
        }
        const bounds = new T.Box3().setFromObject(root),
          height = bounds.getSize(new T.Vector3()).y;
        if (!Number.isFinite(height) || height <= 0)
          throw Error("Model has no visible height.");
        const pivot = new T.Group(),
          center = bounds.getCenter(new T.Vector3());
        root.position.sub(new T.Vector3(center.x, bounds.min.y, center.z));
        pivot.add(root);
        pivot.scale.setScalar(1.6 / height);
        pivot.rotation.y = ((asset.yaw || 0) * Math.PI) / 180;
        const scene = new T.Scene();
        scene.add(pivot, new T.HemisphereLight(0xffffff, 0x777777, 2));
        const light = new T.DirectionalLight(0xffffff, 1.5);
        light.position.set(2, 4, 3);
        scene.add(light);
        const camera = new T.OrthographicCamera(-1, 1, 2.05, -0.45, 0.01, 100);
        camera.position.set(0, 1, 5);
        camera.lookAt(0, 0.8, 0);
        const renderer = new T.WebGLRenderer({
          alpha: true,
          antialias: true,
          preserveDrawingBuffer: true,
        });
        renderer.setSize(176, 220, false);
        renderer.setClearColor(0, 0);
        const mixer = new T.AnimationMixer(root);
        if (clips[npc.npcClip || 0])
          mixer.clipAction(clips[npc.npcClip || 0]).play();
        const item = { renderer, root, mixer, ready: true };
        renderers.push(item);
        npcImages.set(npc.id, item);
        renderer.render(scene, camera);
        repaint();
        let last = performance.now();
        item.timer = setInterval(() => {
          const now = performance.now();
          mixer.update(Math.min(0.1, (now - last) / 1000));
          last = now;
          renderer.render(scene, camera);
          repaint();
        }, 80);
      })
      .catch((err) => {
        if (!closed) tip("NPC model preview: " + err.message);
      });
  }
  cleanup.push(() => {
    closed = true;
    for (const item of renderers) {
      clearInterval(item.timer);
      item.mixer.stopAllAction();
      item.root.traverse((m) => {
        m.geometry?.dispose();
        for (const mat of [m.material].flat())
          if (mat) {
            mat.map?.dispose();
            mat.dispose();
          }
      });
      item.renderer.dispose();
    }
    npcImages.clear();
  });
}
let nativePicking = null;
let nativeRoutePicking = null;
let routeEditing = null, spawnPicking=null, spawnSlot=0;
let walkDrawing = false,
  walkPoints = [],
  walkRoom = null;
function draw(n, a) {
  let cv = $("canvas", n);
  cv.width = 960;
  cv.height = 540;
  cv.id = "field";
  let g = cv.getContext("2d"),
    img = new Image();
  let decoded,
    problem = "Loading disc view…";
  const nativePickView = !game && (nativePicking || nativeRoutePicking) && a.nativeSource;
  const discView = a.source || nativePickView;
  if (discView)
    resolveScene(discView)
      .then((scene) => {
        decoded = scene;
        paint();
      })
      .catch((e) => {
        problem = e.message;
        paint();
      });
  if (a.bg) {
    img.onload = paint;
    img.src = a.bg;
  }
  let plate;
  function cut(slot){
    plate=null;
    if(slot&&a.angles?.[slot]){
      plate=new Image();
      plate.onload=paint;
      plate.src=a.angles[slot];
    }
    paint();
  }
  function paint() {
    g.fillStyle = a.tint;
    g.fillRect(0, 0, 960, 540);
    if(plate?.naturalWidth)g.drawImage(plate,0,0,960,540);
    else if (discView) {
      if (!decoded) {
        g.fillStyle = "white";
        g.font = "20px system-ui";
        g.fillText(problem, 30, 54);
        return;
      }
      display(g, decoded, showFloor && !game);
      if (clean && !game) return;
    } else if (img.naturalWidth) g.drawImage(img, 0, 0, 960, 540);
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
    if (!game && (showGrid || snap)) {
      g.save();
      g.strokeStyle = "#9ee8e33a";
      g.beginPath();
      for (let i = 30; i < 960; i += 30) {
        g.moveTo(i, 0);
        g.lineTo(i, 540);
        g.moveTo(0, i);
        g.lineTo(960, i);
      }
      g.stroke();
      g.restore();
    }
    const points = walkDrawing && !game ? walkPoints : a.walkArea;
    if (!game && points?.length) {
      g.save();
      g.beginPath();
      g.moveTo(points[0].x, points[0].y);
      for (const p of points.slice(1)) g.lineTo(p.x, p.y);
      if (!walkDrawing && points.length >= 3) {
        g.closePath();
        g.fillStyle = "#55d6a344";
        g.fill();
      }
      if (!walkDrawing && a.walkTriangles) {
        g.strokeStyle = "#82f4c3aa";
        g.lineWidth = 0.7;
        for (const tri of a.walkTriangles) {
          g.beginPath();
          g.moveTo(tri[0].x, tri[0].y);
          g.lineTo(tri[1].x, tri[1].y);
          g.lineTo(tri[2].x, tri[2].y);
          g.closePath();
          g.stroke();
        }
        g.beginPath();
        g.moveTo(points[0].x, points[0].y);
        for (const p of points.slice(1)) g.lineTo(p.x, p.y);
        g.closePath();
      }
      g.lineWidth = 3;
      g.strokeStyle = "#82f4c3";
      g.stroke();
      for (const p of points) {
        g.beginPath();
        g.arc(p.x, p.y, 5, 0, Math.PI * 2);
        g.fillStyle = "#e6fff3";
        g.fill();
      }
      g.restore();
    }
    if (!game && obj?.kind === "NPC" && obj.nativeRoute?.length && a === r && discView) {
      g.save(); g.strokeStyle = "#70d8ec"; g.fillStyle = "#70d8ec"; g.lineWidth = 2;
      g.beginPath(); obj.nativeRoute.forEach((q,i) => i ? g.lineTo(q.screenX,q.screenY) : g.moveTo(q.screenX,q.screenY)); g.stroke();
      obj.nativeRoute.forEach((q,i) => { g.beginPath(); g.arc(q.screenX,q.screenY,8,0,Math.PI*2); g.fill(); g.fillStyle="#102026"; g.font="bold 10px sans-serif"; g.textAlign="center"; g.fillText(String(i+1),q.screenX,q.screenY+3); g.fillStyle="#70d8ec"; }); g.restore();
    }
    if (!game && obj?.localBattle && obj.battleSpawn && a===r) {
      [obj.battleSpawn,...(obj.allies||[]).map(o=>o.point)].forEach((spot,i)=>{
      if(!spot)return;
      const {x,y}=spot;
      g.save(); g.fillStyle="#ec684d";g.beginPath();g.arc(x,y,10,0,Math.PI*2);g.fill();
      g.font="bold 16px sans-serif";g.fillText("Enemy "+(i+1),x+14,y+5);g.restore();
      });
    }
    if (!game && obj?.kind === "NPC" && obj.route?.length && a === r) {
      g.save();
      g.strokeStyle = "#f2d080";
      g.lineWidth = 2;
      g.setLineDash([7, 5]);
      g.beginPath();
      g.moveTo(obj.x, obj.y);
      for (const waypoint of obj.route) g.lineTo(waypoint.x, waypoint.y);
      g.lineTo(obj.x, obj.y);
      g.stroke();
      g.setLineDash([]);
      obj.route.forEach((point, i) => {
        g.fillStyle = "#f2d080";
        g.beginPath();
        g.arc(point.x, point.y, 10, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#20211f";
        g.font = "bold 11px sans-serif";
        g.textAlign = "center";
        g.fillText(String(i + 1), point.x, point.y + 4);
      });
      g.restore();
    }
    for (let original of [
      ...a.objects,
      game
        ? { kind: "Spawn", name: "You", x: game.x, y: game.y }
        : { kind: "Spawn", name: "Start", x: a.x, y: a.y },
    ]) {
      const spot = game?.npcPositions?.[original.id];
      const o = spot ? { ...original, x: spot.x, y: spot.y } : original;
      if (game?.done.has(o.id) || (game && o.kind === "Event" && o.enter))
        continue;
      let c = colors[o.kind];
      g.save();
      g.translate(o.x, o.y);
      g.fillStyle = c;
      g.strokeStyle = c;
      if (["NPC", "Enemy"].includes(o.kind) && npcImages.get(o.id)?.ready) {
        const image = npcImages.get(o.id).renderer.domElement;
        g.drawImage(image, -44, -100, 88, 110);
      } else if (o.kind === "Wall") {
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
      if (original === obj && !game) {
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
  initNpcImages(a, paint);
  return { cv, paint, cut };
}
function fieldView(mid, right) {
  if (nativePicking && nativePicking !== obj?.id) nativePicking = null;
  if (nativeRoutePicking && nativeRoutePicking !== obj?.id) nativeRoutePicking = null;
  if (routeEditing && routeEditing !== obj?.id) routeEditing = null;
  if (walkRoom !== r.id) {
    routeEditing = null;
    nativePicking = null;
    walkDrawing = false;
    walkPoints = [];
    walkRoom = r.id;
  }
  let top = row(mid);
  $("h2", top, r.name, "grow");
  if (r.source) btn(top, "Dialogue", () => openDialogue(r.source), "primary");
  btn(top, "Room settings", () => {
    obj = null;
    render();
  });
  btn(top, "Copy room", () =>
    edit(() => {
      let copy = structuredClone(r),
        refs = new Map([[r.id, id()]]);
      for (let o of copy.objects) refs.set(o.id, id());
      copyDecisions(copy.objects);
      copy.id = refs.get(r.id);
      copy.name += " copy";
      if (copy.nativeVirtual) copy.nativeVirtual=freeNativeNumber();
      for (let o of copy.objects) {
        o.id = refs.get(o.id);
        if (o.target === r.id) o.target = copy.id;
        for (let e of o.events)
          if (["Walk", "Focus", "Go","MoveNPC","Unlock","Battle"].includes(e.op) && refs.has(e.value))
            e.value = refs.get(e.value);
      }
      p.rooms.push(copy);
      r = copy;
      obj = null;
    }),
  );
  btn(top, "▶ Test room", () => {
    if (walkDrawing) return tip("Finish or cancel the walkable area first.");
    if (blocked(r, r.x, r.y))
      return tip("Move Start inside the walkable area first.");
    start(r.id);
  });
  let { cv, paint } = draw(mid, r),
    drag,
    origin,
    moved = false;
  const tools = row(mid);
  if (r.source) {
    btn(
      tools,
      "Floor",
      () => {
        showFloor = !showFloor;
        render();
      },
      showFloor ? "active" : "",
    );
    btn(
      tools,
      "Art only",
      () => {
        clean = !clean;
        render();
      },
      clean ? "active" : "",
    );
  } else clean = false;
  btn(
    tools,
    "Grid",
    () => {
      showGrid = !showGrid;
      render();
    },
    showGrid ? "active" : "",
  );
  btn(
    tools,
    "Snap 30 px",
    () => {
      snap = !snap;
      render();
    },
    snap ? "active" : "",
  );
  btn(
    tools,
    walkDrawing ? "Finish area" : "Draw walk area",
    () => {
      if (!walkDrawing) {
        walkDrawing = true;
        walkPoints = [];
        clean = false;
        render();
        return;
      }
      if (r.independent && walkPoints.length>18) return tip("An independent floor supports up to 18 corners. Undo a point to continue.");
      if (!validWalkArea(walkPoints))
        return tip("Add at least three points around a non-crossing area.");
      if (!inWalkArea(walkPoints, r.x, r.y))
        return tip("Include the Start marker inside your walkable area.");
      let triangles;
      try {
        triangles = makeWalkTriangles(walkPoints);
      } catch (e) {
        return tip(e.message);
      }
      edit(() => {
        r.walkArea = walkPoints.map((p) => ({ ...p }));
        r.walkTriangles = triangles;
        walkDrawing = false;
        walkPoints = [];
      });
    },
    walkDrawing ? "primary" : "",
  );
  if (walkDrawing) {
    btn(tools, "Undo point", () => {
      walkPoints.pop();
      paint();
    });
    btn(tools, "Cancel area", () => {
      walkDrawing = false;
      walkPoints = [];
      render();
    });
    hint(
      mid,
      "Click around the floor to outline where the player can walk. Finish area creates small triangles. Include Start inside it.",
    );
  } else if (r.walkArea)
    btn(tools, "Clear walk area", () =>
      edit(() => {
        delete r.walkArea;
        delete r.walkTriangles;
      }),
    );
  const coords = $("small", tools, "960 × 540", "grow");
  const clamp = (v, max) =>
    Math.min(max, Math.max(10, snap ? Math.round(v / 30) * 30 : v));

  const pos = (e) => {
    let b = cv.getBoundingClientRect();
    return [
      Math.round(((e.clientX - b.x) * 960) / b.width),
      Math.round(((e.clientY - b.y) * 540) / b.height),
    ];
  };
  cv.onpointerdown = (e) => {
    if (clean) return;
    let [x, y] = pos(e);
    if (nativeRoutePicking && obj?.id === nativeRoutePicking) {
      const current = obj, source = r.source || r.nativeSource;
      if (!source) return tip("Choose the original disc scene first.");
      resolveScene(source).then((scene) => {
        if (obj !== current || nativeRoutePicking !== current.id) return;
        const point = pickFloor(scene, x, y);
        if (!point) return tip("Choose a green native floor triangle.");
        if ((current.nativeRoute?.length || 0) >= 16) return tip("A native route can have up to 16 points.");
        edit(() => (current.nativeRoute ??= []).push({x:Math.round(point.x/65536), z:Math.round(point.z/65536), screenX:x, screenY:y}));
      }).catch((e) => tip(e.message));
      return;
    }
    if (nativePicking && obj?.id === nativePicking) {
      const current = obj,
        source = r.source || r.nativeSource;
      if (!source) return tip("Choose an original disc scene first.");
      resolveScene(source)
        .then((scene) => {
          if (obj !== current || nativePicking !== current.id) return;
          const point = pickFloor(scene, x, y);
          if (!point)
            return tip(
              "Choose a green walkable triangle on the original scene.",
            );
          edit(() => {
            current.nativeX = Math.round(point.x / 65536);
            current.nativeZ = Math.round(point.z / 65536);
            current.nativeY ??= 0;
            nativePicking = null;
          });
        })
        .catch((e) => tip(e.message));
      return;
    }
    if (spawnPicking && obj?.id===spawnPicking) {
      if (blocked(r,x,y)) return tip("Choose a walkable location.");
      spawnPicking=null;
      edit(()=>{if(spawnSlot===0)obj.battleSpawn={x,y};else if(obj.allies?.[spawnSlot-1])obj.allies[spawnSlot-1].point={x,y};});
      return;
    }
    if (routeEditing && obj?.id === routeEditing) {
      if (blocked(r, x, y))
        return tip("Choose a point inside the walk area and away from walls.");
      edit(() => {
        (obj.route ??= []).push({ x, y });
      });
      return;
    }
    if (walkDrawing) {
      if (walkPoints.length < 200) walkPoints.push({ x, y });
      paint();
      return;
    }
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
      origin = { x: x - drag.x, y: y - drag.y };
      moved = false;
      cv.setPointerCapture(e.pointerId);
    }
    paint();
  };
  cv.onpointermove = (e) => {
    let [x, y] = pos(e);
    coords.textContent = "X " + x + "   Y " + y;
    if (drag) {
      let nx = clamp(x - origin.x, 950),
        ny = clamp(y - origin.y, 530);
      if (nx === drag.x && ny === drag.y) return;
      if (!moved) {
        mark();
        moved = true;
      }
      drag.x = nx;
      drag.y = ny;
      paint();
    }
  };
  cv.onpointerup = cv.onpointercancel = () => {
    if (walkDrawing || routeEditing || nativePicking || nativeRoutePicking) return;
    if (moved) queueDraft();
    moved = false;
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
    field(right, "Room music", r, "music", none(p.sounds));
    field(right, "Ambience", r, "ambience", none(p.sounds));
    if(r.music||r.ambience){
      let stop;
      btn(right,"Preview room mix",()=>{stop?.(); stop=roomAudio(r)});
      btn(right,"Stop mix",()=>stop?.());
      cleanup.push(()=>stop?.());
    }
    h(right, "Room number and camera");
    const virtualEnabled = !!r.nativeVirtual;
    const toggle = $("label", right, "Use a separate room number");
    const check = $("input", toggle); check.type="checkbox"; check.checked=virtualEnabled;
    check.onchange = () => edit(() => {
      if (!check.checked) { delete r.nativeVirtual; delete r.independent; }
      else r.nativeVirtual=freeNativeNumber();
    });
    if (virtualEnabled) {
      field(right, "Studio room number (451–999)", r, "nativeVirtual");
      r.independent ??= false;
      field(right,"Independent room",r,"independent");
      if (r.independent) {
        r.lens ??= 320; r.depth ??= 2400;
        field(right,"Focal length (200–800)",r,"lens");
        field(right,"Camera distance (1000–6000)",r,"depth");
        hint(right,"Disc 1 • Fixed 45° camera. Import an image and draw a walk area. Drag Start, NPCs and exits onto the floor. Choose a native game model for each NPC. Use Events to grant a pass or lock an exit.");
      } else hint(right, "Choose a disc template and import a background. This experimental room has its own number and Studio content, but uses the template’s camera, collision and original scripts. Test only with a disposable save.");
    }

    h(right,"Background");
    btn(right, "Import background", () =>
      pick("image/png,image/jpeg,image/webp", async (f) => {
        let src = await data(f);
        edit(() => {
          if (r.source) r.nativeSource = { ...r.source };
          delete r.source;
          delete r.walkArea;
          delete r.walkTriangles;
          r.bg = src;
        });
      }),
    );
    if (r.bg) btn(right, "Clear image", () => edit(() => (r.bg = "")));
    if (r.bg && (r.nativeSource || r.independent)) {
      btn(right, "Export native backgrounds", exportNativeBackgrounds);
      hint(
        right,
        r.independent ? "Independent field · " + (r.walkTriangles?.length || 0) + " triangles" : `Native target M${String(nativeRoomRef(r).map).padStart(3, "0")} · camera ${r.nativeSource.camera + 1}. Native collision and scripts remain those of the original room.`,
      );
    }
    if(r.independent){
      h(right,"Live terrain");
      hint(right,"Sample a floor-only GLB at walk mesh corners. The player follows the surface. Imported enemies bend their legs on slopes.");
      btn(right,"Sample terrain",()=>pick(".glb",async file=>{
        const points=r.walkTriangles?.flat().map(p=>world(r,p));
        if(!points?.length)throw Error("Draw a walk mesh first.");
        const heights=await terrain(await file.arrayBuffer(),points,0,0,0);
        edit(()=>{r.enemySurface=Object.fromEntries(points.map((q,i)=>[q.x+","+q.z,heights[i]]))});
      }));
      if(r.enemySurface){
        const hs=Object.values(r.enemySurface);
        hint(right,"Live surface · "+hs.length+" corners · "+Math.min(...hs)+" to "+Math.max(...hs)+" units");
        btn(right,"Return to flat terrain",()=>edit(()=>delete r.enemySurface));
      }
      h(right,"Cinematic views");
      btn(right,"Render four views from GLB",()=>pick(".glb",async file=>{
        const views=await roomViews(await file.arrayBuffer(),+r.lens,+r.depth);
        if(!confirm("Replace all four backgrounds? The floor and object positions will stay in place."))return;
        edit(()=>{r.bg=views[0];r.angles={1:views[1],2:views[2],3:views[3]}});
      }));
      hint(right,"Use a Y-up set in native units with its floor at Y = 0. Re-render after changing the lens or distance.");
      hint(right,"Import artwork for each direction at the same distance and 45° tilt. Use /cut 0 to return to the main view.");
      for(let i=1;i<=3;i++){
        const src=r.angles?.[i];
        if(src){const thumb=$("img",right);thumb.src=src;thumb.style.width="100%";}
        btn(right,(src?"Replace":"Add")+" /cut "+i+" · "+i*90+"°",()=>pick("image/png,image/jpeg,image/webp",async f=>{
          const url=await data(f);edit(()=>{r.angles??={};r.angles[i]=url});
        }));
        if(src)btn(right,"Remove view "+i,()=>edit(()=>delete r.angles[i]));
      }
    }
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
  if (routeEditing && routeEditing !== obj.id) routeEditing = null;
  field(right, "Name", obj, "name");
  let xy = $("div", right, null, "cols");
  field(xy, "X", obj, "x");
  field(xy, "Y", obj, "y");
  if (obj.kind === "Door") {
    field(right, "Destination", obj, "target", none(p.rooms));
    h(right, "Native game exit");
    obj.nativeDoor ??= false;
    field(right, "Enable native exit", obj, "nativeDoor");
    if (obj.nativeDoor) {
      obj.nativeY ??= 0; obj.nativeRadius ??= 200; obj.nativeDestination ??= 1; obj.nativeAllViews ??= true;
      if (r.independent) {
        field(right,"Native interaction radius",obj,"nativeRadius");
        field(right,"Destination map number",obj,"nativeDestination");
        hint(right,"Drag the exit marker onto the walk area.");
      } else {
      if (Number.isInteger(obj.nativeX) && Number.isInteger(obj.nativeZ)) {
        field(right, "Native world X", obj, "nativeX"); field(right, "Native world Z", obj, "nativeZ");
      }
      field(right, "Native marker height", obj, "nativeY");
      field(right, "Native interaction radius", obj, "nativeRadius");
      field(right, "Destination map number", obj, "nativeDestination");
      field(right, "Show exit in all camera views", obj, "nativeAllViews");
      const pick = btn(right, nativePicking === obj.id ? "Cancel native exit position" : "Pick native exit position", () => {
        nativePicking = nativePicking === obj.id ? null : obj.id;
        nativeRoutePicking = null; routeEditing = null; showFloor = !!nativePicking; render();
      });
      pick.disabled = !(r.source || r.nativeSource);
      hint(right, (r.source || r.nativeSource) ? "Pick a green triangle on the original template floor. The replacement image returns after picking. Test the destination with a spare save." : "Select an original disc scene as the room template first.");
      }
      btn(right,"Edit exit conditions ("+obj.events.length+")",()=>{tab="Events";render();});
      btn(right, "Export native exits", exportNativeDoors);
    }
  }
  if (obj.kind === "Wall") {
    field(right, "Width", obj, "w");
    field(right, "Depth", obj, "h");
  } else {
    if (obj.kind === "Enemy") {
      obj.enemyId ??= "";
      field(right, "Enemy definition", obj, "enemyId", none(p.enemies));
      if (obj.enemyId) {
        btn(right, "Edit enemy definition", () => {
          selected.Enemies = obj.enemyId;
          tab = "Enemies";
          render();
        });
        hint(
          right,
          "This enemy definition can be shared by several room encounters.",
        );
      } else {
        field(right, "Health", obj, "hp");
        field(right, "Attack", obj, "damage");
        field(right, "Drop item", obj, "reward");
        btn(right, "Save as reusable enemy", () =>
          edit(() => {
            const enemy = {
              id: id(),
              name: obj.name,
              model: obj.model || "",
              npcClip: 0,
              hp: obj.hp,
              reward: obj.reward || "",
              script: [
                { op: "Attack", name: "Attack", value: obj.damage, below: 100 },
              ],
            };
            p.enemies.push(enemy);
            obj.enemyId = enemy.id;
            selected.Enemies = enemy.id;
          }),
        );
      }
    }
    if (obj.kind === "Event") {
      obj.enter ??= false;
      field(right, "Run once on first room entry", obj, "enter");
    }
    if (obj.kind === "NPC") {
  h(right,"Model and dialogue");
      field(right, "NPC model", obj, "model", none(p.models),()=>{obj.npcClip=0;render();});
      obj.dialogue ??= "";
      field(right, "Dialogue", obj, "dialogue", "textblock");
      obj.npcClip ??= 0;
      const asset = p.models.find((m) => m.id === obj.model);
      if (asset) npcClipOptions(right, asset, obj);
  h(right,"Walking route");
      obj.walkSpeed ??= 60;
      const speedInput = field(
        right,
        "Walking speed (pixels per second)",
        obj,
        "walkSpeed",
      );
      speedInput.min = "1";
      speedInput.max = "300";
      speedInput.onchange = () => {
        const value = Number(speedInput.value);
        if (!Number.isFinite(value) || value < 1 || value > 300) {
          speedInput.value = obj.walkSpeed;
          return tip("Walking speed must be between 1 and 300.");
        }
        mark();
        obj.walkSpeed = value;
        render();
      };
      btn(
        right,
        routeEditing === obj.id ? "Finish route" : "Draw walking route",
        () => {
          routeEditing = routeEditing === obj.id ? null : obj.id;
          render();
        },
      );
      if (routeEditing === obj.id)
        hint(
          right,
          "Click points on the field. The NPC walks from its starting position through each point and loops back.",
        );
      if (obj.route?.length) {
        hint(right, obj.route.length + " route points");
        btn(right, "Undo route point", () => edit(() => obj.route.pop()));
        btn(right, "Clear route", () => edit(() => (obj.route = [])));
      }
      h(right, "Native game NPC");
      obj.nativeDonor ??= "";
      field(right, "Native game model", obj, "nativeDonor", [
        { id:"custom",name:"Use selected NPC model and clip" },
        { id: "", name: "— None —" },
        { id: "torres", name: "Torres · Disc 1" },
        { id: "wayne", name: "Wayne · Disc 1" },
      ]);
      if (obj.nativeDonor) {
        obj.choiceEnabled ??= false;
        field(right,"Ask a Yes / No question",obj,"choiceEnabled");
        if (obj.choiceEnabled) {
          obj.prompt ??= "";
          obj.yesScene ??= obj.dialogue || "";
          obj.noScene ??= "";
          field(right,"Question (26 characters)",obj,"prompt");
          field(right,"Yes · run Events and play",obj,"yesScene","textblock");
          field(right,"No · play without changes",obj,"noScene","textblock");
  h(right,"Battle and opponents");
          obj.afterYesFight ??= "";
          field(right,"Battle after Yes",obj,"afterYesFight",[
            {id:"",name:"No battle"},{id:"disc",name:"M030 · two rats"},
            ...p.enemies.filter(e=>e.nativePack).map(e=>({id:e.id,name:e.name+" · "+e.nativePack})),
          ]);
          if(obj.afterYesFight){
            if(obj.afterYesFight!=="disc"){
              obj.fightCount ??= 1;
              obj.localBattle ??= false;
              if(r.independent) field(right,"Fight on this walk mesh",obj,"localBattle");
              if (r.independent && obj.localBattle) {
                const place=i=>btn(right,spawnPicking===obj.id && i===spawnSlot?"Cancel selection":"Place enemy "+(i+1),()=>{
                  spawnPicking=spawnPicking===obj.id && i===spawnSlot?null:obj.id;
                  spawnSlot=i;
                  routeEditing=null;
                  render();
                });
                place(0);
                obj.allies??=[];
                obj.allies.forEach((slot,i)=>{
                  field(right,"Enemy "+(i+2),slot,"id",p.enemies.filter(e=>e.nativePack));
                  place(i+1);
                  btn(right,"Remove enemy "+(i+2),()=>edit(()=>{spawnPicking=null;obj.allies.splice(i,1);}));
                });
                if(obj.allies.length<5)btn(right,"Add opponent",()=>edit(()=>{
                  obj.allies.push({id:obj.afterYesFight});
                  spawnSlot=obj.allies.length;spawnPicking=obj.id;routeEditing=null;
                }));
                hint(right,"Click the floor to place each numbered spawn. Leave room between opponents and the player.");
              } else bounded(right,"Enemies",obj,"fightCount",1,3);
            }
            const here=r.independent && obj.localBattle && obj.afterYesFight!=="disc";
            hint(right,"Requires Enemy import. "+(here?"Fight here.":"Fight in M030, then return.")+" Events apply on victory.");

          }
          if(r.independent) {
  h(right,"Camera moves");
            hint(right,"Chain /camera lines to build a path. Use /cut 1, 2 or 3 for imported angles. Camera lines use zoom %, horizontal shift, vertical shift and frames. Zoom 100–200. A 30-frame move takes one second.");
            btn(right,"Add curved opening shot",()=>edit(()=>{
              obj.yesScene="/curve 180 70 -50 150 -30 0 45\n"+obj.yesScene;
            }));
            btn(right,"Frame Yes scene with camera moves",()=>edit(()=>{
              obj.yesScene="/camera 150 -30 0 30\n"+obj.yesScene+"\n/camera 100 0 0 30";
            }));
          }
          hint(right,"One subtitle per line. Use /turn 2048 to face the opposite of yaw 0 or /wait 30 for one second. Requirements apply before the question. These scenes replace regular dialogue in game.");
        }
  h(right,"Placement and facing");
        if(obj.nativeDonor==="custom"){
          obj.nativeHeight??=420;
          field(right,"Model height (50–2000)",obj,"nativeHeight");
          hint(right,"Choose an NPC model and animation above. One clip loops while stationary and on patrol. Use an in-place clip. Textures become triangle colors.");
        }
        obj.nativeY ??= 0;
        obj.nativeYaw ??= 0;
        obj.nativeRadius ??= 260;
        obj.nativeAllViews ??= true;
        if (r.independent) {
          field(right,"Native facing (0–4095)",obj,"nativeYaw");
          field(right,"Talk radius",obj,"nativeRadius");
          hint(right,"Drag the NPC onto the mesh. The game uses the Studio route and selected animation. Use one line of plain English.");
        } else {
        if (Number.isInteger(obj.nativeX) && Number.isInteger(obj.nativeZ)) {
          field(right, "Native world X", obj, "nativeX");
          field(right, "Native world Z", obj, "nativeZ");
        }
        field(right, "Native world height", obj, "nativeY");
        field(right, "Native facing (0–4095)", obj, "nativeYaw");
        field(right, "Talk radius", obj, "nativeRadius");
        field(right, "Show in all camera views", obj, "nativeAllViews");
        const pick = btn(
          right,
          nativePicking === obj.id
            ? "Cancel native position"
            : "Pick native floor position",
          () => {
            nativePicking = nativePicking === obj.id ? null : obj.id;
            routeEditing = null;
            nativeRoutePicking = null;
            showFloor = !!nativePicking;
            render();
          },
        );
        if (!(r.source || r.nativeSource)) {
          pick.disabled = true;
          hint(
            right,
            "Switch to the original disc scene to pick its native floor. A replacement background can be linked after picking.",
          );
        } else if (nativePicking === obj.id)
          hint(
            right,
            "Click a green triangle on the original floor. Check height in the game.",
          );
        const routePick = btn(right, nativeRoutePicking === obj.id ? "Finish native route" : "Pick native route points", () => {
          nativeRoutePicking = nativeRoutePicking === obj.id ? null : obj.id;
          nativePicking = null; routeEditing = null; showFloor = !!nativeRoutePicking; render();
        });
        routePick.disabled = !(r.source || r.nativeSource) || !Number.isInteger(obj.nativeX) || !Number.isInteger(obj.nativeZ);
        if (nativeRoutePicking === obj.id) hint(right, "Click up to 16 green floor points in order, then finish. The route loops back to the native start.");
        if (obj.nativeRoute?.length) {
          hint(right, obj.nativeRoute.length + " native route points. Keep each segment on the same floor level.");
          btn(right, "Undo native route point", () => edit(() => obj.nativeRoute.pop()));
          btn(right, "Clear native route", () => edit(() => obj.nativeRoute = []));
        }
        }
        btn(right, "Export native NPCs", exportNativeNpcs);
        if (!r.independent && obj.nativeDonor!=="custom") hint(
          right,
          "Disc NPCs use the selected disc model and its idle animation, including while moving. Native routes use separate floor points. Text must be one line of plain English.",
        );
      } else
        hint(right, "To export an imported model, choose Use selected NPC model and clip under Native game model.");
    } else if (obj.kind !== "Enemy" || !obj.enemyId)
      field(right, "Portrait model", obj, "model", none(p.models));
    btn(right, "Edit events (" + obj.events.length + ")", () => {
      tab = "Events";
      render();
    }).dataset.standalone="yes";
  }
  h(right,"Object actions");
  btn(right, "Duplicate", () =>
    edit(() => {
      obj = { ...structuredClone(obj), id: id(), x: Math.min(940, obj.x + 45) };
      copyDecisions([obj]);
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
function copyDecisions(objects){
  const events=objects.flatMap(o=>o.events),keys=new Map();
  for(const e of events)if(e.op==="Decision"){
    const key=id();
    for(const answer of ["yes","no"])keys.set(e.key+"/"+answer,key+"/"+answer);
    e.key=key;
  }
  for(const e of events)if(keys.has(e.when))e.when=keys.get(e.when);
}
function events(mid, right) {
  const tools=row(mid);
  btn(tools,"＋ Room entry",()=>edit(()=>{
    obj=entity("Event","On entry "+(1+r.objects.filter(x=>x.enter).length),r.x,r.y);
    obj.enter=true;
    r.objects.push(obj);
  }),"primary");
  btn(tools,"▶ Test room",()=>start(r.id));
  hint(mid,"Studio playtest • Room entries run on the first visit. Other sequences start on interaction. Linked rooms support native sequences in Game content. Use native NPCs and doors.");
  $("h2", mid, obj?.name || "Choose an object");
  if (!obj || obj.kind === "Wall") {
    hint(mid, "Select an interactive object or add one in Field.");
    return;
  }
  hint(
    mid,
    "Commands run in order before the object’s default action. Require stops the sequence if an item or flag is missing.",
  );
  if (!storyRoom(r) && (obj.nativeDoor || obj.nativeDonor))
    hint(mid,"Native story • Flag or Give sets a story flag. Require checks it. Take clears it. Use the same spelling on each object. A failed check cancels the whole interaction. Other commands work only in Studio.");
  if(!r.independent&&storyRoom(r))hint(mid,"Disc map • Use room entry, native NPCs or native doors. Walks follow connected floor triangles. Camera cut switches artwork. Focus returns to the original view.")
  if(r.independent)hint(mid,"Game content • Questions up to 26 characters, answers up to 12. Choose native models and exits in Field. Use plain English text.");
  if(obj.kind==="Event"){
    field(mid,"Sequence name",obj,"name");
    field(mid,"Run on first room entry",obj,"enter");
  }
  if(obj.kind==="Door"){
    obj.locked??=false;
    field(mid,"Locked until an Unlock step",obj,"locked");
  }
  const targets=kind=>r.objects.filter(x=>x.kind===kind);
  const decisions=p.rooms.flatMap(room=>room.objects.flatMap(o=>o.events.filter(e=>e.op==="Decision").flatMap(e=>
    ["yes","no"].map(k=>({id:e.key+"/"+k,name:room.name+" · "+(e.value||"Question")+" → "+e[k]})))));
  const titles={Cut:"Camera cut",Inventory:"Give inventory item",Choice:"Yes or stop",Decision:"Dialogue choice",MoveNPC:"Move NPC",Battle:"Start battle",Unlock:"Unlock door",Give:"Give story key",Focus:"Camera focus",Say:"Dialogue",Walk:"Move player",Sound:"Play audio",Go:"Change room",Flag:"Set flag"};
  let list = obj.events,
    inputs = {
      Decision:"Question",
      MoveNPC:"NPC",
      Battle:"Enemy in this room",
      Unlock:"Door in this room",
      Choice: "Ask a yes/no question (No exits)",
      Say: "Dialogue",
      Require: "Item or flag",
      Give: "Story key",
      Inventory:"Game inventory",
      Take: "Item",
      Flag: "Flag",
      Sound: "Audio",
      Go: "Destination",
      Heal: "HP",
      Wait: "Seconds",
      Cut: "Camera view",
      Focus: "Camera target (None resets)",
      Walk: "Walk toward marker",
      Fade: "Darkness % (0 restores view)",
      End: "Closing text",
    };
  for (let [i, s] of list.entries()) {
    let box = card(mid),
      line = row(box);
    $("strong", line, i + 1 + "  " + (titles[s.op]||s.op), "grow");
    for (let delta of [-1, 1])
      btn(line, delta > 0 ? "↓" : "↑", () =>
        edit(() => list.splice(i + delta, 0, ...list.splice(i, 1))),
      ).disabled = !list[i + delta];
    btn(line, "Remove", () => edit(() => list.splice(i, 1)));
    if((storyRoom(r)||(!obj.nativeDoor&&!obj.nativeDonor))&&(decisions.some(x=>!x.id.startsWith(s.key+"/"))||s.when)){
      s.when??="";
      field(box,"Run if",s,"when",[{id:"",name:"Always"},...decisions.filter(x=>!x.id.startsWith(s.key+"/"))]);
    }
    const control=field(
      box,
      inputs[s.op],
      s,
      "value",
      s.op==="Cut"?[0,1,2,3].map(i=>({id:String(i),name:i?"View "+i+(r.angles?.[i]?"":" · add image"):"Main view"})):
      s.op==="Inventory"?none(STUDIO_INVENTORY):
      s.op==="MoveNPC"?none(targets("NPC")):
      s.op==="Battle"?none(targets("Enemy")):
      s.op==="Unlock"?none(targets("Door")):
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
    if(s.op==="Cut"&&Number(s.value)){
      const slot=Number(s.value),src=r.angles?.[slot];
      if(src){const preview=$("img",box);preview.src=src;preview.style.width="100%"}
      btn(box,src?"Replace view artwork":"Choose view artwork",()=>pick("image/png,image/jpeg,image/webp",async f=>{
        const url=await data(f);
        edit(()=>{r.angles??={};r.angles[slot]=url});
      }));
      hint(box,r.independent?"Use the matching "+slot*90+"° view.":"Use artwork aligned to the existing actors. A cut changes the background only.");
      hint(box,"This view is shared by all cuts to slot "+slot+" in this room. Add Wait to hold the shot.");
    }
    if(s.op==="Inventory"){
      const input=$("input",box);
      input.type="search";
      input.placeholder="Filter by item, category or number";
      input.setAttribute("aria-label","Filter inventory items");
      box.insertBefore(input,control.parentElement);
      const caption=hint(box,"");
      input.oninput=()=>{
        const words=input.value.trim().toLowerCase().split(/\s+/);
        let matches=0;
        for(const option of control.options){
          if(!option.value)continue;
          const show=words.every(w=>option.text.toLowerCase().includes(w));
          if(show)matches++;
          option.hidden=!show&&!option.selected;
        }
        caption.textContent=matches+" matches. The game adds one item if there is room in the bag. Use Give story key for door conditions.";
      };
      input.oninput();
    }
    if(s.op==="Decision"){
      field(box,"First answer",s,"yes");
      field(box,"Second answer",s,"no");
      hint(box,"This answer is saved. Choose it under Run if on later steps, including in other rooms.");
    }
    if(s.op==="MoveNPC"){
      field(box,"Destination X",s,"x");
      field(box,"Destination Y",s,"y");
      const pick=$("select",box);
      pick.setAttribute("aria-label","Copy marker position");
      pick.add(new Option("Copy marker position…",""));
      for(const x of r.objects)pick.add(new Option(x.name,x.id));
      pick.onchange=()=>{const x=r.objects.find(x=>x.id===pick.value);if(x)edit(()=>{s.x=x.x;s.y=x.y})};
      if(blocked(r,s.x,s.y))hint(box,"Destination outside the walkable area.");
    }
    if(s.op==="Unlock"){
      const door=r.objects.find(x=>x.id===s.value);
      if(door){door.locked??=false;field(box,"Start this door locked",door,"locked")}
    }
    if(s.op==="Give"&&p.items.length){
      const names=$("datalist",box);names.id="items-"+i;control.setAttribute("list",names.id);
      for(const x of p.items)names.append(new Option(x.name,x.name));
    }
  }
  const native = !storyRoom(r) && (obj.nativeDoor || obj.nativeDonor);
  if (native) {
    const flags=new Set(p.rooms.flatMap(room=>room.objects)
      .filter(o=>o.nativeDoor || o.nativeDonor)
      .flatMap(o=>o.events.filter(e=>["Flag","Give"].includes(e.op) && e.value).map(e=>e.value)));
    if (flags.size) {
      h(right,"Require an existing flag");
      for (const value of flags)
        btn(right,value,()=>edit(()=>list.push({op:"Require",value})));
    }
    try { storyPrefix(obj); } catch (error) { hint(mid,error.message); }
  }
  const groups=native?[["Native commands",["Flag","Give","Require","Take"]]]:[
    ["Conversation",["Say","Decision","Choice"]],
    ["Action",["MoveNPC","Walk","Battle","Unlock","Go"]],
    ["Progress",["Inventory","Give","Take","Require","Flag","Heal","End"]],
    ["Cutscene",["Cut","Focus","Sound","Wait","Fade"]]
  ];
  function append(...steps){
    edit(()=>list.push(...steps));
    queueMicrotask(()=>document.querySelector("article .card:last-child")?.scrollIntoView({block:"nearest"}));
  }
  if(!native)btn(right,"＋ Cutscene",()=>append(
    {op:"Focus",value:targets("NPC")[0]?.id||obj.id},
    {op:"Say",value:""},{op:"Wait",value:1},{op:"Focus",value:""}));
  for(const [title,ops] of groups){
    h(right,title);
    for(const op of ops)btn(right,"＋ "+(native?op:titles[op]||op),()=>append({
      op,value:({Cut:"1",Heal:10,Wait:1,Fade:100})[op]??"",
      ...(op==="Decision"?{key:id(),yes:"Yes",no:"No"}:{}),
      ...(op==="MoveNPC"?{x:r.x,y:r.y}:{})
    }));
  }
}
function nativeContentView(left, mid, right) {
  h(left, "Game content");
  hint(left, "Bring supported changes into the bundled PC game.");
  $("h2", mid, "Use your work in the game");
  hint(
    mid,
    "Prepare the changes you want, then install them into the bundled game. You can also save a ZIP for manual installation.",
  );
  const fields = p.rooms.filter((a) => a.bg && (a.nativeSource || a.independent)).length;
  const studioRooms = p.rooms.filter(a => a.nativeVirtual).length;
  const npcs = p.rooms
    .flatMap((a) => a.objects)
    .filter((a) => a.kind === "NPC" && a.nativeDonor).length;
  const enemies = p.enemies.filter((a) => a.nativePack).length;
  const doors = p.rooms.flatMap(a => a.objects).filter(a => a.kind === "Door" && a.nativeDoor).length;
  const problems = [];
  let exported;
  for (const check of [
    () => {exported=compileStory(p,world,()=>({x:0,z:0}))},
    () => nativeRoomsText(),
    () => nativeNpcsText(false),
    () => nativeDoorsText(false),
    () => nativeBattlesText(false),
  ]) {
    try {
      check();
    } catch (error) {
      problems.push(error.message);
    }
  }
  const targets = new Set();
  for (const room of p.rooms.filter((a) => a.bg && (a.nativeSource || a.independent))) {
    const key = nativeRoomRef(room).map + "/" + nativeRoomRef(room).camera;
    if (targets.has(key))
      problems.push(
        "Two backgrounds target the same map and camera. Choose one for this project.",
      );
    targets.add(key);
  }
  for (const a of p.rooms.filter(a=>a.independent)) {
    if (!a.objects.some(o=>o.kind==="Door" && o.nativeDoor))
      hint(mid,a.name+" has no native exit. Add a Door and enable its native exit before entering.");
    if (!p.rooms.some(b=>b!==a && b.objects.some(o=>o.kind==="Door" && o.nativeDoor && o.nativeDestination===a.nativeVirtual)))
      hint(mid,a.name+" needs an entrance. Point a native exit in another room to "+a.nativeVirtual+".");
  }
  if (problems.length) {
    const warning = card(mid);
    $("strong", warning, "Before installing");
    for (const message of problems) $("p", warning, message, "danger");
  }
  const visual=card(mid);
  $("strong",visual,"Visual events and audio");
  const scripted=p.rooms.filter(storyRoom).flatMap(a=>a.objects)
    .filter(o=>o.events.length&&(!(o.nativeDonor||o.nativeDoor)||!simpleStory(o)||o.locked));
  if(exported)hint(visual,scripted.length+" visual sequences · "+exported.clips.size+" recordings");
  hint(visual,"Requires the 0.27 game. Use Give inventory item for equipment or Give story key for a flag. Native battles need an enemy pack. Fade darkens the background.");
  const skipped=p.rooms.filter(a=>!a.independent&&((!storyRoom(a)&&(a.music||a.ambience))||a.objects.some(o=>o.events.length&&!o.nativeDoor&&!o.nativeDonor&&!o.enter)));
  if(skipped.length)hint(visual,"Some events or audio lack a native map or supported trigger. Check "+skipped.map(a=>a.name).join(", ")+".");
  const editTools=row(visual);
  for(const dest of ["Events","Music","Sounds"])btn(editTools,dest,()=>{tab=dest;render()});
  for (const [title, detail, label, target] of [
    [
      "Separate room numbers · " + studioRooms,
      "Independent rooms use the drawn floor and Studio camera. Legacy rooms keep their template. Test on a spare save.",
      "Set up a Studio room",
      "Field",
    ],
    [
      "Backgrounds · " + fields,
      "Import one still image per independent room or replace an existing disc view.",
      "Choose a disc scene",
      "Disc scenes",
    ],
    [
      "NPCs · " + npcs,
      "Use your imported NPC model or choose Torres or Wayne. In independent rooms, drag the marker and draw its route.",
      "Set up an NPC",
      "Field",
    ],
    [
      "Native exits · " + doors,
      "Connect disc and Studio rooms using the destination map number.",
      "Set up an exit",
      "Field",
    ],
    [
      "Enemy rules · " + enemies,
      "Change HP and set attack, heal and wait actions for a matching imported enemy pack.",
      "Set up an enemy",
      "Enemies",
    ],
  ]) {
    const box = card(mid);
    $("strong", box, title);
    hint(box, detail);
    btn(box, label, () => {
      tab = target;
      render();
    });
  }
  h(right, "Next steps");
  if (window.studioDesktop?.installGameContent)
    btn(
      right,
      "Install into bundled game",
      installGameContent,
      "primary",
    ).disabled = !!problems.length || !(fields + npcs + enemies + doors || exported?.script);
  if (window.studioDesktop?.launchGame)
    btn(right, "Start bundled game", async () => {
      const result = await window.studioDesktop.launchGame();
      if (result.error) throw Error(result.error);
      tip("Game started. Use your own disc or configured game copy.");
    });
  btn(
    right,
    "Save game content ZIP",
    exportGameContent,
    window.studioDesktop?.installGameContent ? "" : "primary",
  ).disabled = !!problems.length || !(fields + npcs + enemies + doors || exported?.script);
  hint(
    right,
    "1. Prepare a disc event, recording, field or native character.\n2. Choose Install into bundled game, or save the ZIP and extract it into Game/Studio-Content.\n3. Start the bundled game. The first time, open F1 → Manage mods, turn All mods on and restart. Review the enabled mods, including RE rooms, PE Enhancements and Enemy import as needed.",
  );
  hint(
    right,
    "Independent rooms export the drawn floor, Start, disc NPC dialogue, routes, story flags and native exits. Imported NPCs use one looping clip. Linked disc maps also support room entry, native interactions and inventory rewards.",
  );
}
function enemyLibrary(left, mid, right) {
  h(left, "Enemy library");
  btn(
    left,
    "＋ New enemy",
    () =>
      edit(() => {
        const enemy = {
          id: id(),
          name: "New enemy",
          model: "",
          npcClip: 0,
          hp: 30,
          reward: "",
          script: [{ op: "Attack", name: "Attack", value: 5, below: 100 }],
        };
        p.enemies.push(enemy);
        selected.Enemies = enemy.id;
      }),
    "primary",
  );
  const enemy =
    p.enemies.find((x) => x.id === selected.Enemies) || p.enemies[0];
  for (const e of p.enemies)
    btn(
      left,
      e.name,
      () => {
        selected.Enemies = e.id;
        render();
      },
      e === enemy ? "active" : "",
    );
  if (!enemy) {
    $("h2", mid, "Enemy library");
    hint(
      mid,
      "Create an enemy and assign a model. Place the same enemy in any room.",
    );
    return;
  }
  $("h2", mid, enemy.name);
  const model = p.models.find((m) => m.id === enemy.model);
  if (model) {
    const viewer = card(mid);
    viewer.setAttribute("aria-label", "Enemy model viewer");
    modelView(viewer, null, { ...model, clip: enemy.npcClip }, true);
  } else
    hint(
      mid,
      "Import a self-contained model in Models, then select it here to view and animate it.",
    );
  h(right, "Enemy settings");
  field(right, "Enemy name", enemy, "name");
  const modelChoice = field(
    right,
    "Enemy model",
    enemy,
    "model",
    none(p.models),
  );
  modelChoice.onchange = () => {
    mark();
    enemy.model = modelChoice.value;
    enemy.npcClip = 0;
    render();
  };
  if (model) npcClipOptions(right, model, enemy, "Enemy animation");
  const bounded = (parent, label, record, key, min, max) => {
    const input = field(parent, label, record, key);
    input.min = String(min);
    input.max = String(max);
    input.onchange = () => {
      const value = Number(input.value);
      if (!Number.isFinite(value) || value < min || value > max) {
        input.value = record[key];
        return tip(label + " must be between " + min + " and " + max + ".");
      }
      mark();
      record[key] = value;
      render();
    };
    return input;
  };
  bounded(right, "Maximum HP", enemy, "hp", 1, 1000000);
  field(right, "Drop item", enemy, "reward");
  h(right, "Native imported enemy");
  enemy.nativePack ??= "";
  field(right, "Native pack name", enemy, "nativePack");
  btn(right,"Attach native pack ZIP",()=>pick(".zip",async file=>{
    const url=await data(file),pack=readPack(url);
    edit(()=>{enemy.packZip=url;enemy.nativePack=pack.name;});
  }));
  if(enemy.packZip)btn(right,"Detach pack files",()=>edit(()=>delete enemy.packZip));
  h(right,"Combat behavior");
  enemy.overrideBehavior ??= false;
  field(right,"Override pack behavior",enemy,"overrideBehavior");
  if (enemy.overrideBehavior) {
    for(const [key,label,min,max,initial] of behaviorFields){
      enemy[key] ??= initial;
      bounded(right,label,enemy,key,min,max);
    }
    hint(right,"Use −1 for the original defense, experience or range. Range 0 uses four times the radius.");
    enemy.stagger ??= true;
    field(right,"Stagger when hit",enemy,"stagger");
  }
  btn(right, "Export native battle rules", exportNativeBattles);
  hint(
    right,
    "Attach a pack or enter an installed pack name. The viewer shows the Studio model. Test native attacks in game. Native rules support up to 16 Attack, Heal or Wait actions. Wait spends one charged turn. The pack supplies the model and animations.",
  );
  hint(
    right,
    "Choose this enemy from a room marker to use the same definition in that encounter.",
  );
  h(right,"Manage enemy");
  btn(right, "Duplicate enemy", () =>
    edit(() => {
      const copy = structuredClone(enemy);
      copy.id = id();
      copy.name += " copy";
      if (copy.nativeVirtual) copy.nativeVirtual=freeNativeNumber();
      p.enemies.push(copy);
      selected.Enemies = copy.id;
    }),
  );
  btn(
    right,
    "Delete enemy",
    () => {
      if (
        p.rooms.some((a) =>
          a.objects.some((o) => o.kind === "Enemy" && o.enemyId === enemy.id),
        )
      )
        return tip(
          "Remove this enemy from its room encounters before deleting it.",
        );
      edit(() => {
        p.enemies.splice(p.enemies.indexOf(enemy), 1);
        selected.Enemies = "";
      });
    },
    "danger",
  );
  h(mid, "Battle script");
  hint(
    mid,
    "After each player turn, the next eligible action runs. Actions repeat from the top. HP threshold limits when an action can run.",
  );
  const script = enemy.script;
  for (let i = 0; i < script.length; i++) {
    const action = script[i],
      box = card(mid),
      line = row(box);
    $("strong", line, i + 1 + " · " + action.op, "grow");
    btn(line, "↑", () =>
      edit(() => script.splice(i - 1, 0, ...script.splice(i, 1))),
    ).disabled = i === 0;
    btn(line, "↓", () =>
      edit(() => script.splice(i + 1, 0, ...script.splice(i, 1))),
    ).disabled = i === script.length - 1;
    btn(line, "Remove", () => edit(() => script.splice(i, 1)));
    field(box, "Action", action, "op", ["Attack", "Heal", "Wait", "Message"]);
    field(
      box,
      action.op === "Message" ? "Message" : "Action name",
      action,
      "name",
    );
    if (action.op === "Attack" && enemy.nativePack) {
      action.nativeIndex ??= 0;
      bounded(box, "Native attack slot (0–3)", action, "nativeIndex", 0, 3);
      if(enemy.packZip)btn(box,action.timeline?"Edit skeletal timeline":"Create skeletal timeline",()=>{
        openTimeline(readPack(enemy.packZip).files,action,t=>edit(()=>{action.timeline=t;action.animateStrike=false;}),
          p.enemies.filter(e=>e.packZip).flatMap(e=>e.script.filter(a=>a.op==="Attack").map(a=>({
            name:e.name+" / "+a.name+" (original clip)",files:()=>readPack(e.packZip).files,slot:a.nativeIndex
          }))),enemy.script.map(a=>a.timeline?.layer));
      });
      if(action.timeline) {
        hint(box,action.timeline.keys.length+" keys · "+action.timeline.frames+" frames · hit "+action.timeline.hit+" · applies to this slot");
        btn(box,"Remove timeline",()=>edit(()=>delete action.timeline));
      }
      action.animateStrike ??= false;
      if(!action.timeline)field(box,"Animate this strike",action,"animateStrike");
      if(action.animateStrike){
        for(const [key,label,min,max,initial] of motionFields){
          action[key] ??= initial;
          bounded(box,label,action,key,min,max);
        }
        hint(box,"Adds a rotation to the pack clip. Bone 0 turns the whole body. Wind-up peaks halfway to impact. Recovery ends at the final frame.");
      }
    }
    if (action.op === "Attack" || action.op === "Heal") {
      bounded(
        box,
        action.op === "Attack" ? "Attack power" : "Healing",
        action,
        "value",
        0,
        1000000,
      );
    }
    bounded(box, "At or below HP %", action, "below", 1, 100);
  }
  btn(mid, "＋ Add battle action", () =>
    edit(() =>
      script.push({ op: "Attack", name: "Attack", value: 5, below: 100 }),
    ),
  );
  hint(
    mid,
    "Battle scripts and enemy placements run in Studio playtests. Native PC-port enemy import requires its separate enemy pack format.",
  );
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
  if(key==="sounds"){
    let playing;
    const stopCheck=()=>{playing?.stop();playing=null};
    cleanup.push(stopCheck);
    const controls=row(left);
    for(const [channel,label] of ["Left","Right"].entries()){
      btn(controls,label,async()=>{
        ctx??=new AudioContext();
        await ctx.resume();
        stopCheck();
        const buffer=ctx.createBuffer(2,Math.round(ctx.sampleRate*.55),ctx.sampleRate);
        const data=buffer.getChannelData(channel);
        let y=0;
        for(let i=0;i<data.length;i++){
          y=.8*y+.2*(Math.random()*2-1);
          data[i]=.12*y*Math.sin(Math.PI*i/data.length);
        }
        playing=ctx.createBufferSource();
        playing.buffer=buffer;
        playing.connect(ctx.destination);
        playing.start();
      });
    }
    hint(left,"Speaker check • Start at low volume. Each button plays a short hiss on one side.");
  }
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
          "Import a self-contained GLB, OBJ or FBX model to preview it and adjust its orientation. For a mesh swap, start with an animated GLB and choose a replacement with the same rig. The PC port uses its own animations.",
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
  if (key === "models") {
    if (item.ext === "glb") {
      h(left, "Model replacement");
      btn(
        left,
        "Replace mesh, keep clips",
        () =>
          pick(".glb", async (file) => {
            const result = swap(awaitBytes(item.src), await file.arrayBuffer());
            const src = await data(
              new Blob([result.buffer], { type: "model/gltf-binary" }),
            );
            if (!p.models.includes(item))
              throw Error("Select the original model again.");
            const next = {
              ...item,
              src,
              id: id(),
              name: file.name.replace(/\.glb$/i, "") + " · animated",
              speed: 100,
              clip: 0,
              transfer: {
                tracks: result.tracks,
                joints: result.joints,
                clips: result.clips,
              },
            };
            edit(() => {
              p.models.push(next);
              selected.Models = next.id;
              for (const room of p.rooms)
                for (const actor of room.objects)
                  if (actor.model === item.id) actor.model = next.id;
            });
            tip(
              "Copied " +
                result.clips +
                " clips and verified " +
                result.tracks +
                " tracks. Undo to restore assignments.",
            );
          }),
        "primary",
      );
      btn(left, "Save selected GLB", () =>
        save(safe(item.name) + ".glb", awaitBytes(item.src)),
      );
      hint(
        left,
        "Select an animated source GLB, then choose a replacement with the same named skeleton. Studio keeps the original, copies its stored clips at original speed and updates matching portrait assignments.",
      );
      if (item.transfer)
        hint(
          card(mid),
          item.transfer.clips +
            " clips · " +
            item.transfer.tracks +
            " tracks verified · " +
            item.transfer.joints +
            " joints",
        );
      hint(
        mid,
        "The PC port applies its own movements to imported costumes. Embedded GLB clips play in Studio and compatible GLB viewers.",
      );
    }
    modelView(mid, right, item);
  }
  if (key === "sounds") audioView(mid, right, item);
  btn(
    right,
    "Remove " + item.name,
    () => edit(() => list.splice(list.indexOf(item), 1)),
    "danger",
  );
}

let ctx, lastClip, decoded;
function decodeClip(a){
  ctx??=new AudioContext();
  if(lastClip!==a.src||!decoded){
    decoded=ctx.decodeAudioData(awaitBytes(a.src));
    lastClip=a.src;
  }
  return decoded;
}
function roomAudio(room){
  const stops=[...new Set([room.music,room.ambience])].filter(Boolean)
    .map(id=>sound(p.sounds.find(x=>x.id===id)));
  return ()=>stops.forEach(stop=>stop());
}
function sound(a){
  if(!a)return ()=>{};
  ctx??=new AudioContext();
  ctx.resume();
  let stopped=false,source;
  mixBuffer(a).then(buffer=>{
    if(stopped)return;
    source=ctx.createBufferSource();
    source.buffer=buffer;
    source.loop=!!a.loop;
    source.connect(ctx.destination);
    source.start();
  }).catch(e=>{if(!stopped)tip(e.message)});
  return ()=>{stopped=true;source?.stop();source?.disconnect()};
}
async function waveform(mid,a){
  const label=hint(mid,"Reading waveform…");
  let buffer;
  try{buffer=await decodeClip(a)}catch{label.textContent="Cannot read this recording. Try PCM WAV.";return}
  if(!mid.isConnected)return;
  const cv=$("canvas",mid),g=cv.getContext("2d"),w=cv.width=1200;
  cv.height=240;
  cv.style.cursor="crosshair";
  cv.setAttribute("aria-label","Drag to select audio or use Start and End in settings");
  g.fillStyle="#161616";g.fillRect(0,0,w,240);
  const channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
  g.fillStyle="#77ccb7";
  for(let i=0;i<w;i++){
    let peak=0;
    for(const data of channels)
      for(let j=Math.floor(i*buffer.length/w);j<(i+1)*buffer.length/w;j++)peak=Math.max(peak,Math.abs(data[j]));
    g.fillRect(i,120-peak*114,1,Math.max(1,peak*228));
  }
  const base=g.getImageData(0,0,w,240),duration=buffer.duration;
  function show(start,end){
    g.putImageData(base,0,0);
    const x=start*w/duration,y=end*w/duration;
    g.fillStyle="#090909bc";g.fillRect(0,0,x,240);g.fillRect(y,0,w-y,240);
    g.strokeStyle="#ffb273";g.lineWidth=4;g.strokeRect(x,0,y-x,240);
    label.textContent=start.toFixed(3)+" – "+end.toFixed(3)+" s   /   "+duration.toFixed(3)+" s   ·   "+buffer.numberOfChannels+" ch   ·   "+buffer.sampleRate+" Hz decoded";
  }
  const reset=()=>show(a.from||0,a.to||duration);
  reset();
  const time=e=>Math.min(1,Math.max(0,(e.clientX-cv.getBoundingClientRect().left)/cv.clientWidth))*duration;
  let start;
  cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);start=time(e)};
  cv.onpointermove=e=>{if(start!=null)show(Math.min(start,time(e)),Math.max(start,time(e)))};
  cv.onpointercancel=()=>{start=null;reset()};
  cv.onpointerup=e=>{
    if(start==null)return;
    const from=Math.min(start,time(e)),to=Math.max(start,time(e));start=null;
    if(to-from<0.005)return reset();
    edit(()=>Object.assign(a,{from,to}));
  };
  hint(mid,"Drag across the waveform to trim. The original recording stays intact.");
  btn(mid,"Use full recording",()=>edit(()=>Object.assign(a,{from:0,to:0})));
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
            app.querySelector('[data-command="↶"]').disabled=false;
            app.querySelector('[data-command="↷"]').disabled=true;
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
    waveform(mid,a);
  }
  a.fadeIn??=0;a.fadeOut??=0;
  for(const [name,key] of [["Fade in (seconds)","fadeIn"],["Fade out (seconds)","fadeOut"]]){
    const input=field(right,name,a,key);input.min=0;input.step=0.05;
  }
  h(right,"Studio room mix");
  hint(right,r.name);
  for(const [key,name] of [["music","music"],["ambience","ambience"]]){
    const used=r[key]===a.id;
    btn(right,(used?"Remove from ":"Use as ")+name,()=>edit(()=>{r[key]=used?"":a.id}));
  }
  btn(bar,"Room mix",()=>{stop();stop=roomAudio(r)});
  hint(right,"Preview and Save WAV use the same edits. Add a Play audio step in Story → Events for timed effects. Game content exports audio for independent and linked disc rooms.");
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
              transfer: undefined,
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
    if (animations[a.clip]) {
      const action = mixer.clipAction(animations[a.clip]);
      action.play();
      if (!portrait) {
        const line = row(mid);
        const pause = btn(line, "Pause", () => {
          action.paused = !action.paused;
          pause.textContent = action.paused ? "Play" : "Pause";
        });
        const seek = $("input", line, null, "grow");
        seek.type = "range";
        seek.min = 0;
        seek.max = action.getClip().duration;
        seek.step = "0.001";
        seek.setAttribute("aria-label", "Animation time");
        const time = $("small", line);
        seek.oninput = () => {
          action.paused = true;
          pause.textContent = "Play";
          action.time = seek.valueAsNumber;
          mixer.update(0);
        };
        let tick = setInterval(() => {
          if (document.activeElement !== seek || !action.paused)
            seek.value = action.time;
          time.textContent =
            action.time.toFixed(2) +
            " / " +
            action.getClip().duration.toFixed(2) +
            " s";
        }, 80);
        cleanup.push(() => clearInterval(tick));
      }
    }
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
  let first = p.rooms.find((a) => a.id === roomId);
  if (!first || blocked(first, first.x, first.y))
    return tip("Move Start inside the walkable area first.");
  game = {
    hp: p.health,
    energy: p.energy,
    bag: new Set(
      p.items.filter((i) => i.type === "Medicine").map((i) => i.name),
    ),
    done: new Set(),
    decisions:{}, unlocked:[],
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
    { paint, cv, cut } = draw(mid, a),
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
  cleanup.push(roomAudio(a));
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
    cut(0);
    if (portrait) {
      portrait.remove();
      portrait = null;
    }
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
      .map((o) => {
        const spot = state.npcPositions?.[o.id] || o;
        return [o, Math.hypot(spot.x - state.x, spot.y - state.y)];
      })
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
    state.decisions??={};state.unlocked??=[];
    if(o.kind==="Door"&&o.locked&&!state.unlocked.includes(o.id)){
      await prompt("Locked",["Back"]);return idle();
    }
    const enemyDef =
      o.kind === "Enemy" ? p.enemies.find((e) => e.id === o.enemyId) : null;
    if (o.kind === "Enemy" && o.enemyId && !enemyDef) {
      await prompt("This encounter refers to a missing enemy definition.", [
        "Back",
      ]);
      return idle();
    }
    const characterModel = enemyDef ? enemyDef.model : o.model;
    let model = p.models.find((m) => m.id === characterModel);
    if (model) {
      let preview = card(mid);
      preview.style.maxWidth = "300px";
      box.before(preview);
      modelView(
        preview,
        null,
        { ...model, clip: enemyDef?.npcClip ?? o.npcClip ?? model.clip },
        true,
      );
      portrait = preview;
    }
    for (let s of o.events) {
      if(s.when&&!Object.values(state.decisions).includes(s.when))continue;
      let v = s.value;
      switch (s.op) {
        case "Decision":{
          if(!s.yes||!s.no||s.yes===s.no){await prompt("Use two distinct answers.",["Back"]);return idle()}
          const answer=await prompt(v,[s.yes,s.no]);
          state.decisions[s.key]=s.key+"/"+(answer===s.yes?"yes":"no");
          break;
        }
        case "Unlock":
          if(!state.unlocked.includes(v))state.unlocked.push(v);
          break;
        case "Battle":{
          const enemy=a.objects.find(x=>x.kind==="Enemy"&&x.id===v);
          if(!enemy){await prompt("Choose an enemy first.",["Back"]);return idle()}
          if(!state.done.has(v)&&!await fight(enemy))return idle();
          paint();break;
        }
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
        case "Inventory":{
          const item=STUDIO_INVENTORY.find(i=>i.id===String(v));
          if(!item){await prompt("Choose a game inventory item.",["Back"]);return idle()}
          state.bag.add(item.name);
          break;
        }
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
        case "Cut":
          cv.style.transform="none";
          cut(Number(v));
          break;
        case "Focus": {
          if(!a.independent)cut(0);
          let target = state.npcPositions[v] || a.objects.find((x) => x.id === v);
          cv.style.transformOrigin = target
            ? target.x / 9.6 + "% " + target.y / 5.4 + "%"
            : "center";
          cv.style.transform = target ? "scale(1.65)" : "none";
          await new Promise((resolve) => (wait = setTimeout(resolve, 360)));
          break;
        }
        case "MoveNPC":
        case "Walk": {
          const moving=s.op==="MoveNPC";
          let target=moving?s:a.objects.find(x=>x.id===v);
          const actor=moving?state.npcPositions[v]:state;
          if(!target||!actor||![target.x,target.y].every(Number.isFinite)||target.x<0||target.x>960||target.y<0||target.y>540){await prompt("Missing movement target.",["Back"]);return idle()}
          const path=walkPath(a.walkTriangles,actor,target,inWalkTriangle,(x,y)=>blocked(a,x,y));
          if(!path.length){await prompt("No connected walkable route.",["Back"]);return idle()}
          for(const waypoint of path){
          let x = actor.x,
            y = actor.y,
            steps = Math.ceil(Math.hypot(waypoint.x - x, waypoint.y - y) / 4);
          for (let i = 1; i <= steps; i++) {
            let nx = x + ((waypoint.x - x) * i) / steps,
              ny = y + ((waypoint.y - y) * i) / steps;
            if (blocked(a, nx, ny)){await prompt("Walk blocked. Check the route.",["Back"]);return idle()}
            actor.x = nx;
            actor.y = ny;
            paint();
            await new Promise((resolve) => (wait = setTimeout(resolve, 16)));
          }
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
    if (o.kind === "NPC" && o.dialogue) await prompt(o.dialogue, ["Continue"]);
    if (o.kind === "Door") return go(o.target);
    if (o.kind === "Item") {
      state.bag.add(o.name);
      state.done.add(o.id);
      await prompt("Collected " + o.name, ["Continue"]);
    }
    if (o.kind === "Enemy") await fight(o);
    idle();
  }
  async function fight(o){
      const enemyDef=p.enemies.find(e=>e.id===o.enemyId);
      if(o.enemyId&&!enemyDef){await prompt("Missing enemy definition.",["Back"]);return false}
      let power = (t) =>
          Math.max(
            0,
            ...p.items.filter((i) => i.type === t).map((i) => i.power),
          ),
        hp = enemyDef?.hp ?? o.hp,
        maxHp = hp,
        turn = 0;
      const script = enemyDef?.script || [];
      while (hp > 0) {
        let med = p.items.find(
            (i) => i.type === "Medicine" && state.bag.has(i.name),
          ),
          choice = await prompt((enemyDef?.name || o.name) + " · HP " + hp, [
            "Attack",
            ...(state.energy && power("Ability") ? ["Ability"] : []),
            ...(med ? ["Heal"] : []),
            "Retreat",
          ]);
        if (choice === "Retreat") return false;
        if (choice === "Heal") {
          state.bag.delete(med.name);
          state.hp = Math.min(state.hp + med.power, p.health);
        } else if (choice === "Ability") {
          hp -= power("Ability");
          state.energy--;
        } else hp -= Math.max(1, power("Weapon"));
        if (hp > 0) {
          let action = null;
          for (let tries = 0; tries < script.length; tries++) {
            const next = script[turn++ % script.length];
            if ((hp / maxHp) * 100 <= next.below) {
              action = next;
              break;
            }
          }
          if (!enemyDef) state.hp -= Math.max(1, o.damage - power("Armor"));
          else if (action?.op === "Attack") {
            state.hp -= Math.max(0, action.value - power("Armor"));
            await prompt(
              (action.name || "Attack") +
                " · " +
                Math.max(0, action.value - power("Armor")) +
                " damage",
              ["Continue"],
            );
          } else if (action?.op === "Heal") {
            hp = Math.min(maxHp, hp + action.value);
            await prompt(
              (action.name || "Heals") + " · " + action.value + " HP",
              ["Continue"],
            );
          } else if (action?.op === "Message")
            await prompt(action.name || "…", ["Continue"]);
          else if (action?.op === "Wait")
            await prompt(action.name || "The enemy waits.", ["Continue"]);
        }
        status();
        if (state.hp <= 0) return prompt("Defeated", []);
      }
      state.done.add(o.id);
      const reward = enemyDef?.reward ?? o.reward;
      if (reward) state.bag.add(reward);
      await prompt("Won" + (reward ? " · Received " + reward : ""), [
        "Continue",
      ]);
    return true;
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
  if (
    !state.npcPositions ||
    typeof state.npcPositions !== "object" ||
    Array.isArray(state.npcPositions)
  )
    state.npcPositions = {};
  for (const npc of a.objects.filter((o) => o.kind === "NPC")) {
    const current = state.npcPositions[npc.id];
    if (
      !current ||
      ![current.x, current.y].every(Number.isFinite) ||
      !Number.isInteger(current.index) ||
      current.index < 0 ||
      current.index > (npc.route?.length || 0) ||
      blocked(a, current.x, current.y)
    )
      state.npcPositions[npc.id] = { x: npc.x, y: npc.y, index: 0 };
  }
  const patrols=new Map();
  let lastNpcTick = performance.now();
  let t = setInterval(() => {
    const now = performance.now(),
      dt = (now - lastNpcTick) / 1000;
    lastNpcTick = now;
    if (busy) return;
    let npcMoved = false;
    for (const npc of a.objects.filter(
      (o) => o.kind === "NPC" && o.route?.length,
    )) {
      const old = state.npcPositions[npc.id];
      const next = advanceNpc(npc, old, dt, (x, y) => blocked(a, x, y), (from,to)=>{
        const cache=patrols.get(npc.id);
        if(cache&&cache.to===to&&cache.x===from.x&&cache.y===from.y&&Math.hypot(cache.target.x-from.x,cache.target.y-from.y)>.01)return cache.target;
        const path=walkPath(a.walkTriangles,from,to,inWalkTriangle,(x,y)=>blocked(a,x,y));
        const target=path.find(q=>Math.hypot(q.x-from.x,q.y-from.y)>.01)||from;
        patrols.set(npc.id,{to,target});
        return target;
      });
      const cache=patrols.get(npc.id);
      if(cache){cache.x=next.x;cache.y=next.y;}
      state.npcPositions[npc.id] = next;
      npcMoved ||= next.x !== old.x || next.y !== old.y;
    }
    let has = (k, l) => keys.has(k) || keys.has(l),
      x = 4 * (has("d", "arrowright") - has("a", "arrowleft")),
      y = 4 * (has("s", "arrowdown") - has("w", "arrowup"));
    if (!x && !y) {
      if (npcMoved) {
        paint();
        near();
      }
      return;
    }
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
window.addEventListener("keydown", (e) => {
  if (
    e.defaultPrevented ||
    e.target.closest(".drop") ||
    game ||
    packed ||
    document.querySelector("dialog[open]") ||
    e.target.matches("input,textarea,select")
  )
    return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    if (e.shiftKey) history(redo, undo);
    else history(undo, redo);
    return;
  }
  if (tab !== "Field" || !obj) return;
  const dir = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
  }[e.key];
  if (dir) {
    e.preventDefault();
    let step = e.shiftKey ? 10 : snap ? 30 : 1;
    edit(() => {
      obj.x = Math.max(10, Math.min(950, obj.x + dir[0] * step));
      obj.y = Math.max(10, Math.min(530, obj.y + dir[1] * step));
    });
  }
});
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
render();

async function mixBuffer(a) {
  let rate = 44100,
    buf,
    secs;
  if (a.notes) secs = 240 / Math.max(30, Math.min(300, a.bpm));
  else {
    buf = await decodeClip(a);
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
  const result=await offline.startRendering();
  const attack=Math.min(result.length,Math.round(rate*(a.fadeIn||0)));
  const release=Math.min(result.length,Math.round(rate*(a.fadeOut||0)));
  for(let c=0;c<2;c++){
    const samples=result.getChannelData(c);
    for(let i=0;i<attack;i++)samples[i]*=i/attack;
    for(let i=0;i<release;i++)samples[samples.length-1-i]*=i/release;
  }
  return result;
}
async function renderAudio(a){
  const result=await mixBuffer(a),rate=result.sampleRate,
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
