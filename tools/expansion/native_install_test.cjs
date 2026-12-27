const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {installGameContent}=require('./native-install.cjs');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'studio-install-test-'));
 try {
  const png=Uint8Array.from([137,80,78,71,13,10,26,10,0]);
  const one={'fields/M002-C000.png':png,'Studio-Rooms.tsv':new TextEncoder().encode('room'),'Studio-NPCs.tsv':new TextEncoder().encode('npc'),'Studio-Doors.tsv':new TextEncoder().encode('door')};
  let result=await installGameContent(dir,one);assert.equal(result.backup,'');
  assert.equal(await fs.readFile(path.join(dir,'Studio-Content','Studio-NPCs.tsv'),'utf8'),'npc');
  assert.equal(await fs.readFile(path.join(dir,'Studio-Content','Studio-Doors.tsv'),'utf8'),'door');
  assert.equal(await fs.readFile(path.join(dir,'Studio-Content','Studio-Rooms.tsv'),'utf8'),'room');
  const two={'foes/E000/anims/idle.bin':new Uint8Array([1]),'Studio-Battles.tsv':new TextEncoder().encode('battle')};
  result=await installGameContent(dir,two);assert(result.backup);
  assert.equal(await fs.readFile(path.join(dir,result.backup,'Studio-NPCs.tsv'),'utf8'),'npc');
  assert.equal(await fs.readFile(path.join(dir,'Studio-Content','Studio-Battles.tsv'),'utf8'),'battle');
  await assert.rejects(()=>installGameContent(dir,{'../escape':new Uint8Array([1])}),/Unexpected/);
  await assert.rejects(()=>installGameContent(dir,{'fields/M002-C000.png':new Uint8Array([1])}),/Invalid/);
  assert.equal(await fs.readFile(path.join(dir,'Studio-Content','Studio-Battles.tsv'),'utf8'),'battle');
  await assert.rejects(()=>installGameContent(dir,{'foes/E000/anims/../bad.bin':png}),/Unexpected/);
  assert.equal((await fs.readFile(path.join(dir,'Studio-Content/foes/E000/anims/idle.bin')))[0],1);
  console.log('Install, backup, rejected paths and rollback safety passed');
 } finally {await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
