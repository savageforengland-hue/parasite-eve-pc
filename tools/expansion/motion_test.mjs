import assert from 'node:assert/strict';
import {motionLayer,sample} from './timeline.mjs';
import {Vector3} from 'three';
function skeleton(n,length){
  return {frames:3,stride:3*(n+1),info:{name:'Test'},source:()=>0,
    bones:Array.from({length:n},(_,i)=>({parent:i-1,rest:new Vector3(0,i*length,0)}))};
}
const target=skeleton(3,10),donor=skeleton(2,10);
donor.source=(frame,k)=>k===0?frame*4:k===6?1024:0;
const layer=motionLayer(target,donor);
assert.deepEqual(layer.map,[0,1,-1]);
Object.assign(layer,{map:[0,-1,1],weight:50,travel:true});
const t={frames:5,layer,keys:[]};
assert.equal(sample(target,t,0)[9],0);
assert.equal(sample(target,t,4)[9],0);
const mid=sample(target,t,2);
assert.equal(mid[6],0);
assert.equal(mid[9],512);
assert.equal(mid[0],4);
t.keys.push({bone:2,frame:2,xyz:[45,0,0]});
assert.equal(sample(target,t,2)[9],1024);
layer.weight=0;
assert.equal(sample(target,t,2)[9],512);
console.log('Motion mapping, masks, scaling, blend, fades and keys passed');
const xRig=skeleton(2,10),zRig=skeleton(2,10);
xRig.bones[1].offset=new Vector3(10,0,0);
zRig.bones[1].offset=new Vector3(0,0,10);
xRig.source=(_,k)=>k===6?512:0;
const aligned=motionLayer(zRig,xRig);
aligned.weight=100;
assert.equal(sample(zRig,{frames:3,keys:[],layer:aligned},1)[8],512);
aligned.align=false;
assert.equal(sample(zRig,{frames:3,keys:[],layer:aligned},1)[6],512);
const sole=skeleton(1,1);
sole.bones[0].offset=new Vector3();
sole.vertices=[{point:new Vector3(0,17,0),first:0,second:255}];
assert.equal(sample(sole,{frames:3,keys:[],ground:true},1)[1],-17);
console.log('Perpendicular joint axes and ground correction passed');
const {autoMap}=await import('./legs.mjs');
function branchRig(points){
 return {bones:points.map(([parent,x,y,z])=>({parent,rest:new Vector3(x,y,z)}))};
}
const branches=branchRig([[-1,0,0,0],[0,3,0,0],[0,-3,0,0],[0,0,0,4],[3,0,0,8]]);
const swapped=branchRig([[-1,0,0,0],[0,0,0,4],[0,-3,0,0],[1,0,0,8],[0,3,0,0]]);
assert.deepEqual(autoMap(branches,swapped),[0,4,2,1,3]);
const helper=branchRig([[-1,0,0,0],[0,0,0,0],[1,3,0,0],[1,-3,0,0],[1,0,0,4],[4,0,0,8]]);
assert.deepEqual(autoMap(branches,helper),[0,2,3,4,5]);
console.log('Reordered branches and inserted helper passed');
