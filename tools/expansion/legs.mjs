import {Vector3 as V,Quaternion as Q,Euler} from 'three';
const pos=m=>new V().setFromMatrixPosition(m);
const rot=m=>new Q().setFromRotationMatrix(m);
const unit=Math.PI/2048;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// Find independent load-bearing branches by the lowest unblended sole vertices.
export function legs(r){
  if(!r.vertices?.length)return [];
  const max=Math.max(...r.vertices.map(v=>v.point.y));
  const tolerance=Math.max(1,(max-Math.min(...r.vertices.map(v=>v.point.y)))*.025);
  const result=new Map();
  for(const v of r.vertices){
    if(v.point.y<max-tolerance)continue;
    let path=[];
    for(let i=v.first;i>0;i=r.bones[i].parent)path.unshift(i);
    if(path.length<2)continue;
    // Skip central pelvis bones shared by several limbs.
    while(path.length>2&&r.bones.filter(b=>b.parent===path[0]).length>1)path.shift();
    const [hip,knee,ankle]=path;
    if(!r.bones[knee].offset.lengthSq())continue;
    const prev=result.get(hip);
    if(prev&&prev.point.y>=v.point.y)continue;
    result.set(hip,{hip,knee,ankle,tip:v.first,point:v.point.clone(),path});
  }
  return [...result.values()];
}

export function autoMap(target,donor){
  const from=legs(donor),to=legs(target);
  const map=target.bones.map((b,i)=>donor.bones[i]?.parent===b.parent?i:-1);
  if(!from.length||!to.length)return map;
  const same=target.bones.length===donor.bones.length;
  const reserved=new Set(from.flatMap(l=>l.path));
  const targets=new Set(to.flatMap(l=>l.path));
  const relative=(r,i)=>r.bones[i].rest.clone().sub(r.bones[0].rest);
  for(let i=1;i<map.length;i++){
    if(targets.has(i))continue;
    if(same&&!reserved.has(map[i])&&map[i]>=0)continue;
    map[i]=-1;
    const p=relative(target,i).normalize();
    let best=.65;
    donor.bones.forEach((b,j)=>{
      if(!j||reserved.has(j)||b.parent!==map[target.bones[i].parent])return;
      const score=p.dot(relative(donor,j).normalize());
      if(score>best){best=score;map[i]=j}
    });
  }
  for(const dst of to){
    const direction=relative(target,dst.hip).normalize();
    const score=l=>direction.dot(relative(donor,l.hip).normalize())+
      (Math.sign(direction.x)===Math.sign(relative(donor,l.hip).x)?2:0);
    const src=from.reduce((a,b)=>score(a)>=score(b)?a:b);
    dst.path.forEach((bone,j)=>map[bone]=src.path[j]??-1);
  }
  return map;
}

export function contact(l,r,world){
  return l.point.clone().sub(r.bones[l.tip].rest).applyMatrix4(world[l.tip]);
}
function write(frame,i,q){
  const e=new Euler().setFromQuaternion(q,'XYZ');
  frame.set([e.x,e.y,e.z].map(x=>Math.round(x/unit)),3+3*i);
}
function aim(world,i,from,to){
  const delta=new Q().setFromUnitVectors(from.normalize(),to.normalize());
  return delta.multiply(rot(world[i]));
}

// Work in model space (positive Y points down). Solve the knee on the circle
// where the two segment lengths intersect, preserving the original bend plane.
export function plant(r,frame,locks,f,matrices,reference){
  const world=matrices(r,frame),active=[];
  let drop=0;
  const chains=legs(r);
  for(const lock of locks){
    const l=chains.find(x=>x.hip===lock.hip);
    if(!l||!Number.isInteger(lock.start)||!Number.isInteger(lock.end)||lock.start<0||
       lock.end<lock.start||!Number.isFinite(lock.height)||Math.abs(lock.height)>1000)
      throw Error('Check the leg, contact frames and height.');
    if(f<lock.start||f>lock.end)continue;
    const ref=reference(lock.start),sole=contact(l,r,ref);
    const target=sole.clone();target.y=-lock.height;
    if(l.ankle!==undefined)target.add(pos(ref[l.ankle]).sub(sole));
    const h=pos(world[l.hip]),k=pos(world[l.knee]);
    const end=l.ankle===undefined?contact(l,r,world):pos(world[l.ankle]);
    const a=k.distanceTo(h),b=k.distanceTo(end);
    if(a<.01||b<.01)continue;
    const d=target.clone().sub(h);
    const reach=Math.sqrt(Math.max(0,(a+b-.1)**2-d.x*d.x-d.z*d.z));
    drop=Math.max(drop,Math.min(a*.45,d.y-reach));
    active.push({l,h,k,end,target,a,b,ref});
  }
  drop=Math.ceil(drop);
  frame[1]=clamp(frame[1]+drop,-32768,32767);
  for(const {l,h,k,end,target,a,b,ref} of active){
    const upper=k.clone().sub(h),lower=end.clone().sub(k);
    h.y+=drop;
    const axis=target.clone().sub(h);
    if(axis.lengthSq()<1e-6)continue;
    const length=clamp(axis.length(),Math.abs(a-b)+.001,a+b-.001);
    axis.normalize();
    const along=(a*a-b*b+length*length)/(2*length);
    const pole=pos(ref[l.knee]).sub(pos(ref[l.hip]));
    pole.addScaledVector(axis,-pole.dot(axis));
    if(pole.lengthSq()<1e-6)pole.crossVectors(axis,Math.abs(axis.x)<.9?new V(1,0,0):new V(0,0,1));
    const first=pole.setLength(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along);
    const second=axis.multiplyScalar(length).sub(first);
    const hipQ=aim(world,l.hip,upper,first),kneeQ=aim(world,l.knee,lower,second);
    write(frame,l.hip,rot(world[r.bones[l.hip].parent]).invert().multiply(hipQ));
    write(frame,l.knee,hipQ.clone().invert().multiply(kneeQ));
    let parent=kneeQ;
    for(const i of l.path.slice(2)){
      const q=rot(ref[i]);write(frame,i,parent.clone().invert().multiply(q));parent=q;
    }
  }
}
