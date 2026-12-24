import { readBank } from "./dialogue.js";
// USA disc structures follow tools/lighting-editor/assets.py. All data stays on device.
const u = (b, i) => b.getUint32(i, true),
  h = (b, i) => b.getUint16(i, true),
  short = (b, i) => b.getInt16(i, true),
  signed = (b, i) => b.getInt32(i, true);
function slice(b, i, n) {
  if (i < 0 || n < 0 || i + n > b.byteLength)
    throw Error("Disc data out of bounds");
  return new DataView(b.buffer, b.byteOffset + i, n);
}
function ascii(b, i, n) {
  return new TextDecoder().decode(slice(b, i, n));
}
function payload(b, key) {
  let packed = u(b, u(b, 4) + key),
    at = packed & 0x3fffff;
  if (!(packed >>> 22)) throw Error("Missing room table");
  return slice(b, u(b, at + 4) & 0xffffff, u(b, at) & 0xffffff);
}
export async function readDisc(file, report = () => {}) {
  const raw = async (at, n) =>
    new DataView(await file.slice(at, at + n).arrayBuffer());
  let stride = 2048,
    skip = 0;
  if (ascii(await raw(32768, 6), 1, 5) !== "CD001") {
    stride = 2352;
    skip = 24;
  }
  async function sectors(lba, n) {
    if (lba < 0 || n < 1 || n > 8192 || (lba + n) * stride > file.size)
      throw Error("Unreadable disc sector range");
    let v = await raw(lba * stride, n * stride);
    if (!skip) return v;
    let result = new Uint8Array(n * 2048);
    for (let i = 0; i < n; i++)
      result.set(new Uint8Array(v.buffer, i * stride + skip, 2048), i * 2048);
    return new DataView(result.buffer);
  }
  let pvd = await sectors(16, 1);
  if (ascii(pvd, 1, 5) !== "CD001")
    throw Error("Choose a 2048-byte ISO or single-track MODE2/2352 BIN.");
  let root = await sectors(u(pvd, 158), Math.ceil(u(pvd, 166) / 2048)),
    files = new Map();
  for (let i = 0; i < root.byteLength;) {
    let n = root.getUint8(i);
    if (!n) {
      i += 2048 - (i % 2048);
      continue;
    }
    let row = slice(root, i, n);
    files.set(ascii(row, 33, row.getUint8(32)).split(";")[0].toUpperCase(), {
      lba: u(row, 2),
      length: u(row, 10),
    });
    i += n;
  }
  let serial = ["SLUS_006.62", "SLUS_006.68"].find((x) => files.has(x)),
    img = files.get("PE.IMG");
  if (!serial || !img)
    throw Error(
      "Expected a North American Parasite Eve disc with PE.IMG and SLUS_006.62 or SLUS_006.68.",
    );
  let exe = files.get(serial),
    program = await sectors(exe.lba, Math.ceil(exe.length / 2048));
  if (ascii(program, 0, 8) !== "PS-X EXE")
    throw Error("Invalid game executable");
  let offset = 2048 + 0x80093378 - u(program, 24);
  const chunk = (at, n) => {
    if ((at + n) * 2048 > img.length) throw Error("Outside PE.IMG");
    return sectors(img.lba + at, n);
  };
  let rooms = [],
    banks = new Map(),
    dialogue = new Map();
  function indexBank(data, map) {
    try {
      let bank = readBank(data, map, banks);
      if (bank) dialogue.set(map, bank);
    } catch {
      /* Incomplete text tables must not prevent camera loading. */
    }
  }
  if (img.length >= 2016 * 2048) indexBank(await chunk(1975, 41), 0);

  for (let i = 0; i < 450; i++) {
    let a = offset + 8 * i,
      start = u(program, a),
      bits = u(program, a + 4),
      scratch = bits & 255,
      tex = (bits >>> 8) & 4095,
      count = bits >>> 20;
    if (!count) continue;
    if (i % 20 === 0) report("Reading camera tables · " + (i + 1) + " / 450");
    try {
      let data = await chunk(start + scratch + tex, count);
      indexBank(data, i + 1);
      let g = payload(data, 28),
        views = [];
      for (let j = 0; j < Math.min(128, h(g, 10)); j++) {
        let c = slice(g, u(g, 28) + 52 * j, 52),
          width = h(c, 40),
          height = h(c, 42);
        if (width && height && width <= 2048 && height <= 2048)
          views.push({ j, width, height });
      }
      if (views.length)
        rooms.push({
          map: i + 1,
          label:
            i < 409
              ? "M" + String(i + 1).padStart(3, "0")
              : "E" + String(i - 409).padStart(2, "0"),
          views,
          start,
          scratch,
          tex,
          count,
        });
    } catch {
      /* Some special scene overlays lack field geometry. */
    }
  }
  if (!rooms.length)
    throw Error(
      "No supported room cameras found. Check the disc image and region.",
    );
  return {
    serial,
    banks,
    dialogue,
    rooms,
    async load(map, index) {
      let entry = rooms.find((x) => x.map === map),
        view = entry?.views.find((x) => x.j === index);
      if (!view) throw Error("Camera unavailable on this disc.");
      let { start, scratch, tex, count } = entry;
      let b = await chunk(start + scratch + tex, count),
        g = payload(b, 28),
        cam = slice(g, u(g, 28) + index * 52, 52);
      let ram = new Uint16Array(1024 * 512);
      if (scratch) upload(await chunk(start, scratch), ram);
      if (tex) upload(await chunk(start + scratch, tex), ram);
      let floor = [];
      try {
        floor = mesh(payload(b, 24), cam);
      } catch {}
      const camera = {
        projection: h(cam,0),
        rotation: Array.from({length:9},(_,i)=>short(cam,2+2*i)/4096),
        translation: Array.from({length:3},(_,i)=>signed(cam,20+4*i)),
      };
      return { ...view, floor, camera, animated: !!h(g, 4), ...tiles(g, view, ram) };
    },
  };
}
function upload(b, ram) {
  let packed = u(b, u(b, 4) + 40),
    table = packed & 0x3fffff;
  for (let i = 0; i < packed >>> 22; i++) {
    let at = table + 20 * i,
      base = u(b, at + 4) & 0xffffff;
    for (let k = 0; k < 2; k++) {
      let src = u(b, at + 4 + 8 * k),
        rect = u(b, at + 8 + 8 * k),
        pos = src & 0xffffff;
      if (k && !pos) continue;
      if (k) pos += base;
      let rows = src >>> 24 || (k ? 0 : 256),
        cols = rect & 1023,
        x = (rect >>> 10) & 2047,
        y = rect >>> 21;
      if (!rows || !cols) continue;
      if (x + cols > 1024 || y + rows > 512)
        throw Error("Invalid room texture coordinates");
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++, pos += 2)
          ram[(y + r) * 1024 + x + c] = h(b, pos);
    }
  }
}
function tiles(g, { j, width, height }, ram) {
  let parts = [],
    bytes = new Uint8Array(ram.buffer);
  for (let i = 0; i < h(g, 6); i++) {
    let at = u(g, 20) + 56 * i;
    if (!(g.getUint8(at) & 2) || g.getUint8(at + 36) !== j) continue;
    let pos = at + u(g, at + 40),
      uv = at + u(g, at + 44),
      depth = (u(g, at) >>> 8) & 4095;
    for (let t = 0; t < h(g, at + 38); t++, uv += 8) {
      let a = u(g, pos + t * 4),
        word = u(g, uv);
      if (parts.length >= 100000) throw Error("Room tile count too large");
      parts.push({
        depth: depth + (a & 4095),
        x: short(g, at + 12) + (a >>> 22),
        y: short(g, at + 14) + ((a >>> 12) & 1023),
        word,
        U: g.getUint8(uv + 4),
        V: g.getUint8(uv + 3),
        semi: u(g, uv + 4) & 0x10000000,
      });
    }
  }
  let image = new ImageData(width, height),
    dest = image.data;
  for (let { x, y, word, U, V, semi } of parts
    .reverse()
    .sort((a, b) => b.depth - a.depth)) {
    let tx = (word >>> 10) & 960,
      ty = (word >>> 7) & 256,
      cx = (word >>> 5) & 1008,
      cy = word & 511,
      mode = (word >>> 22) & 3;
    for (let dy = 0; dy < 16; dy++)
      for (let dx = 0; dx < 16; dx++) {
        let X = x + dx,
          Y = y + dy;
        if (X < 0 || Y < 0 || X >= width || Y >= height) continue;
        let ix =
          bytes[
            ((ty + ((V + dy) & 255)) & 511) * 2048 +
              ((tx * 2 + ((U + dx) & 255)) & 2047)
          ];
        let color = ram[cy * 1024 + ((cx + ix) & 1023)];
        if (!color) continue;
        let pixel = (Y * width + X) * 4;
        for (let c = 0; c < 3; c++) {
          let f = (color >>> (5 * c)) & 31,
            b = Math.round((dest[pixel + c] * 31) / 255);
          if (semi && color & 32768)
            f = [
              (b + f) >> 1,
              Math.min(31, b + f),
              Math.max(0, b - f),
              Math.min(31, b + (f >> 2)),
            ][mode];
          dest[pixel + c] = Math.floor((f * 255) / 31);
        }
        dest[pixel + 3] = 255;
      }
  }
  let canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").putImageData(image, 0, 0);
  return { canvas, tileCount: parts.length };
}
function mesh(b, c) {
  let points = [],
    vp = u(b, 24),
    tp = u(b, 28),
    pp = u(b, 32),
    projection = h(c, 0);
  for (let i = 0; i < h(b, 4); i++) {
    let at = tp + i * (pp ? 28 : 22),
      region = b.getUint8(at + 1);
    if (region >= h(b, 2)) throw Error("Invalid region");
    let triangle = [];
    for (let j = 0; j < 3; j++) {
      let index = h(b, at + (pp ? 8 : 2) + j * 2),
        pos = vp + index * (pp ? 6 : 4),
        x = short(b, pos),
        z = short(b, pos + (pp ? 4 : 2)),
        y;
      if (pp) {
        let plane = pp + h(b, at + 2) * 12;
        y =
          ((signed(b, at + 4) -
            signed(b, plane) * x -
            signed(b, plane + 8) * z) *
            signed(b, plane + 4)) /
          4294967296;
      } else y = short(b, u(b, 40 + 4 * region));
      let [X, Y, Z] = [0, 1, 2].map(
        (k) =>
          signed(c, 20 + 4 * k) +
          (x * short(c, 2 + 6 * k) +
            y * short(c, 4 + 6 * k) +
            z * short(c, 6 + 6 * k)) /
            4096,
      );
      if (Z <= 0) break;
      triangle.push([
        h(c, 40) / 2 + (projection * X) / Z,
        h(c, 42) / 2 + (projection * Y) / Z,
        x,
        z,
        Z,
      ]);
    }
    if (triangle.length === 3)
      points.push({ triangle, walkable: !(b.getUint8(at) & 128) });
  }
  return points;
}
export function display(ctx, scene, showFloor) {
  let scale = Math.min(960 / scene.width, 540 / scene.height),
    ox = (960 - scene.width * scale) / 2,
    oy = (540 - scene.height * scale) / 2;
  ctx.save();
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, 960, 540);
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scene.canvas, 0, 0);
  if (showFloor)
    for (let { triangle, walkable } of scene.floor) {
      ctx.strokeStyle = walkable ? "#65f8c6aa" : "#ff735caa";
      ctx.lineWidth = 1 / scale;
      ctx.beginPath();
      for (let [x, y] of triangle) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.stroke();
    }
  ctx.restore();
}

