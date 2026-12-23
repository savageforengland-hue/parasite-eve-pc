// Run after the port's mod-glb-costume test generates Made Up.glb.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { swap, readGLB, writeGLB } from "./swap.mjs";
const base = Uint8Array.from(
  readFileSync(
    process.argv[2] ??
      "../../build/studio/addons/mods/glb/glb-flow/models/Made Up.glb",
  ),
).buffer;
const { doc, bin } = readGLB(base);
const keys = new Uint8Array(
  new Float32Array([0, 0.5, 1, 0, 100, 0, 2, 101, 0, 0, 100, 0]).buffer,
);
const start = Math.ceil(bin.length / 4) * 4;
const body = new Uint8Array(start + keys.length);
body.set(bin);
body.set(keys, start);
function track(offset, byteLength, type, info = {}) {
  const bufferView =
    doc.bufferViews.push({
      buffer: 0,
      byteOffset: start + offset,
      byteLength,
    }) - 1;
  return (
    doc.accessors.push({
      bufferView,
      componentType: 5126,
      count: 3,
      type,
      ...info,
    }) - 1
  );
}
doc.animations = [
  {
    name: "Walk",
    samplers: [
      {
        input: track(0, 12, "SCALAR", { min: [0], max: [1] }),
        output: track(12, 36, "VEC3"),
        interpolation: "LINEAR",
      },
    ],
    channels: [{ sampler: 0, target: { node: 1, path: "translation" } }],
  },
];
doc.buffers[0].byteLength = body.length;
const animated = writeGLB(doc, body);
const dest = readGLB(base);
dest.doc.meshes[0].name = "New mesh";
const pos =
  dest.doc.accessors[dest.doc.meshes[0].primitives[0].attributes.POSITION];
dest.bin[
  (dest.doc.bufferViews[pos.bufferView].byteOffset || 0) + (pos.byteOffset || 0)
] ^= 1;
const replacement = writeGLB(dest.doc, dest.bin);
const result = swap(animated, replacement);
const out = readGLB(result.buffer);
assert.equal(out.doc.meshes[0].name, "New mesh");
assert.deepEqual(out.bin.slice(0, dest.bin.length), dest.bin);
assert.deepEqual(out.bin.slice(-keys.length), keys);
assert.equal(out.doc.animations[0].channels[0].target.node, 1);
assert.equal(result.tracks, 1);
dest.doc.nodes[1].translation[1]++;
assert.throws(() => swap(animated, writeGLB(dest.doc, dest.bin)), /rest pose/);
dest.doc.nodes[1].name = "Unknown";
assert.throws(() => swap(animated, writeGLB(dest.doc, dest.bin)), /Missing/);
if (process.argv[3])
  for (const [name, data] of Object.entries({
    animated,
    replacement,
    swapped: result.buffer,
  }))
    writeFileSync(process.argv[3] + "/" + name + ".glb", new Uint8Array(data));
console.log(
  "Mesh change, animation bytes and incompatible rigs verified",
  result.joints,
);
