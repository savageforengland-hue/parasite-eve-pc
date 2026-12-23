// Native message page and v1 PELG formats. See localization/petext/gametext.py.
import index from "./dialogue-index.json";
const codes = new Map(Object.entries(index.chars).map(([n, c]) => [c, +n]));
const hex = (n) => n.toString(16).padStart(2, "0").toUpperCase();
const number = (n) => String(n).padStart(3, "0");
const utf = (s) => new TextEncoder().encode(s);
function crc(bytes) {
  let value = -1;
  for (const byte of bytes) {
    value ^= byte;
    for (let i = 0; i < 8; i++)
      value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return (~value >>> 0).toString(16).padStart(8, "0");
}
export function readBank(data, map, banks) {
  const u = (at) => data.getUint32(at, true);
  let start;
  if (map === 0) start = u(4);
  else {
    let table = u(u(4) + 32);
    for (let i = 0; i < table >>> 22; i++) {
      let word = u((table & 0x3fffff) + 8 * i + 4);
      if (word >>> 24 === 1) start = word & 0xffffff;
    }
  }
  if (start == null || start >= data.byteLength) return;
  let bytes = new Uint8Array(
    data.buffer,
    data.byteOffset + start,
    data.byteLength - start,
  );
  let pages = new Map(),
    i = 0;
  while (bytes[i] === 254 && i + 1 < bytes.length) {
    const pid = bytes[i + 1];
    i += 2;
    let text = "",
      tokens = [];
    while (i < bytes.length && bytes[i] !== 255 && bytes[i] !== 249) {
      let at = i,
        c = bytes[i++];
      if (index.chars[c] != null) {
        text += index.chars[c];
        continue;
      }
      if (c === 247) {
        text += "\n";
        continue;
      }
      let label = c === 248 ? "wait" : c === 250 ? "name" : "glyph " + hex(c);
      if (c === 251) {
        let sub = bytes[i++];
        label =
          [
            "symbol 0",
            "symbol 1",
            "symbol 2",
            "symbol 3",
            "red",
            "/red",
            "pause",
            "delay",
            "number",
            "choice",
          ][sub] ?? "fb " + sub;
        if (sub === 7 || sub === 9) label += " " + bytes[i++];
      } else if (c === 252 || c === 253) label += " " + hex(bytes[i++]);
      let tag = "{" + label + "}";
      tokens.push({ tag, bytes: bytes.slice(at, i) });
      text += tag;
    }
    if (i >= bytes.length) return;
    pages.set(pid, { pid, text, tokens, end: bytes[i++] });
  }
  if (!pages.size) return;
  let hash = crc(bytes.subarray(0, i)),
    bank = banks.get(hash);
  if (!bank) {
    let name = map ? "M" + number(map) : "MAP";
    for (const page of pages.values()) page.key = hash + "/" + number(page.pid);
    bank = { hash, name, pages, rooms: [] };
    banks.set(hash, bank);
  }
  bank.rooms.push(map);
  const meta = index.rooms[map];
  const [, direct, possible, unresolved, clean] =
    meta?.[0] === hash ? meta : [null, [], [], 0, !map];
  return { bank, direct, possible, unresolved, clean };
}
export function encode(page, text) {
  let output = [],
    token = 0,
    width = 0,
    maxWidth = 0,
    lines = 1,
    maxLines = 1;
  if (!text.trim() && page.text.trim())
    throw Error("Enter dialogue or restore the original.");
  for (let i = 0; i < text.length;) {
    let c = text[i++];
    if (c === "{") {
      let part = page.tokens[token++];
      if (!part || !text.startsWith(part.tag, i - 1))
        throw Error(
          "Keep original controls in order. Expected " +
            (part?.tag || "no more tags") +
            ".",
        );
      i += part.tag.length - 1;
      let [op, sub] = part.bytes;
      if (op === 254 || op === 241 || (op >= 242 && op <= 246))
        throw Error("This control cannot be exported by the port.");
      output.push(...part.bytes);
      if (op === 248) {
        width = 0;
        lines = 1;
      } else if (op === 250)
        width += index.widths[16] + index.widths[72] + index.widths[48];
      else if (op === 251 && sub === 8) width += 60;
      else if (op !== 251 || sub <= 3) width += 12;
    } else if (c === "\n") {
      output.push(247);
      lines++;
      width = 0;
    } else {
      let code = codes.get(c);
      if (code === undefined)
        throw Error(
          "Unsupported English glyph “" + c + "”. Use plain game punctuation.",
        );
      output.push(code);
      width += index.widths[code];
    }
    maxWidth = Math.max(width, maxWidth);
    maxLines = Math.max(lines, maxLines);
  }
  if (token !== page.tokens.length)
    throw Error(
      "Restore " + page.tokens[token].tag + " in its original order.",
    );
  if (page.end === 249) output.push(249);
  return { bytes: Uint8Array.from(output), maxWidth, maxLines };
}
function hashKey(key) {
  let h = 2166136261;
  for (let c of utf(key)) h = Math.imul(h ^ c, 16777619);
  return h >>> 0;
}
export function compile(edits, discs) {
  const entries = new Map(),
    banks = new Map();
  for (let disc of discs.values())
    for (let [crc, bank] of disc.banks) banks.set(crc, bank);
  for (let [key, text] of Object.entries(edits || {})) {
    let [crc, id, roomId] = key.split("/"),
      bank = banks.get(crc),
      page = bank?.pages.get(+id);
    if (
      !page ||
      (roomId === undefined
        ? page.key !== key
        : !/^\d{3}$/.test(roomId) ||
          !+roomId ||
          !bank.rooms.includes(+roomId) ||
          page.key + "/" + roomId !== key)
    )
      throw Error("Mount the original disc for dialogue " + key);
    try {
      let { bytes } = encode(page, text);
      if (roomId) {
        entries.set("room/" + crc + "/" + roomId + "/" + id, bytes);
        continue;
      }
      entries.set("bank/" + crc, utf(bank.name));
      entries.set("dlg/" + bank.name + "/" + id, bytes);
    } catch (e) {
      throw Error(bank.name + " / " + id + " • " + e.message);
    }
  }
  if (!entries.size) throw Error("Edit a dialogue page first.");
  let rows = Array.from(entries, ([k, data]) => [hashKey(k), data]).sort(
    (a, b) => a[0] - b[0],
  );
  let base = 64 + rows.length * 8,
    size = base + rows.reduce((sum, [, d]) => sum + d.length + 1, 0);
  let bytes = new Uint8Array(size),
    view = new DataView(bytes.buffer);
  const word = (at, n) => view.setUint32(at, n, true);
  bytes.set(utf("PELG"));
  word(4, 1);
  word(8, rows.length);
  word(12, base);
  bytes.set(utf("en"), 16);
  bytes.set(utf("Studio Dialogue"), 32);
  let pos = base;
  rows.forEach(([hash, data], i) => {
    if (i && hash === rows[i - 1][0]) throw Error("Duplicate language key.");
    word(64 + 8 * i, hash);
    word(68 + 8 * i, pos - base);
    bytes.set(data, pos);
    pos += data.length;
    bytes[pos++] = 255;
  });
  return bytes;
}

// The debug channel reports the latest eight boxes. Keep IDs in memory for
// this mounted disc only. Never copy text from the running game into a draft.
const observations = new WeakMap();
export function readRecent(disc, reply) {
  if (!reply?.startsWith("ok ui-state "))
    throw Error("Update the PC port to read recent dialogue.");
  const rows = JSON.parse(reply.slice(12)).recent_pages;
  if (!Array.isArray(rows)) throw Error("Missing dialogue history.");
  const seen = observations.get(disc) ?? new Map();
  let last;
  for (const { map, page } of rows.slice(-8)) {
    if (
      !Number.isInteger(map) ||
      map < 1 ||
      !Number.isInteger(page) ||
      !disc.dialogue.get(map)?.bank.pages.has(page)
    )
      continue;
    const ids = seen.get(map) ?? new Set();
    ids.delete(page);
    ids.add(page);
    seen.set(map, ids);
    last = map;
  }
  if (!last)
    throw Error("Open a dialogue box in the game on the mounted disc first.");
  observations.set(disc, seen);
  return last;
}

export function dialogueEditor({
  disc,
  map,
  project,
  mark,
  queueDraft,
  save,
  compilePack,
  select,
  left,
  mid,
  right,
  $,
  hint,
  h,
  btn,
  row,
  card,
}) {
  const changes = (project.dialogue ??= {});
  const meta = disc.dialogue.get(map),
    room = disc.rooms.find((x) => x.map === map);
  const label = (id) =>
    id === 0
      ? "City map"
      : disc.rooms.find((x) => x.map === id)?.label || "M" + number(id);
  h(left, "Room dialogue");
  const observed = observations.get(disc);
  const played = observed?.get(map) ?? new Set();
  if (window.sceneControls) {
    const read = btn(left, "Read recent dialogue", async () => {
      read.disabled = true;
      try {
        const { lines, error } = await window.sceneControls.request(
          "dialogue",
          [],
        );
        if (!read.isConnected) return;
        if (error) throw Error(error);
        select(readRecent(disc, lines[0]));
      } catch (e) {
        result.textContent = e.message;
      } finally {
        read.disabled = false;
      }
    });
    const result = hint(
      left,
      "Start Live mode on this disc, then read the last 8 boxes. Seen pages stay marked until you close the disc.",
    );
  }
  const filter = $("input", left);
  filter.placeholder = "Find map number";
  filter.style.width = "100%";
  const list = $("div", left, null, "maplist");
  function populate() {
    list.replaceChildren();
    for (let id of [0, ...disc.rooms.map((a) => a.map)]) {
      if (
        !label(id).toLowerCase().includes(filter.value.toLowerCase()) &&
        !String(id).includes(filter.value)
      )
        continue;
      const info = disc.dialogue.get(id);
      let count = info
        ? new Set([
            ...info.direct,
            ...info.possible,
            ...(observed?.get(id) ?? []),
          ]).size
        : 0;
      btn(
        list,
        label(id) +
          (id ? "  ·  " + count : "") +
          (info &&
          Object.keys(changes).some(
            (k) =>
              k.startsWith(info.bank.hash + "/") &&
              k.split("/")[2] === number(id),
          )
            ? "  ✎"
            : ""),
        () => select(id),
        id === map ? "active" : "",
      );
    }
    list.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  }
  filter.oninput = populate;
  populate();
  const head = row(mid);
  $("h2", head, (room?.label ?? "City map") + "  /  Dialogue", "grow");
  const count = $("i", head);
  const toolbar = row(mid);
  let search = $("input", toolbar, null, "grow");
  search.placeholder = "Search original or edited text";
  let mode = $("select", toolbar);
  for (let [name, id] of [
    ["Room references", "room"],
    ["Full shared bank", "bank"],
    ["All dialogue", "all"],
    ["Edited pages", "edited"],
    ["Seen in game", "seen"],
  ])
    mode.add(new Option(name, id));
  const bank = meta?.bank,
    known = new Set([
      ...[...played].reverse(),
      ...(meta?.direct || []),
      ...(meta?.possible || []),
    ]);
  mode.value =
    map && known.size && meta.clean && !meta.unresolved
      ? "room"
      : bank
        ? "bank"
        : "all";
  if (played.size) mode.value = "seen";
  h(right, "Edit scope");
  const scope = $("select", right);
  scope.setAttribute("aria-label", "Edit scope");
  scope.add(new Option("Shared pages", "shared"));
  if (map && bank) {
    scope.add(new Option("Only M" + number(map), "local"));
    if (
      Object.keys(changes).some(
        (k) =>
          k.startsWith(bank.hash + "/") &&
          k.endsWith("/" + number(map)) &&
          k.split("/").length === 3,
      )
    )
      scope.value = "local";
  }
  scope.onchange = draw;
  const intro = hint(mid, "");
  const cards = $("div", mid, null, "dialogue-list");
  h(right, "Preview");
  const preview = $("div", right, null, "speech");
  let note = hint(right, "Select any line to preview it.");
  h(right, "PC port");
  let download = btn(
    right,
    "Save .pelang",
    () => save("Studio-Dialogue.pelang", compilePack()),
    "primary",
  );
  hint(
    right,
    "Install with F1 → Language → Add a translation. Choose Studio Dialogue. Original discs stay unchanged.",
  );
  h(right, "Shared text");
  hint(
    right,
    "Shared edits affect every use of a page. Room edits take priority in this map on both discs and require the updated Studio fork. Restore a room edit to inherit shared text.",
  );
  const refs = hint(right, "");
  h(right, "Editing");
  hint(
    right,
    "Type directly into a page. Enter starts a new line. Keep all {controls} in order. Width warnings estimate a standard 280 px box with the default player name. Check styled boxes in game.",
  );
  function tally() {
    let n = Object.keys(changes).length;
    count.textContent = n + " edited";
    download.disabled = !n;
  }
  const all = [...disc.banks.values()].flatMap((b) =>
    Array.from(b.pages.values(), (page) => ({ b, page })),
  );
  function draw() {
    cards.replaceChildren();
    const local = scope.value === "local";
    mode.options[2].disabled = local;
    if (local && mode.value === "all") mode.value = "bank";
    const keyFor = (page) => (local ? page.key + "/" + number(map) : page.key);
    let items = local ? all.filter((x) => x.b === bank) : all;
    let q = search.value.toLowerCase();
    if (mode.value === "room" || mode.value === "seen")
      items = items
        .filter(
          (x) =>
            x.b === bank &&
            (mode.value === "seen" ? played : known).has(x.page.pid),
        )
        .sort(
          (a, b) =>
            [...known].indexOf(a.page.pid) - [...known].indexOf(b.page.pid),
        );
    if (mode.value === "bank") items = items.filter((x) => x.b === bank);
    if (mode.value === "edited")
      items = items.filter((x) => Object.hasOwn(changes, keyFor(x.page)));
    items = items.filter(({ page, b }) =>
      (
        page.text +
        " " +
        (changes[keyFor(page)] ?? changes[page.key] ?? "") +
        " " +
        b.name +
        "/" +
        number(page.pid)
      )
        .toLowerCase()
        .includes(q),
    );
    let reason = !meta
      ? "No English bank for this room. "
      : !known.size && map
        ? "No direct page references found. "
        : "";
    if (meta && (!meta.clean || meta.unresolved))
      reason += "Some script calls are unresolved. Check Full shared bank. ";
    intro.textContent =
      reason +
      items.length +
      " pages shown" +
      (bank
        ? " · " +
          bank.pages.size +
          " pages in " +
          bank.name +
          " · " +
          bank.rooms.length +
          " locations"
        : "");
    if (!items.length) {
      hint(cards, "No matches. Try the full shared bank or All dialogue.");
      return;
    }
    let start = 0;
    function more() {
      for (let { b, page } of items.slice(start, start + 60)) {
        const key = keyFor(page),
          inherited = local ? (changes[page.key] ?? page.text) : page.text;
        let box = card(cards),
          line = row(box);
        $(
          "b",
          line,
          (local ? "M" + number(map) + " only · " : "") +
            b.name +
            " / " +
            number(page.pid),
          "grow",
        );
        let badge = $("small", line);
        let reset = btn(line, "Restore", () => {
          mark();
          delete changes[key];
          input.value = inherited;
          update();
          tally();
          if (local) populate();
          enableUndo();
        });
        let input = $("textarea", box);
        input.setAttribute("aria-label", b.name + " page " + page.pid);
        input.value = changes[key] ?? inherited;
        if (page.tokens.some((t) => t.bytes[0] === 254)) {
          input.readOnly = true;
          input.title = "Reserved disc record. Read only.";
        }
        input.rows = Math.min(
          12,
          Math.max(2, input.value.split("\n").length + 1),
        );
        let status = $("small", box);
        let original = $("details", box);
        $("summary", original, "Original text");
        hint(original, page.text);
        function enableUndo() {
          const buttons = document.querySelectorAll("header button");
          for (let b of buttons)
            if (b.textContent === "↶") b.disabled = false;
            else if (b.textContent === "↷") b.disabled = true;
        }
        function update(show = true) {
          const text = input.value,
            changed = text !== inherited;
          reset.disabled = !changed;
          badge.textContent =
            (changed ? "Edited · " : "") +
            (b !== bank
              ? "Other bank"
              : played.has(page.pid)
                ? "Seen in game"
                : meta.direct.includes(page.pid)
                  ? "Script"
                  : meta.possible.includes(page.pid)
                    ? "Possible"
                    : "Bank");
          let error = "",
            width = "";
          try {
            const result = encode(page, text);
            width = result.maxWidth + " px · " + result.maxLines + " lines";
            if (result.maxWidth > 280 || result.maxLines > 4)
              width += " · Check box fit";
          } catch (e) {
            error = input.readOnly
              ? "Reserved disc record · read only"
              : e.message;
          }
          status.textContent = error || width;
          status.className = error ? "danger" : "";
          box.classList.toggle("changed", changed);
          if (!show) return;
          preview.textContent = text
            .replaceAll("{name}", "Aya")
            .replaceAll("{wait}", "\n▼\n");
          note.textContent = error || width;
          let locations = b.rooms.filter((n) => {
            let a = disc.dialogue.get(n);
            return (
              observed?.get(n)?.has(page.pid) ||
              a.direct.includes(page.pid) ||
              a.possible.includes(page.pid)
            );
          });
          refs.textContent = locations.length
            ? "Referenced by " + locations.map(label).join(", ")
            : "No explicit references found. This page may be chosen dynamically.";
        }
        let started = false;
        input.onblur = () => (started = false);
        input.onfocus = () => update();
        input.oninput = () => {
          if (!started) {
            mark();
            started = true;
            enableUndo();
          } else queueDraft();
          const wasEdited = Object.hasOwn(changes, key);
          if (input.value === inherited) delete changes[key];
          else changes[key] = input.value;
          update();
          tally();
          if (local && wasEdited !== Object.hasOwn(changes, key)) populate();
        };
        update(cards.childElementCount === 1);
      }
      start += 60;
      if (start < items.length) {
        let next = btn(
          cards,
          "Show next pages (" + (items.length - start) + " left)",
          () => {
            next.remove();
            more();
          },
        );
      }
    }
    more();
  }
  tally();
  search.oninput = draw;
  mode.onchange = draw;
  draw();
}
