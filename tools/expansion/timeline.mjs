import {legs,autoMap,plant,contact,bindTwists} from './legs.mjs';
import {terrain} from './views.mjs';
// Timeline values are corrections in local degrees or model units.
// Preview and export share the same quantized samples.
import {Quaternion,Euler,Matrix4,Vector3} from 'three';
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const tag=b=>String.fromCharCode(...b.subarray(0,4));
const check=(ok,m)=>{if(!ok)throw Error(m)};
export function rig(files,slot){
  const info=JSON.parse(new TextDecoder().decode(files['enemy.json']));
  const attack=info.attacks[slot], clip=files[info.anims[attack?.anim]];
  const bytes=files['model.bin'],m=view(bytes);
  check(clip && tag(clip)==='PEEA' && tag(bytes)==='PEEM','Choose an existing native attack slot.');
  const a=view(clip),u=(v,p)=>v.getUint16(p,true),s=(v,p)=>v.getInt16(p,true);
  const count=u(m,6),nv=u(m,8),nt=u(m,10),frames=u(a,8),stride=3*(count+1);
  check(count>0 && count<=32 && nv<=4096 && nt<=5120 && frames>0 && u(a,6)===count &&
    12+2*frames*stride<=clip.length && 20+8*(count+nv)+16*nt<=bytes.length,'Invalid native skeleton or clip.');
  const bones=[],vertices=[],faces=[];
  const vec=p=>new Vector3(s(m,p),s(m,p+2),s(m,p+4));
  let p=20;
  for(let i=0;i<count;i++,p+=8){
    const parent=s(m,p),offset=vec(p+2);
    check(i?parent>=0 && parent<i:parent===-1,'Invalid bone hierarchy.');
    const rest=offset.clone();if(i)rest.add(bones[parent].rest);
    bones.push({parent,offset,rest});
  }
  for(let i=0;i<nv;i++,p+=8){
    const first=bytes[p+6],second=bytes[p+7];
    check(first<count && (second===255 || second<count),'Invalid vertex weights.');
    vertices.push({point:vec(p),first,second});
  }
  for(let i=0;i<nt;i++,p+=16){
    const face=[u(m,p),u(m,p+2),u(m,p+4)];
    check(face.every(x=>x<nv),'Invalid mesh face.');
    faces.push(face);
  }
  const source=(frame,k)=>s(a,12+2*(frame*stride+k));
  return {info,attack,bones,vertices,faces,source,stride,frames};
}
function rigKey(r){
  return JSON.stringify(r.bones.map(b=>[b.parent,...b.rest.toArray()]));
}
export function motionLayer(target,donor,profiles=[]){
  const pair=rigKey(target)+'/'+rigKey(donor);
  const saved=profiles.find(l=>l?.pair===pair);
  const map=saved?[...saved.map]:autoMap(target,donor);
  const frames=Math.min(600,Math.max(2,donor.frames));
  const size=r=>Math.max(1,...r.bones.map(b=>b.rest.length()));
  const rows=Array.from({length:frames},(_,f)=>Array.from(sample(donor,{frames,keys:[]},f)));
  return {name:donor.info.name,rows,weight:65,fade:15,travel:false,scale:size(target)/size(donor),
    align:true,axes:donor.bones.map(b=>b.offset?.toArray()||[0,0,0]),
    pair,twist:saved?[...saved.twist]:bindTwists(target,donor,map),
    parents:donor.bones.map(b=>b.parent),
    map};
}
function validateLayer(r,l){
  const n=l.parents?.length;
  if(l.align)check(Array.isArray(l.axes)&&l.axes.length===n&&l.axes.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))&&
    Array.isArray(l.twist)&&l.twist.length===r.bones.length&&l.twist.every(v=>Number.isFinite(v)&&Math.abs(v)<=180),'Invalid joint alignment.');
  check(Array.isArray(l.parents)&&n>0&&n<=32&&Array.isArray(l.map)&&l.map.length===r.bones.length&&
    l.map.every(i=>Number.isInteger(i)&&i>=-1&&i<n)&&Array.isArray(l.rows)&&l.rows.length>=2&&l.rows.length<=600&&
    l.rows.every(row=>Array.isArray(row)&&row.length===3*n+3&&row.every(x=>Number.isInteger(x)&&Math.abs(x)<=32768))&&
    Number.isFinite(l.scale)&&l.scale>0&&Number.isFinite(l.weight)&&l.weight>=0&&l.weight<=100&&
    Number.isFinite(l.fade)&&l.fade>=0&&l.fade<=50,'Invalid motion layer. Import the source again.');
}
function mixLayer(out,l,u,r){
  const edge=l.fade?Math.min(1,Math.min(u,1-u)*100/l.fade):1;
  const w=l.weight/100*edge*edge*(3-2*edge);
  if(!w)return;
  const pos=u*(l.rows.length-1),i=Math.floor(pos),a=l.rows[i],b=l.rows[i+1]||a;
  const unit=Math.PI/2048,e=new Euler();
  const q=(v,k)=>new Quaternion().setFromEuler(e.set(v[k]*unit,v[k+1]*unit,v[k+2]*unit,'XYZ'));
  l.map.forEach((src,dst)=>{
    if(src<0)return;
    const k=3+3*dst,j=3+3*src;
    const donor=q(a,j).slerp(q(b,j),pos-i);
    if(l.align && dst && src && r.bones[dst].offset){
      const a=new Vector3().fromArray(l.axes[src]).normalize(),b=r.bones[dst].offset.clone().normalize();
      if(a.lengthSq() && b.lengthSq()){
        const basis=new Quaternion().setFromUnitVectors(a,b);
        basis.premultiply(new Quaternion().setFromAxisAngle(b,l.twist[dst]*Math.PI/180));
        donor.premultiply(basis).multiply(basis.clone().invert());
      }
    }
    e.setFromQuaternion(q(out,k).slerp(donor,w),'XYZ');
    [e.x,e.y,e.z].forEach((v,d)=>out[k+d]=Math.round(v/unit));
  });
  if(l.travel)for(let k=0;k<3;k++){
    const delta=(a[k]+(b[k]-a[k])*(pos-i)-l.rows[0][k])*l.scale;
    out[k]=Math.max(-32768,Math.min(32767,Math.round(out[k]+w*delta)));
  }
}
export function sample(r,t,f){
  const result=new Int16Array(r.stride);
  const at=f*(r.frames-1)/(t.frames-1),i=Math.floor(at),next=Math.min(i+1,r.frames-1);
  for(let k=0;k<result.length;k++){
    const start=r.source(i,k),diff=r.source(next,k)-start;
    result[k]=Math.round(start+(at-i)*(k<3?diff:diff-4096*Math.round(diff/4096)));
  }
  if(t.layer)mixLayer(result,t.layer,f/(t.frames-1),r);
  for(let bone=-1;bone<r.bones.length;bone++){
    let left={frame:0,xyz:[0,0,0]},right={frame:t.frames-1,xyz:[0,0,0]};
    for(const key of t.keys){
      if(key.bone!==bone)continue;
      if(key.frame<=f && key.frame>=left.frame)left=key;
      if(key.frame>=f && key.frame<=right.frame)right=key;
    }
    let mix=(f-left.frame)/(right.frame-left.frame||1);
    if(t.smooth)mix=mix*mix*(3-2*mix);
    for(let axis=0;axis<3;axis++){
      const a=left.xyz[axis],v=a+(right.xyz[axis]-a)*mix,k=(bone+1)*3+axis;
      result[k]=Math.max(-32768,Math.min(32767,result[k]+Math.round(v*(bone<0?1:4096/360))));
    }
  }
  if(t.ground){
    const world=poseMatrices(r,result),point=new Vector3();
    let floor=-Infinity;
    const y=(v,i)=>point.copy(v).sub(r.bones[i].rest).applyMatrix4(world[i]).y;
    for(const {point:v,first,second} of r.vertices){
      const h=y(v,first);
      floor=Math.max(floor,second===255?h:(h+y(v,second))/2);
    }
    check(Number.isFinite(floor),'Grounding requires a mesh.');
    result[1]=Math.max(-32768,Math.min(32767,result[1]-Math.round(floor)));
  }
  if(t.locks?.length){
    if(!Array.isArray(t.locks)||t.locks.length>512||
       t.locks.some((a,i)=>t.locks.some((b,j)=>j<i&&a.hip===b.hip&&a.start<=b.end&&b.start<=a.end))||
       t.locks.some(l=>l.end>=t.frames))throw Error('Check the foot lock intervals.');
    const refs=new Map();
    plant(r,result,t.locks,f,poseMatrices,i=>{
      if(!refs.has(i))refs.set(i,poseMatrices(r,sample(r,{...t,locks:null},i)));
      return refs.get(i);
    });
  }
  return result;
}
export function bakeTimelines(files,actions){
  const used=new Set();
  for(const action of actions){
    if(action.op!=='Attack'||!action.timeline)continue;
    const t=action.timeline,slot=action.nativeIndex,r=rig(files,slot);
    if(t.layer)validateLayer(r,t.layer);
    check(!used.has(slot),'Use one timeline per native attack slot.');
    used.add(slot);
    check(Number.isInteger(t.frames)&&t.frames>=3&&t.frames<=600&&Number.isInteger(t.hit)&&t.hit>0&&t.hit<t.frames-1,
      'Choose 3–600 frames and place impact between the first and last frames.');
    check(Array.isArray(t.keys)&&t.keys.length<=2048,'Maximum 2048 keys per clip.');
    const keys=new Set();
    for(const k of t.keys){
      const id=k.bone+':'+k.frame;
      check(!keys.has(id)&&Number.isInteger(k.bone)&&k.bone>=-1&&k.bone<r.bones.length&&
        Number.isInteger(k.frame)&&k.frame>=0&&k.frame<t.frames&&Array.isArray(k.xyz)&&k.xyz.length===3&&
        k.xyz.every(x=>Number.isFinite(x)&&Math.abs(x)<=(k.bone<0?4000:720)),'Invalid or duplicate pose key.');
      keys.add(id);
    }
    const data=new Uint8Array(12+2*r.stride*t.frames),v=view(data);
    data.set([80,69,69,65,1,0]);v.setUint16(6,r.bones.length,true);v.setUint16(8,t.frames,true);
    for(let i=0;i<t.frames;i++)sample(r,t,i).forEach((x,k)=>v.setInt16(12+2*(i*r.stride+k),x,true));
    let name='studio'+slot;
    while(Object.hasOwn(r.info.anims,name)||files['anims/'+name+'.bin'])name+='x';
    check(Object.keys(r.info.anims).length<16 && name.length<24,'No free animation slot. This pack supports 16 clips.');
    const path='anims/'+name+'.bin';
    r.attack.hit=t.hit;r.attack.anim=name;r.info.anims[name]=path;
    files[path]=data;
    files['enemy.json']=new TextEncoder().encode(JSON.stringify(r.info));
  }
}
export function poseMatrices(r,frame){
  const world=[],angles=new Euler();
  const rad=2*Math.PI/4096;
  r.bones.forEach(({parent,offset},i)=>{
    const at=3+3*i,m=new Matrix4().makeRotationFromEuler(angles.set(frame[at]*rad,frame[at+1]*rad,frame[at+2]*rad,'XYZ'));
    if(i)m.setPosition(offset).premultiply(world[parent]);
    else m.setPosition(frame[0],frame[1],frame[2]);
    world.push(m);
  });
  return world;
}
function draw(canvas,r,frame,selected,yaw){
  const ctx=canvas.getContext('2d'),world=poseMatrices(r,frame);
  const origin=world.map(m=>new Vector3().setFromMatrixPosition(m));
  const scale=280/r.height,c=Math.cos(yaw),s=Math.sin(yaw);
  const project=({x,y,z})=>[canvas.width/2+(c*x+s*z)*scale,320+y*scale,c*z-s*x];
  const apply=(point,i)=>point.clone().sub(r.bones[i].rest).applyMatrix4(world[i]);
  const points=r.vertices.map(({point,first,second})=>{
    const v=apply(point,first);
    return project(second===255?v:v.lerp(apply(point,second),.5));
  });
  ctx.fillStyle='#161917';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.beginPath();ctx.moveTo(0,320);ctx.lineTo(canvas.width,320);ctx.strokeStyle='#51483c';ctx.stroke();
  const faces=r.faces.map(([i,j,k])=>[points[i],points[j],points[k],points[i][2]+points[j][2]+points[k][2]]);
  faces.sort((a,b)=>a[3]-b[3]);
  for(const [a,b,d] of faces){
    const normal=new Vector3().fromArray(b).sub(new Vector3().fromArray(a)).cross(new Vector3().fromArray(d).sub(new Vector3().fromArray(a))).normalize();
    ctx.fillStyle='hsl(155 10% '+(26+48*Math.abs(.75*normal.y-.55*normal.z))+'%)';
    ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(d[0],d[1]);ctx.fill();
  }
  origin.forEach((v,i)=>{
    const [x,y]=project(v),p=r.bones[i].parent;
    if(p>=0){const [px,py]=project(origin[p]);ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(x,y);ctx.strokeStyle='#e5bf83';ctx.stroke();}
    ctx.fillStyle=i===selected?'#ff6448':'#ffefd3';ctx.beginPath();ctx.arc(x,y,i===selected?6:2,0,Math.PI*2);ctx.fill();
  });
}
export function openTimeline(files,action,commit,donors=[],profiles=[]){
  const r=rig(files,action.nativeIndex),fps=r.info.fps||30;
  r.height=Math.max(1,...r.vertices.map(v=>-v.point.y));
  const frames=Math.min(600,Math.max(3,r.frames));
  const t=structuredClone(action.timeline||{frames,hit:Math.min(frames-2,Math.max(1,r.attack.hit||Math.floor(frames/2))),smooth:true,keys:[]});
  const dialog=document.createElement('dialog');
  dialog.style.cssText='width:min(910px,94vw);max-height:92vh;background:#222421;border:1px solid #766554;border-radius:4px;padding:20px;color:#ede6da';
  dialog.innerHTML='<h2>Attack timeline</h2><div style="display:grid;grid-template-columns:minmax(300px,1fr) 248px;gap:20px"><section><canvas width="600" height="355" style="width:100%"></canvas><div class="row"><button id="playMotion">Play</button><output></output></div><input aria-label="Frame" type="range" min="0" value="0" style="width:100%;accent-color:#df866c"><div id="keys" class="row" style="flex-wrap:wrap;max-height:84px;overflow:auto"></div></section><section><label>Track<select></select></label><div class="row" id="axes"></div><p>Offsets from the pack clip. Change a value to add a key.</p><button id="removeKey">Delete key</button><label>Clip length in frames<input type="number" min="3" max="600"></label><button id="impact">Set impact here</button><label><input type="checkbox"> Ease between keys</label><label><input id="ground" type="checkbox"> Keep lowest contact on floor</label><label>View angle<input type="range" min="-180" max="180" value="25"></label></section></div><p id="message" style="color:#ffa488"></p><div class="row"><button id="apply" class="primary">Save timeline</button><button id="cancel">Cancel</button></div>';
  document.body.append(dialog);
  const get=s=>dialog.querySelector(s),bar=get('[aria-label=Frame]'),length=get('input[type=number]'),smooth=get('input[type=checkbox]'),angle=get('section:last-child input[type=range]'),track=get('select');
  get('h2').textContent=r.info.name+'   /   Attack '+action.nativeIndex;
  track.add(new Option('Root travel · units','-1'));
  r.bones.forEach(({parent},i)=>track.add(new Option('Bone '+i+(i?'   ·   parent '+parent:'   ·   root'),i)));
  track.value=String(action.bone??0);if(track.selectedIndex<0)track.value='0';
  let timer=null;
  const stop=()=>{clearInterval(timer);timer=null;get('#playMotion').textContent='Play'};
  const current=()=>t.keys.find(k=>k.bone===+track.value && k.frame===+bar.value);
  const axes=['X','Y','Z'].map((label,i)=>{
    const box=document.createElement('label'),input=document.createElement('input');
    box.textContent=label;box.style.flex='1';box.style.minWidth='0';
    input.type='number';input.style.width='100%';box.append(input);get('#axes').append(box);
    input.onchange=()=>{
      stop();
      const max=+track.value<0?4000:720;
      input.value=Math.max(-max,Math.min(max,+input.value||0));
      const key=current()||{frame:+bar.value,bone:+track.value,xyz:axes.map(x=>+x.value)};
      if(!current())t.keys.push(key);
      key.xyz[i]=+input.value;refresh();
    };
    return input;
  });
  length.value=t.frames;smooth.checked=t.smooth;
  function refresh(){
    bar.max=t.frames-1;
    const f=+bar.value,b=+track.value,pose=sample(r,t,f);
    const base=sample(r,{...t,keys:[]},f);
    axes.forEach((a,j)=>{
      const idx=(b+1)*3+j;
      a.value=current()?.xyz[j]??Math.round((pose[idx]-base[idx])*(b<0?1:360/4096));
    });
    get('output').textContent='Frame '+f+' / '+(t.frames-1)+'   ·   Hit '+t.hit+'   ·   '+fps+' fps';
    get('#removeKey').disabled=!current();
    get('#keys').replaceChildren();
    for(const key of t.keys.filter(k=>k.bone===b).sort((a,b)=>a.frame-b.frame)){
      const button=document.createElement('button');button.textContent='◆ '+key.frame;
      if(key.frame===f)button.className='active';
      button.onclick=()=>{stop();bar.value=key.frame;refresh()};get('#keys').append(button);
    }
    get('#message').textContent=t.keys.length+' keys across '+new Set(t.keys.map(k=>k.bone)).size+' tracks. Bone rotations use degrees. Impact applies to this slot.';
    draw(get('canvas'),r,pose,b,+angle.value*Math.PI/180);
  }
  bar.oninput=track.onchange=angle.oninput=()=>{stop();refresh()};
  get('#ground').checked=!!t.ground;
  get('#ground').onchange=()=>{t.ground=get('#ground').checked;refresh()};
  smooth.onchange=()=>{t.smooth=smooth.checked;refresh()};
  get('#removeKey').onclick=()=>{t.keys=t.keys.filter(k=>k!==current());refresh()};
  get('#impact').onclick=()=>{stop();t.hit=Math.max(1,Math.min(t.frames-2,+bar.value));refresh()};
  length.onchange=()=>{
    stop();
    t.frames=Math.min(600,Math.max(3,...t.keys.map(k=>k.frame+1),Math.round(+length.value||3)));
    if(t.locks)t.locks=t.locks.filter(l=>l.start<t.frames);
    for(const lock of t.locks||[]){
      lock.end=Math.min(lock.end,t.frames-1);lock.start=Math.min(lock.start,lock.end);
    }
    footUI();
    length.value=t.frames;t.hit=Math.min(t.hit,t.frames-2);refresh();
  };
  get('#playMotion').onclick=()=>{
    if(timer)return stop();
    get('#playMotion').textContent='Pause';
    timer=setInterval(()=>{bar.value=(+bar.value+1)%t.frames;refresh()},1000/fps);
  };
  get('#apply').onclick=()=>{
    try{bakeTimelines({...files},[{...action,timeline:t}]);commit(t);dialog.close()}
    catch(e){stop();get('#message').textContent=e.message}
  };
  get('#cancel').onclick=()=>dialog.close();
  dialog.onclose=()=>{stop();dialog.remove()};
  const feet=document.createElement('details');
  dialog.querySelector('section').append(feet);
  feet.innerHTML='<summary>Foot locks and terrain</summary><p>Each foot holds its first contact through the selected frames. Positive height raises the foot. Use short intervals for stepping attacks.</p><button>Plant all feet</button><div></div><details><summary>Sample GLB at a fixed stance</summary><p>Enter the actor floor position in native units and facing in degrees. Heights are baked into the clip.</p><label>Stance X<input type="number" value="0"></label><label>Stance Z<input type="number" value="0"></label><label>Yaw °<input type="number" value="0"></label><input type="file" accept=".glb"></details><output></output>';
  const found=legs(r),list=feet.querySelector('div'),status=feet.querySelector('output');
  const lockFor=l=>t.locks?.find(a=>a.hip===l.hip);
  const make=l=>({hip:l.hip,start:0,end:t.frames-1,height:0});
  function footUI(){
    list.replaceChildren();
    status.textContent=found.length+' legs detected';
    for(const l of found){
      const row=document.createElement('div'),box=document.createElement('input');
      box.type='checkbox';box.checked=!!lockFor(l);
      const label=document.createElement('label');
      label.append(box,' Lock leg '+l.hip+' · knee '+l.knee);
      row.append(label);list.append(row);
      box.onchange=()=>{
        t.locks=(t.locks||[]).filter(a=>a.hip!==l.hip);
        if(box.checked)t.locks.push(make(l));
        footUI();refresh();
      };
      const intervals=(t.locks||[]).filter(a=>a.hip===l.hip).sort((a,b)=>a.start-b.start);
      if(!intervals.length)continue;
      intervals.forEach((lock,index)=>{
      const group=document.createElement('div');group.className='row';row.append(group);
      for(const key of ['start','end','height']){
        const text=document.createElement('label'),input=document.createElement('input');
        input.type='number';input.value=lock[key];input.style.width='100%';text.style.minWidth='0';
        text.append(key,input);group.append(text);
        input.onchange=()=>{
          const v=Math.round(+input.value||0);
          lock[key]=key==='height'?Math.min(1000,Math.max(-1000,v)):
            Math.max(key==='end'?lock.start:(intervals[index-1]?.end??-1)+1,
              Math.min(key==='start'?lock.end:(intervals[index+1]?.start??t.frames)-1,v));
          input.value=lock[key];refresh();
        };
      }
      const remove=document.createElement('button');remove.textContent='Remove interval '+(index+1);
      remove.onclick=()=>{stop();t.locks=t.locks.filter(a=>a!==lock);footUI();refresh()};
      row.append(remove);
      });
      const add=document.createElement('button');add.textContent='Plant leg '+l.hip+' at playhead';
      add.onclick=()=>{
        stop();const start=+bar.value;
        if(intervals.some(a=>start>=a.start&&start<=a.end)){
          status.textContent='Move the playhead outside an existing interval first.';return;
        }
        t.locks.push({...make(l),start,end:(intervals.find(a=>a.start>start)?.start??t.frames)-1});
        footUI();refresh();
      };
      row.append(add);
    }
  }
  feet.querySelector('button').onclick=()=>{
    stop();t.locks??=[];for(const l of found)if(!lockFor(l))t.locks.push(make(l));footUI();refresh();
  };
  feet.querySelector('input[type=file]').onchange=async ev=>{
    const file=ev.target.files[0];if(!file)return;
    try{
      stop();
      const [x,z,yaw]=Array.from(feet.querySelectorAll('details input[type=number]'),el=>+el.value);
      const next=found.flatMap(l=>lockFor(l)?t.locks.filter(a=>a.hip===l.hip).map(a=>({...a})):[make(l)]);
      const points=next.map(a=>contact(found.find(l=>l.hip===a.hip),r,poseMatrices(r,sample(r,{...t,locks:null},a.start))));
      const heights=await terrain(await file.arrayBuffer(),points,x,z,yaw);
      next.forEach((l,i)=>l.height=heights[i]);t.locks=next;
      footUI();refresh();status.textContent='Sampled '+next.length+' heights. Save the timeline to keep them.';
    }catch(e){status.textContent=e.message}
    ev.target.value='';
  };
  footUI();
  const panel=document.createElement('details');
  dialog.querySelector('section').append(panel);
  panel.innerHTML='<summary>Blend and retarget motion</summary><label>Source attack<select></select></label><button>Load motion</button><div></div>';
  const donor=panel.querySelector('select'),controls=panel.querySelector('div');
  donors.forEach((d,i)=>donor.add(new Option(d.name,i)));
  function layerUI(){
    controls.replaceChildren();
    const l=t.layer;if(!l)return;
    validateLayer(r,l);
    controls.innerHTML='<p></p><label>Blend %<input type="range" min="0" max="100"></label><label>Fade at each end %<input type="range" min="0" max="50"></label><label><input type="checkbox"> Add scaled root displacement</label><details><summary>Map target bones to source</summary></details><button>Remove motion</button>';
    const [weight,fade,travel]=controls.querySelectorAll('input');
    if(l.axes){
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.checked=l.align;box.onchange=()=>{l.align=box.checked;refresh()};
      label.append(box,' Align joint directions');controls.prepend(label);
    }
    weight.value=l.weight;fade.value=l.fade;travel.checked=l.travel;
    const update=()=>{
      l.weight=+weight.value;l.fade=+fade.value;l.travel=travel.checked;
      controls.querySelector('p:not(:first-child)').textContent=l.name+' · '+l.weight+'% blend · '+l.fade+'% fade';
      refresh();
    };
    weight.oninput=fade.oninput=travel.onchange=update;
    l.map.forEach((v,i)=>{
      const label=document.createElement('label'),s=document.createElement('select');
      label.textContent='Target '+i+' · parent '+r.bones[i].parent;
      s.add(new Option('Keep original',-1));
      l.parents.forEach((parent,j)=>s.add(new Option('Source '+j+' · parent '+parent,j)));
      s.value=v;s.onchange=()=>{l.map[i]=+s.value;refresh()};
      label.append(s);
      if(l.twist && i){
        const roll=document.createElement('input');
        roll.type='number';roll.min=-180;roll.max=180;roll.value=l.twist[i];
        roll.onchange=()=>{roll.value=l.twist[i]=Math.min(180,Math.max(-180,+roll.value||0));refresh()};
        label.append(' Twist °',roll);
      }
      controls.querySelector('details').append(label);
    });
    controls.querySelector('button').onclick=()=>{delete t.layer;layerUI();refresh()};
    if(l.axes){
      const fit=document.createElement('button');
      fit.textContent='Recalculate joint twist';
      fit.onclick=()=>{
        const bones=[];
        l.parents.forEach((parent,i)=>{
          const rest=new Vector3().fromArray(l.axes[i]);
          if(i)rest.add(bones[parent].rest);
          bones.push({parent,rest});
        });
        l.twist=bindTwists(r,{bones},l.map);layerUI();
      };
      controls.append(fit);
    }
    const report=document.createElement('p');
    const reportMap=()=>{
      const kept=l.map.flatMap((v,i)=>v<0?[i]:[]);
      report.textContent=(l.map.length-kept.length)+' of '+l.map.length+' bones mapped'+(kept.length?' · Original motion on '+kept.join(', '):'');
    };
    reportMap();controls.querySelector('details').onchange=reportMap;controls.prepend(report);

    update();
  }
  panel.querySelector('button').onclick=()=>{
    try{stop();const d=donors[+donor.value];t.layer=motionLayer(r,rig(d.files(),d.slot),[action.timeline?.layer,...profiles]);layerUI()}
    catch(err){get('#message').textContent=err.message}
  };
  layerUI();
  dialog.showModal();refresh();
}
