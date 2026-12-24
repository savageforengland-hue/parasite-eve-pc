const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {launchBundledGame}=require('./game-launch.cjs');
(async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'studio-launch-test-'));
 try{
  const game=path.join(root,'Game'),home=path.join(root,'home');await fs.mkdir(path.join(game,'Studio-Content','fields'),{recursive:true});await fs.mkdir(home);
  await fs.writeFile(path.join(game,'Studio-Content','Studio-Rooms.tsv'),'room');await fs.writeFile(path.join(game,'Studio-Content','Studio-NPCs.tsv'),'npc');await fs.writeFile(path.join(game,'Studio-Content','Studio-Doors.tsv'),'door');await fs.writeFile(path.join(game,'Studio-Content','Studio-Battles.tsv'),'battle');
  const output=path.join(root,'env.txt');process.env.STUDIO_LAUNCH_TEST=output;
  const exe=path.join(game,'mock-game');await fs.writeFile(exe,'#!/bin/sh\nprintf "%s\\n%s\\n%s\\n%s\\n%s\\n%s\\n" "$PE_STUDIO_FIELDS" "$PE_STUDIO_NPCS" "$PE_STUDIO_ENEMIES" "$PE_STUDIO_DOORS" "$PE_STUDIO_ROOMS" "$PE_DEBUG_CONTROL" > "$STUDIO_LAUNCH_TEST"\n',{mode:0o700});
  await launchBundledGame(game,home,{executable:'mock-game'});
  for(let i=0;i<100;i++){if(await fs.stat(output).catch(()=>null))break;await new Promise(r=>setTimeout(r,20));}
  const lines=(await fs.readFile(output,'utf8')).trim().split('\n');
  assert.deepEqual(lines,[path.join(game,'Studio-Content','fields'),path.join(game,'Studio-Content','Studio-NPCs.tsv'),path.join(game,'Studio-Content','Studio-Battles.tsv'),path.join(game,'Studio-Content','Studio-Doors.tsv'),path.join(game,'Studio-Content','Studio-Rooms.tsv'),path.join(home,'.pe-studio-live')]);
  await assert.rejects(()=>launchBundledGame(path.join(root,'missing'),home),/Bundled Game folder not found/);
  console.log('Bundled game launch and content discovery passed');
 }finally{delete process.env.STUDIO_LAUNCH_TEST;await fs.rm(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
