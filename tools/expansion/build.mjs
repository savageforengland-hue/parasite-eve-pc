import { build } from "esbuild";
import fs from "node:fs";
let js = (
  await build({
    entryPoints: ["app.js"],
    bundle: true,
    minify: true,
    write: false,
    legalComments: "inline",
  })
).outputFiles[0].text;
let license = ["three", "fflate"]
  .map((x) => fs.readFileSync("node_modules/" + x + "/LICENSE", "utf8"))
  .join("\n");
fs.writeFileSync(
  "ExpansionStudio.html",
  fs.readFileSync("shell.html", "utf8") +
    "<!--" +
    license +
    "--><script>" +
    js.replace(/<\/script/gi, "<\\/script") +
    "</script></body></html>",
);
