const assert=require("node:assert/strict")
const fs=require("node:fs/promises")
const os=require("node:os")
const path=require("node:path")
const {createBridge,command}=require("./bridge.cjs")
async function check(){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'studio-check-'))
 const request=createBridge(dir)
 assert.throws(()=>command("warp",["1\nplace 0 0"]))
 assert.throws(()=>command("place",[0,0,9999]))
 assert.equal(command("place",[0,-2]),"place 0 -2")
 assert.equal(command('dialogue'),'ui-state')
 const reply=request('inspect')
 const cmd=path.join(dir,'cmd')
 for(let i=0;i<40;i++){
  try{await fs.access(cmd);break}catch{await new Promise(d=>setTimeout(d,20))}
 }
 assert.equal(await fs.readFile(cmd,'utf8'),'room\nactors\n')
 await fs.rename(cmd,cmd+'.processing')
 await fs.appendFile(path.join(dir,'out'),'ok room map=20 name=test free=1\nok actors 0:0.0*@123,456,f0\n')
 assert.deepEqual(await reply,['ok room map=20 name=test free=1','ok actors 0:0.0*@123,456,f0'])
 console.log("Local command transport passed")
}
check()
