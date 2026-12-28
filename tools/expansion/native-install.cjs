// Install only files produced by Studio, backing up any previous content first.
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
async function installGameContent(gameDir, files) {
  const entries = Object.entries(files || {});
  if (!entries.length || entries.length > 453)
    throw Error("No game content to install.");
  let size = 0;
  for (const [name, value] of entries) {
    if (
      !/^(Studio-Story\.tsv|audio\/A\d{3}\.wav|foes\/E\d{3}\/(enemy\.json|model\.bin|texture\.bin|credits\.txt|anims\/[\w-]+\.bin)|actors\/N\d{3}\.snm|fields\/M\d{3}-C\d{3}\.png|Studio-Rooms\.tsv|Studio-NPCs\.tsv|Studio-Doors\.tsv|Studio-Battles\.tsv|READ-ME\.txt)$/.test(
        name,
      )
    )
      throw Error("Unexpected game content file.");
    if (!(value instanceof Uint8Array) || value.byteLength > (name.endsWith(".wav") ? 102 : 8) * 1024 * 1024)
      throw Error("Game content file is too large or invalid.");
    size += value.byteLength;
    if (size > 192 * 1024 * 1024) throw Error("Game content exceeds 192 MB.");
    if (
      name.endsWith(".png") &&
      (value.length < 8 ||
        ![137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => value[i] === v))
    )
      throw Error("Invalid background image.");
  }
  const game = await fs.realpath(gameDir).catch((error) => {
    if (error.code === "ENOENT")
      throw Error(
        "Bundled Game folder not found. Extract the whole archive and try again.",
      );
    throw error;
  });
  if (!(await fs.stat(game)).isDirectory())
    throw Error("Bundled Game folder not found.");
  const target = path.join(game, "Studio-Content");
  const existing = await fs.lstat(target).catch((e) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  if (existing && (!existing.isDirectory() || existing.isSymbolicLink()))
    throw Error("Studio-Content must be an ordinary folder.");
  const stage = await fs.mkdtemp(path.join(game, ".studio-stage-"));
  let backup = "";
  try {
    for (const [name, value] of entries) {
      const dst = path.join(stage, ...name.split("/"));
      await fs.mkdir(path.dirname(dst), { recursive: true });
      await fs.writeFile(dst, value, { flag: "wx" });
    }
    if (existing) {
      backup = path.join(
        game,
        "Studio-Content-backup-" +
          new Date().toISOString().replace(/[:.]/g, "-") +
          "-" +
          randomUUID().slice(0, 8),
      );
      await fs.rename(target, backup);
    }
    try {
      await fs.rename(stage, target);
    } catch (e) {
      if (backup) await fs.rename(backup, target);
      throw e;
    }
    return { backup: backup ? path.basename(backup) : "" };
  } finally {
    await fs.rm(stage, { recursive: true, force: true }).catch(() => {});
  }
}
module.exports = { installGameContent };
