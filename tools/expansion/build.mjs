import { build } from "esbuild";
import fs from "node:fs";
// Use the same generated base-item catalogue as the PC inventory tools.
const table=fs.readFileSync("../../mods/host/pe_item_table.h","utf8");
function array(name){
  const body=table.split(name+"[] = {")[1].split("};")[0];
  return body.trim().replace(/,$/,"").split(/,\s*\n/).map(s=>s.trim().startsWith('"')?JSON.parse(s):Number(s));
}
const groups=array("pe_type_names"),first=array("pe_type_first"),names=array("pe_item_names");
const inventory=array("pe_item_ids").slice(0,first[14]).map((id,i)=>({
  id:String(id),name:groups[first.findLastIndex(n=>n<=i)]+" · "+names[i]+" ("+id+")"
}));
let js = (
  await build({
    entryPoints: ["app.js"],
    bundle: true,
    define:{STUDIO_INVENTORY:JSON.stringify(inventory)},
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
