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
