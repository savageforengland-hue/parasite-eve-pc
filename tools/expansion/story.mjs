export const storyRoom=r=>r.independent||r.source?.map||r.nativeSource?.map||r.nativeVirtual;
export const simpleStory=o=>o.events.every(e=>!e.when&&["Require","Flag","Give","Take"].includes(e.op));
export function legacyNames(p){
  return [...new Set(p.rooms.flatMap(r=>r.objects)
    .filter(o=>((o.kind==="Door"&&o.nativeDoor)||(o.kind==="NPC"&&o.nativeDonor))&&simpleStory(o))
    .flatMap(o=>o.events.map(e=>e.value)))].sort();
}
// A bounded instruction stream. Only numeric asset IDs cross the file boundary.
export function compileStory(project,world,projectDisc){
  const rows=[], keys=new Map(), clips=new Map();
  const legacy=legacyNames(project);
  const objects=project.rooms.flatMap(r=>r.objects);
  const npcs=objects.filter(o=>o.kind==="NPC"&&o.nativeDonor);
  const doors=objects.filter(o=>o.kind==="Door"&&o.nativeDoor);
  const decisions=new Set(project.rooms.filter(storyRoom).flatMap(r=>r.objects).flatMap(o=>o.events.filter(e=>e.op==="Decision").map(e=>e.key)));
  const slot=name=>{
    if(name.startsWith("item/")&&legacy.includes(name.slice(5)))return 129+legacy.indexOf(name.slice(5));
    if(!keys.has(name))keys.set(name,keys.size+1);
    if(keys.size>128)throw Error("Native story needs more than 128 saved values.");
    return keys.get(name);
  };
  for(const room of project.rooms.filter(storyRoom)){
    const number=room.nativeVirtual||room.source?.map||room.nativeSource?.map;
    let label=room.name,condition=0,answer=0;
    const fail=reason=>{throw Error(label+" • "+reason)};
    function text(value,max=256){
      if(typeof value!=="string"||!value.trim()||value.length>max||/[^ -~]|[|]/.test(value))
        fail("Use 1–"+max+" plain English characters without a vertical bar.");
      return value;
    }
    function emit(op,a=0,b=0,c=0,line="-"){
      if(![number,a,b,c].every(v=>Number.isInteger(v)&&Math.abs(v)<=32767))fail("Invalid "+op+" coordinates or value.");
      rows.push([number,condition,answer,op,a,b,c,line].join("\t"));
      if(rows.length>2048)fail("Native story limit is 2048 instructions.");
    }
    function position(t,name,camera=false){
      if(room.independent)return world(room,t,name);
      if(!camera&&Number.isInteger(t.nativeX)&&Number.isInteger(t.nativeZ))
        return {x:t.nativeX,z:t.nativeZ};
      if(!projectDisc||!Number.isFinite(t.x)||!Number.isFinite(t.y))
        fail("Choose a position on the original scene for "+name+".");
      return projectDisc(room,t,name,camera);
    }
    function clip(op,id){
      const track=project.sounds.find(x=>x.id===id);
      if(!track)fail("Choose an audio clip.");
      if(!clips.has(track))clips.set(track,clips.size+1);
      if(clips.size>128)fail("Use at most 128 recordings.");
      emit(op,clips.get(track),+!!track.loop);
    }
    const find=(id,kind)=>{
      const o=room.objects.find(x=>x.id===id&&(!kind||x.kind===kind));
      if(!o)fail("Choose a "+(kind||"target")+" in this room.");
      return o;
    };
    const index=(list,o)=>{
      const i=list.indexOf(o);
      if(i<0)fail("Enable native support on "+o.name+".");
      return i+1;
    };
    if(room.music)clip("music",room.music);
    if(room.ambience&&room.ambience!==room.music)clip("ambient",room.ambience);
    for(const o of room.objects){
      label=room.name+" / "+o.name;
      if((o.nativeDonor||o.nativeDoor)&&simpleStory(o)&&!o.locked)continue;
      if(!room.independent&&!(o.kind==="Event"&&o.enter)&&!o.nativeDoor&&!o.nativeDonor)continue;
      if(o.kind==="Wall"||(!o.events.length&&!o.locked&&o.kind!=="Item"))continue;
      if(o.kind==="Event"&&o.enter)emit("entry",slot("entry/"+o.id));
      else if(o.kind==="NPC"){
        if(o.choiceEnabled)fail("Use either the native NPC prompt or visual events on this actor.");
        emit("npc",index(npcs,o));
      }else if(o.kind==="Door")emit("door",index(doors,o),o.locked?slot("door/"+o.id):0);
      else{
        const q=world(room,o,o.name);
        emit("area",q.x,q.z,["Item","Enemy"].includes(o.kind)?slot("done/"+o.id):0);
      }
      function battle(target){
        const enemy=project.enemies.find(x=>x.id===target.enemyId);
        if(!enemy?.nativePack)fail("Link "+target.name+" to an imported enemy pack.");
        const q=position(target,target.name);
        emit("battle",q.x,q.z,slot("done/"+target.id),text(enemy.nativePack,31));
        const reward=enemy.reward??target.reward;
        if(reward)emit("reward",slot("item/"+text(reward)),slot("done/"+target.id));
      }
      for(const e of o.events){
        const v=e.value;
        if(e.when){
          const [k,branch]=e.when.split("/");
          if(!decisions.has(k)||!["yes","no"].includes(branch))fail("Repair the missing decision.");
          condition=slot("choice/"+k);answer=branch==="yes"?1:2;
        }
        switch(e.op){
          case "Inventory":{
            const id=Number(v);
            if(!Number.isInteger(id)||id<1||id>235)fail("Choose an inventory item.");
            emit("Inventory",id);break;
          }
          case "Choice":emit("ask",0,0,0,text(v,26)+"|Yes|No");break;
          case "Decision":
            if(!e.key||e.yes===e.no)fail("Choose two different answers.");
            emit("ask",slot("choice/"+e.key),0,0,[text(v,26),text(e.yes,12),text(e.no,12)].join("|"));break;
          case "Say":
            for(const line of String(v||"").split(/\r?\n/))emit("Say",0,0,0,text(line));
            break;
          case "End":emit(e.op,0,0,0,text(v));break;
          case "Give":case "Take":case "Flag":case "Require":emit(e.op,slot("item/"+text(v)));break;
          case "Sound":clip("sound",v);break;
          case "Unlock":emit("unlock",slot("door/"+find(v,"Door").id));index(doors,find(v,"Door"));break;
          case "Go":{
            const dest=project.rooms.find(x=>x.id===v);
            const map=dest?.nativeVirtual||dest?.source?.map;
            if(!map||map===number)fail("Choose another native room.");
            emit("go",map);break;
          }
          case "Battle":battle(find(v,"Enemy"));break;
          case "Heal":case "Wait":case "Fade":{
            const n=e.op==="Wait"?Math.round(30*v):Number(v);
            if(n<0||(e.op==="Fade"&&n>100))fail("Check "+e.op);
            emit(e.op,n);break;
          }
          case "Cut":{
            const view=Number(v);
            if(!Number.isInteger(view)||view<0||view>3||(view&&!room.angles?.[view]))
              fail("Attach artwork to the selected camera view.");
            emit("cut",view);break;
          }
          case "Focus":{
            const t=v?find(v):null;
            if(t&&!room.independent){
              const q=position(t,t.name,true);
              emit("focus",65,q.x,q.z);break;
            }
            emit("focus",t?65:0,t?Math.round((480-t.x)*.65/3):0,t?Math.round((270-t.y)*.65*224/540):0);break;
          }
          case "Walk":case "MoveNPC":{
            const npc=e.op==="MoveNPC"?index(npcs,find(v,"NPC")):0;
            const q=position(npc?e:find(v),"movement destination");
            emit("walk",npc,q.x,q.z);break;
          }
          default:fail("Unsupported command "+e.op);
        }
        condition=answer=0;
      }
      if(o.kind==="NPC"&&o.dialogue)emit("Say",0,0,0,text(o.dialogue));
      if(o.kind==="Door")emit("go",o.nativeDestination);
      if(o.kind==="Enemy")battle(o);
      if(o.kind==="Item"){emit("Give",slot("item/"+text(o.name)));emit("Say",0,0,0,text("Collected "+o.name));}
      emit("stop");
    }
  }
  let hash=2166136261;
  for(const ch of JSON.stringify([project.start,legacy,...keys.keys()]))hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  return {clips,script:rows.length?["STUDIO1 "+((hash>>>0)||1),...rows,""].join("\n"):""};
}
