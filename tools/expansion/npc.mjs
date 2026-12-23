// Advance one NPC along a looping route, stopping if a segment meets a wall.
export function advanceNpc(npc, state, seconds, blocked) {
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
    const target = route[index % route.length],
      dx = target.x - x,
      dy = target.y - y,
      length = Math.hypot(dx, dy);
    if (length < 0.01) {
      index = (index + 1) % route.length;
      continue;
    }
    const step = Math.min(distance, length, 3),
      nx = x + (dx / length) * step,
      ny = y + (dy / length) * step;
    if (blocked(nx, ny)) break;
    x = nx;
    y = ny;
    distance -= step;
    if (step === length) index = (index + 1) % route.length;
    if (step < length && distance > 0) loop--;
  }
  return { x, y, index };
}
