import assert from 'node:assert/strict';
import {unprojectGround} from './disc.js';
// M002 camera values are from the user's local disc and are only numerical test data.
const scene={width:320,height:219,camera:{projection:307,rotation:[4096,10,0,-7,2932,-2861,-7,2861,2932].map(x=>x/4096),translation:[-18,-3531,6324]}};
function project(x,y,z) {
 const {rotation:m,translation:t,projection:f}=scene.camera;
 const c=[0,1,2].map(k=>t[k]+m[k*3]*x+m[k*3+1]*y+m[k*3+2]*z);
 const scale=Math.min(960/scene.width,540/scene.height);
 return [480+(f*c[0]/c[2])*scale,270+(f*c[1]/c[2])*scale];
}
for(const [x,z] of [[-127,-5377],[1068,-5252],[-600,-5300]]) {
 const [sx,sy]=project(x,0,z);assert.deepEqual(unprojectGround(scene,sx,sy,0),{x,z});
}
for(const [x,y,z] of [[-300,-100,-5300],[200,100,-5000]]) {
 const [sx,sy]=project(x,y,z);assert.deepEqual(unprojectGround(scene,sx,sy,y),{x,z});
}
assert.equal(unprojectGround(scene,-1,0,0),null);
assert.equal(unprojectGround({...scene,camera:{...scene.camera,projection:0}},480,270,0),null);
assert.equal(unprojectGround(scene,480,270,Infinity),null);
console.log('Ground unprojection round trips real disc camera points');
