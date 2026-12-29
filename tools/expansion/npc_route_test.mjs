import {strict as assert} from 'node:assert';
import {advanceNpc} from './npc.mjs';
const npc={x:10,y:10,route:[{x:20,y:10},{x:20,y:20}],walkSpeed:100};
let state={x:10,y:10,index:0};
for(let i=0;i<34;i++)state=advanceNpc(npc,state,.01,()=>false);
assert(Math.hypot(state.x-10,state.y-10)<1,JSON.stringify(state));
state={x:10,y:10,index:0};
for(let i=0;i<10;i++)state=advanceNpc(npc,state,.1,(x)=>x>15);
assert(state.x<=15 && state.y===10,JSON.stringify(state));
console.log('NPC loop returns to start and respects obstacles');
import {walkPath} from './npc.mjs';
const mesh=[];
function tile(x,y){
 const a={x,y},b={x:x+100,y},c={x,y:y+100},d={x:x+100,y:y+100};
 mesh.push([a,b,c],[b,d,c]);
}
tile(0,0);tile(100,0);tile(0,100);tile(200,100);
function inside(t,x,y){
 return t.every((a,i)=>{
  const b=t[(i+1)%3];
  return (b.x-a.x)*(y-a.y)>=(b.y-a.y)*(x-a.x);
 });
}
const blocked=(x,y)=>!mesh.some(t=>inside(t,x,y));
const start={x:180,y:70};
assert(walkPath(mesh,start,{x:70,y:180},inside,blocked).length>1);
assert.equal(walkPath(mesh,start,{x:70,y:35},inside,blocked).length,1);
assert.deepEqual(walkPath(mesh,start,{x:220,y:120},inside,blocked),[]);
console.log("Editor path detour, shortcut and disconnected corner passed");
