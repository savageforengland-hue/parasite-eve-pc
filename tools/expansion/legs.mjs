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
  const map=target.bones.map((_,i)=>i?-1:0);
  if(target.bones.length===donor.bones.length && target.bones.every((b,i)=>
    b.parent===donor.bones[i].parent&&b.rest.equals(donor.bones[i].rest)))return map.map((_,i)=>i);
  const reserved=new Set(from.flatMap(l=>l.path));
  const targets=new Set(to.flatMap(l=>l.path));
  const relative=(r,i)=>r.bones[i].rest.clone().sub(r.bones[0].rest);
  // Match geometry instead of array order. Look past zero-length helpers
  // and reward branches that descend from the last matched parent.
  function describe(r){
    const extent=Math.max(1,...r.bones.map((_,i)=>relative(r,i).length()));
    return r.bones.map((b,i)=>{
      const ancestors=[];
      for(let j=b.parent;j>=0;j=r.bones[j].parent)ancestors.push(j);
      const v=i?b.rest.clone().sub(r.bones[b.parent].rest):new V();
      return {ancestors,dir:v.normalize(),pos:relative(r,i).divideScalar(extent),
        children:r.bones.filter(x=>x.parent===i).length};
    });
  }
  const dest=describe(target),src=describe(donor),used=new Set();
  for(let i=1;i<map.length;i++){
    if(targets.has(i)&&from.length)continue;
    const q=dest[i],parent=q.ancestors.map(k=>map[k]).find(k=>k>=0);
    if(!q.dir.lengthSq())continue;
    let best=1.15;
    src.forEach((s,j)=>{
      if(!j||used.has(j)||!s.dir.lengthSq()||(to.length&&reserved.has(j)))return;
      if(q.pos.x*s.pos.x<-.001)return;
      const skip=s.ancestors.indexOf(parent);
      if(skip<0)return;
      const score=q.dir.dot(s.dir)+q.pos.clone().normalize().dot(s.pos.clone().normalize())
        -.36*q.pos.distanceTo(s.pos)-.09*Math.abs(q.children-s.children)-.12*skip;
      if(score>best){best=score;map[i]=j}
    });
    if(map[i]>=0)used.add(map[i]);
  }
  if(!from.length)return map;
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
  // Project the shared root into each supporting leg's reach. A second
  // plant after a long swing may require horizontal weight transfer.
  const shift=new V(0,Math.ceil(drop),0);
  for(let pass=0;pass<12;pass++){
    let moved=false;
    for(const {h,target,a,b} of active){
      const d=target.clone().sub(h).sub(shift),excess=d.length()-(a+b-1);
      if(excess>0.001){shift.add(d.setLength(excess));moved=true}
    }
    if(!moved)break;
  }
  shift.round();
  const maxShift=Math.max(0,...active.map(e=>e.a+e.b));
  shift.clampLength(0,maxShift).round();
  shift.toArray().forEach((n,i)=>frame[i]=clamp(frame[i]+n,-32768,32767));
  for(const {l,h,k,end,target,a,b,ref} of active){
    const upper=k.clone().sub(h),lower=end.clone().sub(k);
    h.add(shift);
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

// An incoming axis alone leaves an arbitrary twist. A second mapped
// direction in the bind pose supplies the remaining degree of freedom.
export function bindTwists(target,donor,map){
  const edge=(r,i)=>r.bones[i].rest.clone().sub(r.bones[r.bones[i].parent].rest);
  return map.map((src,dst)=>{
    if(src<=0||!dst)return 0;
    const a=edge(donor,src).normalize(),b=edge(target,dst).normalize();
    if(!a.lengthSq()||!b.lengthSq())return 0;
    const basis=new Q().setFromUnitVectors(a,b);
    let best=.05,angle=0;
    for(let i=1;i<map.length;i++){
      const j=map[i];if(j<=0||i===dst)continue;
      const child=target.bones[i].parent===dst&&donor.bones[j].parent===src;
      const parent=i===target.bones[dst].parent&&j===donor.bones[src].parent;
      if(!child&&!parent)continue;
      const u=edge(donor,j).normalize().applyQuaternion(basis).projectOnPlane(b);
      const v=edge(target,i).normalize().projectOnPlane(b);
      const quality=u.length()*v.length()*(child?2:1);
      if(quality<=best)continue;
      best=quality;
      angle=Math.atan2(b.dot(new V().crossVectors(u,v)),u.dot(v))*180/Math.PI;
    }
    return Math.round(angle);
  });
}
