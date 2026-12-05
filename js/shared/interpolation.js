// Timestamped position interpolation for remote players and NPCs.
// The server broadcasts authoritative positions at 20 Hz; rendering samples
// between those timestamps instead of snapping to each packet as it arrives.
export function samplePosition(buffer, renderTime) {
  if (!Array.isArray(buffer) || buffer.length === 0) return null;
  const n = buffer.length;
  if (n === 1 || renderTime <= buffer[0].t) {
    const first = buffer[0];
    return [first.x, first.y, first.fx, first.fy];
  }
  const last = buffer[n - 1];
  if (renderTime >= last.t) return [last.x, last.y, last.fx, last.fy];

  let i = n - 2;
  while (i > 0 && buffer[i].t > renderTime) i--;
  const a = buffer[i], b = buffer[i + 1];
  const span = b.t - a.t;
  if (!(span > 0)) return [b.x, b.y, b.fx, b.fy];
  const alpha = Math.max(0, Math.min(1, (renderTime - a.t) / span));
  return [
    a.x + (b.x - a.x) * alpha,
    a.y + (b.y - a.y) * alpha,
    a.fx,
    a.fy,
  ];
}
