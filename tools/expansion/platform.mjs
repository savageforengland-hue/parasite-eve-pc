import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import fs from 'node:fs';
globalThis.FileReader=class{async readAsArrayBuffer(b){this.result=await b.arrayBuffer();this.onloadend()}};
const scene=new T.Scene(),geom=new T.BoxGeometry(),mats=new Map();
function box(x,y,z,w,h,d,color,angle=0){
 if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.76}));
 const o=new T.Mesh(geom,mats.get(color));o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.y=angle;scene.add(o);return o;
}
const dark=0x202932,rust=0x91452c,steel=0x71838b,cream=0xffdd93,yellow=0xffad28;
box(0,-235,0,6500,50,6500,dark);
box(0,-100,0,2340,180,5400,0x475052);
for(let i=-5;i<=5;i++)for(let j=-10;j<=10;j++){
 const m=[0x7a7970,0x878277,0x837f78,0x918c80][(i*37+j*13+400)%4];
 box(i*200,-7,j*250,197,14,247,m);
 if(i%3===0)for(const s of [-1,1])box(i*200+s*81,1,j*250-105,8,2,8,dark);
}
for(const s of [-1,1]){
 box(s*1135,-10,0,70,22,5250,yellow);
 for(let j=-26;j<=26;j++){
  box(s*1135,2,j*100,62,2,30,dark,.35);
  box(s*1560,-188,j*100,700,42,48,0x513e35);
 }
 for(const k of [1380,1740])box(s*k,-142,0,34,62,5400,steel);
 for(let j=-2;j<=2;j++){
  const x=s*968,z=j*980-310;
  for(const [y,w,h,c] of [[20,130,40,dark],[55,112,30,steel],[281,76,430,0x246367],[142,82,28,cream],[465,96,34,rust],[498,130,34,dark]])
   box(x,y,z,w,h,w,c);
  for(const a of [-1,1])box(x+a*38,260,z,8,372,93,0x23474a);
  box(x,390,z,86,64,84,dark);box(x-s*45,390,z,8,42,64,cream);
 }
}
for(let i=-9;i<10;i++)box(-480,-1,i*130,38,4,82,cream);
for(const [x,z] of [[-730,-260],[-715,-510],[820,-1120],[-180,-930]]){
 box(x,93,z,206,186,200,0x845437);
 for(let j=-2;j<=2;j++)box(x+j*38,95,z,35,193,203,0xad8053);
 for(const a of [-1,1]){
  box(x+a*72,97,z,17,200,211,dark);
  box(x,97+a*80,z,214,18,214,0x644735);
 }
}
for(let i=0;i<10;i++)box(0,12+i*24,-1340-i*72,1040,24+i*48,72,steel);
for(const x of [-565,565])box(x,160,-1690,82,480,860,0x324751);
for(let i=0;i<4;i++){
 box(-790,12,360+i*76,148,24,64,dark);
 for(let j=0;j<7;j++)box(-850+j*20,25,360+i*76,7,4,62,steel);
}
fs.writeFileSync('Exchange.glb',Buffer.from(await new GLTFExporter().parseAsync(scene,{binary:true})));
