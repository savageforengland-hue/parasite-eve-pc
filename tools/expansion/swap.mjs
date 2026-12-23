// Transfer tracks without evaluating, resampling, or re-quantizing keyframes.
// glTF 2.0 core, named rigs with a single skin. Reject incompatible assets.
const check = (ok, msg) => {
  if (!ok) throw Error(msg);
};
const align = (n) => 4 * Math.ceil(n / 4);
export function readGLB(buffer) {
  check(
    buffer instanceof ArrayBuffer && buffer.byteLength >= 28,
    "The GLB file is incomplete.",
  );
  const view = new DataView(buffer),
    u = (i) => view.getUint32(i, true);
  check(
    u(0) === 0x46546c67 &&
      u(4) === 2 &&
      u(8) === buffer.byteLength &&
      u(16) === 0x4e4f534a,
    "Expected a GLB 2.0 file.",
  );
  check(
    u(12) <= buffer.byteLength - 28 && u(12) % 4 === 0,
    "The GLB JSON chunk is incomplete.",
  );
  const doc = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, u(12))),
  );
  const at = 20 + u(12);
  check(
    doc.buffers?.length === 1 &&
      !doc.buffers[0].uri &&
      u(at + 4) === 0x004e4942 &&
      at + 8 + u(at) === buffer.byteLength &&
      doc.buffers[0].byteLength <= u(at),
    "Use one embedded binary buffer.",
  );
  check(
    !doc.images?.some((x) => x.uri && !x.uri.startsWith("data:")),
    "Embed all textures first.",
  );
  check(
    !doc.extensionsUsed?.some((s) =>
      /meshopt|draco|animation_pointer|gpu_instancing/.test(s),
    ),
    "Compressed or extended animation data is unsupported.",
  );
  return {
    doc,
    bin: new Uint8Array(buffer, at + 8, doc.buffers[0].byteLength),
  };
}
export function writeGLB(doc, bin) {
  const json = new TextEncoder().encode(JSON.stringify(doc)),
    n = align(json.length),
    at = 20 + n;
  const result = new Uint8Array(at + 8 + align(bin.length));
  const view = new DataView(result.buffer),
    put = (i, value) => view.setUint32(i, value, true);
  put(0, 0x46546c67);
  put(4, 2);
  put(8, result.length);
  put(12, n);
  put(16, 0x4e4f534a);
  result.fill(32, 20, at);
  result.set(json, 20);
  put(at, align(bin.length));
  put(at + 4, 0x004e4942);
  result.set(bin, at + 8);
  return result.buffer;
}
function rig(doc) {
  check(
    doc.skins?.length === 1 && doc.skins[0].joints.length,
    "Use a GLB with one skin.",
  );
  const parents = new Map(),
    names = new Map();
  doc.nodes.forEach((node, i) => {
    for (const c of node.children || []) {
      check(!parents.has(c), "Multiple parents for a joint.");
      parents.set(c, i);
    }
    if (node.name) names.set(node.name, names.has(node.name) ? -1 : i);
  });
  const active = new Set(),
    roots = doc.scenes?.[doc.scene ?? 0]?.nodes;
  function visit(i) {
    check(!active.has(i), "Invalid node hierarchy.");
    active.add(i);
    for (let c of doc.nodes[i].children || []) visit(c);
  }
  for (let i of roots || []) visit(i);
  const meshes = [...active].filter(
    (i) => doc.nodes[i].skin === 0 && doc.nodes[i].mesh != null,
  );
  check(meshes.length, "No skinned mesh in the active scene.");
  return { parents, names, active, meshes };
}
function sameRest(a, b) {
  for (let [key, def] of Object.entries({
    matrix: [],
    translation: [0, 0, 0],
    rotation: [0, 0, 0, 1],
    scale: [1, 1, 1],
  })) {
    const x = a[key] ?? def,
      y = b[key] ?? def;
    if (x.length !== y.length || !x.every((v, i) => v === y[i])) return false;
  }
  return true;
}
function matrix(asset) {
  const index = asset.doc.skins[0].inverseBindMatrices;
  if (index == null) return null;
  const a = asset.doc.accessors[index],
    v = asset.doc.bufferViews[a?.bufferView];
  check(
    a &&
      v &&
      v.buffer === 0 &&
      !v.extensions &&
      a.type === "MAT4" &&
      a.componentType === 5126 &&
      !a.sparse &&
      a.count === asset.doc.skins[0].joints.length &&
      (!v.byteStride || v.byteStride === 64) &&
      (a.byteOffset || 0) + a.count * 64 <= v.byteLength &&
      (v.byteOffset || 0) + v.byteLength <= asset.bin.byteLength,
    "Unsupported inverse bind matrices.",
  );
  return new Uint8Array(
    asset.bin.buffer,
    asset.bin.byteOffset + (a.byteOffset || 0) + (v.byteOffset || 0),
    a.count * 64,
  );
}
export function swap(original, replacement) {
  const source = readGLB(original),
    dest = readGLB(replacement),
    a = source.doc,
    b = dest.doc;
  check(a.animations?.length, "Select the animated GLB first.");
  const old = rig(a),
    next = rig(b),
    pairs = new Map();
  function match(i) {
    if (pairs.has(i)) return pairs.get(i);
    let node = a.nodes[i],
      j = next.names.get(node.name);
    check(
      old.active.has(i) &&
        old.names.get(node.name) === i &&
        j >= 0 &&
        next.active.has(j),
      "Missing or ambiguous node: " + (node.name || i),
    );
    let parent = old.parents.get(i);
    check(
      next.parents.get(j) === (parent == null ? undefined : match(parent)),
      "Different parent for " + node.name,
    );
    check(sameRest(node, b.nodes[j]), "Different rest pose for " + node.name);
    pairs.set(i, j);
    return j;
  }
  const A = a.skins[0].joints,
    B = b.skins[0].joints;
  check(A.length === B.length, "Joint counts do not match.");
  const ma = matrix(source),
    mb = matrix(dest);
  check(!!ma === !!mb, "Bind matrix data differs.");
  A.forEach((i, k) => {
    const m = B.indexOf(match(i));
    check(m >= 0, "Joint missing from replacement skin.");
    if (ma)
      check(
        ma.subarray(64 * k, 64 * k + 64).every((v, q) => v === mb[64 * m + q]),
        "Different bind matrix for " + a.nodes[i].name,
      );
  });
  const copies = [],
    refs = new Map();
  let size = align(dest.bin.length);
  function copy(i) {
    if (refs.has(i)) return refs.get(i);
    const accessor = a.accessors[i],
      v = a.bufferViews[accessor.bufferView];
    check(
      v &&
        !v.extensions &&
        !accessor.sparse &&
        !accessor.extensions &&
        v.buffer === 0,
      "Use ordinary embedded animation tracks.",
    );
    const begin = v.byteOffset || 0,
      end = begin + v.byteLength;
    check(begin >= 0 && end <= source.bin.length, "Invalid track buffer.");
    const bufferView = b.bufferViews.push({ ...v, byteOffset: size }) - 1;
    copies.push([size, source.bin.subarray(begin, end)]);
    size += align(v.byteLength);
    const to = b.accessors.push({ ...accessor, bufferView }) - 1;
    refs.set(i, to);
    return to;
  }
  let tracks = 0;
  b.animations = a.animations.map((clip) => ({
    ...clip,
    channels: clip.channels.map((ch) => {
      check(
        ["translation", "rotation", "scale"].includes(ch.target.path) &&
          !ch.target.extensions,
        "Morph or pointer tracks need a separate retargeting pass.",
      );
      tracks++;
      return { ...ch, target: { ...ch.target, node: match(ch.target.node) } };
    }),
    samplers: clip.samplers.map((s) => ({
      ...s,
      input: copy(s.input),
      output: copy(s.output),
    })),
  }));
  b.buffers[0].byteLength = size;
  const bin = new Uint8Array(size);
  bin.set(dest.bin);
  for (let [pos, bytes] of copies) bin.set(bytes, pos);
  const buffer = writeGLB(b, bin),
    test = readGLB(buffer);
  for (let [pos, bytes] of copies)
    check(
      bytes.every((x, i) => x === test.bin[pos + i]),
      "Keyframe verification failed.",
    );
  return { buffer, tracks, joints: A.length, clips: b.animations.length };
}
