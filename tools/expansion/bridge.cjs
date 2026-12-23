const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function command(action, args = []) {
  const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  if (action === "dialogue") return "ui-state";
  if (action === "inspect") return "room\nactors";
  if (action === "warp" && integer(args[0], 1, 437)) return "warp " + args[0];
  if (
    action === "place" &&
    integer(args[0], -2147483648, 2147483647) &&
    integer(args[1], -2147483648, 2147483647) &&
    (args.length === 2 || integer(args[2], 0, 4095))
  )
    return "place " + args.slice(0, 3).join(" ");
  if (action === "near" && integer(args[0], 0, 1023))
    return "place-near " + args[0];
  throw Error("Check map, coordinates and facing.");
}
function createBridge(dir) {
  let busy = false;
  return async (action, args) => {
    if (busy) throw Error("Game is still answering.");
    let message = command(action, args);
    busy = true;
    const temp = path.join(dir, randomUUID() + ".tmp"),
      out = path.join(dir, "out"),
      cmd = path.join(dir, "cmd");
    try {
      const last = await fs.stat(out).catch(() => null);
      if (last && !last.isFile()) throw Error("Unexpected reply file");
      const offset = last?.size || 0;
      await fs.writeFile(temp, message + "\n", { flag: "wx", mode: 0o600 });
      await fs.link(temp, cmd);
      for (let i = 0; i < 60; i++) {
        await sleep(80);
        const file = await fs.open(out, "r").catch(() => null);
        if (!file) continue;
        try {
          let buf = Buffer.alloc(131072);
          let { bytesRead } = await file.read(buf, 0, buf.length, offset);
          let lines = buf.toString("utf8", 0, bytesRead).split(/\r?\n/);
          lines.pop();
          if (lines.length >= message.split("\n").length) return lines;
        } finally {
          await file.close();
        }
      }
      // Cancel only this request if the port has not claimed it.
      const own = await fs.stat(temp),
        pending = await fs.stat(cmd).catch(() => null);
      if (pending && pending.ino === own.ino && pending.dev === own.dev)
        await fs.unlink(cmd).catch(() => {});
      throw Error(
        "No reply. Start the port in live mode, focus its window and check the room again.",
      );
    } catch (e) {
      if (e.code === "ENOENT")
        throw Error("Start the port in live mode first.");
      if (e.code === "EEXIST")
        throw Error("A command is already pending. Resume the game.");
      throw e;
    } finally {
      await fs.unlink(temp).catch(() => {});
      busy = false;
    }
  };
}
module.exports = { createBridge, command };
