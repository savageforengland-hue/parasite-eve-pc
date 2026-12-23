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
    let [crc, id] = key.split("/"),
      bank = banks.get(crc),
      page = bank?.pages.get(+id);
    if (!page || page.key !== key)
      throw Error("Mount the original disc for dialogue " + key);
    try {
      let { bytes } = encode(page, text);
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
      let count = info ? new Set([...info.direct, ...info.possible]).size : 0;
      btn(
        list,
        label(id) + (id ? "  ·  " + count : ""),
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
  ])
    mode.add(new Option(name, id));
  const bank = meta?.bank,
    known = new Set([...(meta?.direct || []), ...(meta?.possible || [])]);
  mode.value = map && known.size ? "room" : bank ? "bank" : "all";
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
    "Changes apply wherever the same bank and page are used, including on the other disc. Room counts are script references, not the order of a conversation.",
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
    let items = all;
    let q = search.value.toLowerCase();
    if (mode.value === "room")
      items = items
        .filter((x) => x.b === bank && known.has(x.page.pid))
        .sort(
          (a, b) =>
            [...known].indexOf(a.page.pid) - [...known].indexOf(b.page.pid),
        );
    if (mode.value === "bank") items = items.filter((x) => x.b === bank);
    if (mode.value === "edited")
      items = items.filter((x) => Object.hasOwn(changes, x.page.key));
    items = items.filter(({ page, b }) =>
      (
        page.text +
        " " +
        (changes[page.key] || "") +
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
        let box = card(cards),
          line = row(box);
        $("b", line, b.name + " / " + number(page.pid), "grow");
        let badge = $("small", line);
        let reset = btn(line, "Restore", () => {
          mark();
          delete changes[page.key];
          input.value = page.text;
          update();
          tally();
          enableUndo();
        });
        let input = $("textarea", box);
        input.setAttribute("aria-label", b.name + " page " + page.pid);
        input.value = changes[page.key] ?? page.text;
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
            changed = text !== page.text;
          reset.disabled = !changed;
          badge.textContent =
            (changed ? "Edited · " : "") +
            (b !== bank
              ? "Other bank"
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
            error = e.message;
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
            return a.direct.includes(page.pid) || a.possible.includes(page.pid);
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
          if (input.value === page.text) delete changes[page.key];
          else changes[page.key] = input.value;
          update();
          tally();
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
