import fs from 'node:fs';
import {unzipSync,zipSync} from 'fflate';
import {rig,poseMatrices,sample,bakeTimelines} from './timeline.mjs';
import {legs,contact,autoMap} from './legs.mjs';
import {terrain} from './views.mjs';
import assert from 'node:assert/strict';
const project=JSON.parse(fs.readFileSync(process.argv[2]));
const rigs=[],files={};
for(const [index,e] of project.enemies.entries()){
 const pack=unzipSync(Buffer.from(e.packZip.split(',')[1],'base64'));
 const r=rig(pack,0),ls=legs(r),t=e.script[0].timeline;
 rigs.push(r);
 assert.equal(ls.length,index?6:2);
 t.locks=ls.map(l=>({hip:l.hip,start:0,end:t.frames-1,height:0}));
 const ref=poseMatrices(r,sample(r,{...t,locks:null},0));
 let drift=0,gap=0;
 for(let f=0;f<t.frames;f++){
  const frame=sample(r,t,f),world=poseMatrices(r,frame);
  for(const l of ls){
   const a=contact(l,r,ref),b=contact(l,r,world);
   drift=Math.max(drift,Math.hypot(a.x-b.x,a.z-b.z));
   gap=Math.max(gap,Math.abs(b.y));
  }
 }
 console.log(e.name,ls.map(l=>l.path),drift,gap);
 assert.ok(drift<.5&&gap<.5);
 const raised=structuredClone(t);
 raised.locks[0].height=12;
 for(let f=0;f<t.frames;f++){
   const world=poseMatrices(r,sample(r,raised,f));
   for(const [i,l] of ls.entries())assert.ok(Math.abs(contact(l,r,world).y+(i?0:12))<.5);
 }
 const partial=structuredClone(t);
 partial.locks.forEach(l=>l.start=5);
 assert.deepEqual(sample(r,partial,4),sample(r,{...t,locks:null},4));
 bakeTimelines(pack,e.script);
 const baked=pack['anims/studio0.bin'];
 for(let f=0;f<t.frames;f++)assert.deepEqual(sample(r,t,f),new Int16Array(baked.buffer,baked.byteOffset+12+2*r.stride*f,r.stride));
 for(const [k,v] of Object.entries(pack))files['foes/E00'+index+'/'+k]=v;
}
assert.deepEqual(autoMap(rigs[1],rigs[0]),[0,12,14,12,14,12,14,11,13,11,13,11,13]);
assert.equal(autoMap(rigs[0],rigs[1])[5],-1);
if(process.argv[4]){
 const buf=fs.readFileSync(process.argv[4]);
 const heights=await terrain(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),[{x:0,z:0},{x:-730,z:260}],0,0,0);
 console.log('GLB samples',heights);assert.equal(heights[0],0);assert.ok(heights[1]>150);
}
if(process.argv[3]){
 const content=unzipSync(fs.readFileSync(process.argv[3]));
 fs.writeFileSync('Exchange-IK-Content.zip',zipSync({...content,...files}));
 fs.writeFileSync('Exchange-IK.json',JSON.stringify(project));
}
for(const [i,r] of rigs.entries()){
 const t=structuredClone(project.enemies[i].script[0].timeline),a=t.locks[0];
 a.end=9;t.locks.push({...a,start:21,end:35,height:8});
 const second=legs(r).find(l=>l.hip===a.hip);
 const middle=sample(r,t,15);
 const free=sample(r,{...t,locks:t.locks.filter(l=>l.hip!==a.hip)},15);
 assert.deepEqual(middle,free);
 const on=contact(second,r,poseMatrices(r,sample(r,t,27)));
 assert.ok(Math.abs(on.y+8)<.5);
 t.locks.at(-1).start=9;
 assert.throws(()=>sample(r,t,9),/interval/);
}
console.log('Separate contacts, release and overlap rejection passed');