// Perspective-correct interpolation on the closest walkable triangle.
export function pickFloor(scene, screenX, screenY) {
  const scale = Math.min(960 / scene.width, 540 / scene.height);
  const x = (screenX - 480) / scale + scene.width / 2,
    y = (screenY - 270) / scale + scene.height / 2;
  if (x < 0 || y < 0 || x >= scene.width || y >= scene.height) return;
  let best;
  for (let { triangle, walkable } of scene.floor) {
    if (!walkable) continue;
    const [a, b, c] = triangle;
    const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(det) < 1e-8) continue;
    const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det;
    const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const w = [u / a[4], v / b[4], (1 - u - v) / c[4]],
      depth = 1 / (w[0] + w[1] + w[2]);
    const raw = (i) =>
      Math.round(65536 * depth * (w[0] * a[i] + w[1] * b[i] + w[2] * c[i]));
    if (!best || depth < best.depth) best = { x: raw(2), z: raw(3), depth };
  }
  return best;
}

// Intersect a canvas point with a horizontal world-space plane. This uses the
// disc camera directly, so the point need not lie on the disc's original floor.
export function unprojectGround(scene, screenX, screenY, height) {
  const c=scene?.camera, f=c?.projection, m=c?.rotation, t=c?.translation;
  if (!c || !Number.isFinite(scene.width) || scene.width<=0 || !Number.isFinite(scene.height) || scene.height<=0 ||
      !Number.isFinite(height) || height < -32768 || height > 32767 || !Number.isFinite(screenX) || !Number.isFinite(screenY) ||
      !Number.isFinite(f) || f<=0 || !Array.isArray(m) || m.length!==9 ||
      !Array.isArray(t) || t.length!==3 || ![...m,...t].every(Number.isFinite)) return null;
  const scale=Math.min(960/scene.width,540/scene.height);
  const px=(screenX-480)/scale+scene.width/2, py=(screenY-270)/scale+scene.height/2;
  if (!(scale>0) || px<0 || py<0 || px>=scene.width || py>=scene.height) return null;
  const u=(px-scene.width/2)/f, v=(py-scene.height/2)/f;
  const a=m[0]-u*m[6], b=m[2]-u*m[8], c0=t[0]+m[1]*height-u*(t[2]+m[7]*height);
  const d=m[3]-v*m[6], e=m[5]-v*m[8], f0=t[1]+m[4]*height-v*(t[2]+m[7]*height);
  const determinant=a*e-b*d;
  if (Math.abs(determinant)<1e-8) return null;
  const x=(b*f0-e*c0)/determinant, z=(d*c0-a*f0)/determinant;
  const depth=t[2]+m[6]*x+m[7]*height+m[8]*z;
  if (!Number.isFinite(x) || !Number.isFinite(z) || depth<=1 || Math.abs(x)>16000 || Math.abs(z)>16000) return null;
  return {x:Math.round(x),z:Math.round(z)};
}
