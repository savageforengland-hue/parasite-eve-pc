const fs = require("node:fs/promises");
const path = require("node:path");
const { spawn } = require("node:child_process");
async function launchBundledGame(gameDir, home, options = {}) {
  const game = await fs.realpath(gameDir).catch((e) => {
    if (e.code === "ENOENT")
      throw Error("Bundled Game folder not found. Extract the whole archive.");
    throw e;
  });
  const exe = path.join(
    game,
    options.executable ||
      (process.platform === "win32"
        ? "parasite-eve-pc.exe"
        : "parasite-eve-pc"),
  );
  const st = await fs.stat(exe).catch((e) => {
    if (e.code === "ENOENT")
      throw Error(
        "Bundled game executable not found. Extract the whole archive.",
      );
    throw e;
  });
  if (!st.isFile()) throw Error("The bundled game executable is not a file.");
  const env = { ...process.env };
  const content = path.join(game, "Studio-Content");
  for (const [key, item, kind] of [
    ["PE_STUDIO_FIELDS", "fields", "directory"],
    ["PE_STUDIO_ROOMS", "Studio-Rooms.tsv", "file"],
    ["PE_STUDIO_NPCS", "Studio-NPCs.tsv", "file"],
    ["PE_STUDIO_DOORS", "Studio-Doors.tsv", "file"],
    ["PE_STUDIO_ENEMIES", "Studio-Battles.tsv", "file"],
  ]) {
    if (env[key]) continue;
    const candidate = path.join(content, item),
      info = await fs.stat(candidate).catch(() => null);
    if (info && (kind === "directory" ? info.isDirectory() : info.isFile()))
      env[key] = candidate;
  }
  const live = path.join(home, ".pe-studio-live");
  await fs.mkdir(live, { recursive: true, mode: 0o700 });
  env.PE_DEBUG_CONTROL = live;
  const child = spawn(exe, [], {
    cwd: game,
    env,
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });
  await new Promise((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", reject);
  });
  child.unref();
  return { started: true };
}
module.exports = { launchBundledGame };
