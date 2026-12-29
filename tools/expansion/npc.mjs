// Advance one NPC along a looping route, stopping if a segment meets a wall.
export function advanceNpc(npc, state, seconds, blocked, plan) {
  const route = npc.route?.length
    ? [...npc.route, { x: npc.x, y: npc.y }]
    : npc.route;
  if (
    !Array.isArray(route) ||
    !route.length ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  )
    return state;
  const speed = Math.max(1, Math.min(300, Number(npc.walkSpeed) || 60));
  let distance = Math.min(seconds, 0.1) * speed,
    x = state.x,
    y = state.y,
    index = state.index;
  for (let loop = 0; loop < route.length + 2 && distance > 0; loop++) {
    const stop = route[index % route.length];
    if(Math.hypot(stop.x-x,stop.y-y)<.01){index=(index+1)%route.length;continue}
    const target = plan?plan({x,y},stop):stop,
      dx = target.x - x,
      dy = target.y - y,
      length = Math.hypot(dx, dy);
    if (length < 0.01) break;
    const step = Math.min(distance, length, 3),
      nx = x + (dx / length) * step,
      ny = y + (dy / length) * step;
    if (blocked(nx, ny)) break;
    x = nx;
    y = ny;
    distance -= step;
    if (step === length && target===stop) index = (index + 1) % route.length;
    if (step < length && distance > 0) loop--;
  }
  return { x, y, index };
}

// Build shared-edge adjacency once per playtest mesh. Triangles meeting at
// only one vertex are separate islands.
const graphCache=new WeakMap();
export function walkPath(mesh,start,end,inside,blocked){
  if(!mesh?.length)return [end];
  let graph=graphCache.get(mesh);
  if(!graph){
    const edges=new Map();
    graph=mesh.map(()=>[]);
    mesh.forEach((t,i)=>t.forEach((a,k)=>{
      const b=t[(k+1)%3];
      const key=[a.x+","+a.y,b.x+","+b.y].sort().join("/");
      const j=edges.get(key);
      if(j===undefined)edges.set(key,i);
      else{
        const via={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
        graph[i].push({to:j,via});
        graph[j].push({to:i,via});
      }
    }));
    graphCache.set(mesh,graph);
  }
  const queue=[],prev=new Map();
  mesh.forEach((t,i)=>{
    if(inside(t,start.x,start.y)){queue.push(i);prev.set(i,null)}
  });
  for(let head=0;head<queue.length;head++){
    const i=queue[head];
    if(inside(mesh[i],end.x,end.y)){
      const path=[end];
      for(let e=prev.get(i);e;e=prev.get(e.from))path.unshift(e.via);
      const samples=Math.ceil(Math.hypot(start.x-end.x,start.y-end.y));
      for(let n=1;n<=samples;n++)
        if(blocked(start.x+(end.x-start.x)*n/samples,start.y+(end.y-start.y)*n/samples))return path;
      return [end];
    }
    for(const {to,via} of graph[i])if(!prev.has(to)&&!blocked(via.x,via.y)){
      prev.set(to,{from:i,via});queue.push(to);
    }
  }
  return [];
}
