import assert from "node:assert/strict";
import {compileStory} from "./story.mjs";

const door={id:"d",kind:"Door",nativeDoor:true,nativeDestination:2,locked:true,events:[]};
const npc={id:"n",kind:"NPC",nativeDonor:"torres",events:[]};
const enemy={id:"e",kind:"Enemy",enemyId:"pack",events:[]};
const opening={kind:"Event",id:"intro",enter:true,events:[
  {op:"Decision",key:"ask",value:"Continue?",yes:"Enter",no:"Leave"},
  {op:"MoveNPC",value:"n",x:23,y:47},
  {op:"Sound",value:"bg"},
  {op:"Battle",value:"e",when:"ask/yes"},
  {op:"Unlock",value:"d",when:"ask/yes"}
]};
const link={kind:"Event",id:"next",events:[
  {op:"Say",value:"You made it.\nWelcome.",when:"ask/yes"},
  {op:"Go",value:"a"}
]};
const p={start:"a",sounds:[{id:"bg",loop:true}],enemies:[{id:"pack",nativePack:"Bird",reward:"Key"}],rooms:[
  {id:"a",nativeVirtual:451,independent:true,objects:[npc,door,enemy,opening],music:"bg"},
  {id:"b",nativeVirtual:452,independent:true,objects:[link],ambience:"bg"}
]};
const compile=()=>compileStory(p,(_,q)=>({x:q.x??1,z:q.y??2}));
const {script,clips}=compile();
assert.equal(clips.size,1);
assert.equal(compile().script,script);
const lines=script.trim().split("\n").slice(1).map(line=>line.split("\t"));
const op=what=>lines.find(l=>l[3]===what);
assert.equal(op("ask")[4],op("Say")[1]);
assert.equal(op("unlock")[4],op("door")[5]);
assert.deepEqual(op("walk").slice(4,7),["1","23","47"]);
assert.equal(op("battle")[6],op("reward")[5]);
assert.equal(op("go")[4],"2");
assert.equal(lines.filter(l=>l[3]==="Say").length,2);
assert.equal(op("ambient")[4],op("sound")[4]);
assert.equal(op("music")[4],op("sound")[4]);
link.events[0].when="missing/yes";
assert.throws(compile,/decision/);
link.events[0].when="";
npc.nativeDonor="";
assert.throws(compile,/native support/);
npc.nativeDonor="torres";
opening.events[0].yes="Invalid|answer";
assert.throws(compile,/vertical bar/);
opening.events[0].yes="Yes";
opening.events.push({op:"Sound",value:"missing"});
assert.throws(compile,/audio clip/);
console.log("Native story references, reward, shared audio and validation passed");
const original={rooms:[{name:"Hall",source:{map:2},objects:[
  {id:"visit",kind:"Event",enter:true,events:[{op:"Inventory",value:"9"}]}
]}],sounds:[]};
const disc=compileStory(original);
assert.match(disc.script,/2\t0\t0\tInventory\t9/);
const event=original.rooms[0].objects[0].events[0];
event.value="236";
assert.throws(()=>compileStory(original),/inventory item/);
event.op="MoveNPC";
assert.throws(()=>compileStory(original),/Choose a NPC/);
console.log("Disc map entry and inventory checks passed");
const map=original.rooms[0];
map.objects.push(npc,{...enemy,x:420,y:310});
original.enemies=[{id:"pack",nativePack:"Guard"}];
map.objects[0].events=[
  {op:"MoveNPC",value:"n",x:420,y:310},
  {op:"Focus",value:"e"},{op:"Fade",value:45},
  {op:"Battle",value:"e"}
];
const result=compileStory(original,null,(room,point,name,camera)=>{
  assert.equal(room,map);
  assert.equal(point.x,420);
  return camera?{x:-20,z:10}:{x:127,z:-300};
});
assert.match(result.script,/walk\t1\t127\t-300/);
assert.match(result.script,/focus\t65\t-20\t10/);
assert.match(result.script,/battle\t127\t-300\t\d+\tGuard/);
map.objects[0].events=[{op:"Cut",value:"1"},{op:"Cut",value:"0"}];
assert.throws(()=>compileStory(original),/Attach artwork/);
map.angles={1:"view"};
assert.match(compileStory(original).script,/cut\t1[\s\S]*cut\t0/);
