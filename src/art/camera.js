// A small perspective camera. World axes: +x right, +y up, +z away from the
// reader. Yaw turns right, pitch tilts down, both in radians.

const NEAR = 12;

export function createCamera(options = {}) {
  return { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, focal: 560, cx: 480, cy: 270, ...options };
}

function toView(cam, p) {
  const dx = p.x - cam.x;
  const dy = p.y - cam.y;
  const dz = p.z - cam.z;
  const ahead = dx * Math.sin(cam.yaw) + dz * Math.cos(cam.yaw);
  return {
    x: dx * Math.cos(cam.yaw) - dz * Math.sin(cam.yaw),
    y: dy * Math.cos(cam.pitch) + ahead * Math.sin(cam.pitch),
    depth: ahead * Math.cos(cam.pitch) - dy * Math.sin(cam.pitch),
  };
}

function toPage(cam, v) {
  const scale = cam.focal / v.depth;
  return { x: cam.cx + v.x * scale, y: cam.cy - v.y * scale, scale, depth: v.depth };
}

// Page position, pixels per world unit and depth, or null behind the camera.
export function project(cam, p) {
  const v = toView(cam, p);
  return v.depth < NEAR ? null : toPage(cam, v);
}

export const horizon = (cam) => cam.cy - cam.focal * Math.tan(cam.pitch);

// Makes a flat world polygon the current path, cut where it passes the camera.
// Returns false when none of it is in front.
export function trace(ctx, cam, points) {
  const vs = points.map((p) => toView(cam, p));
  const out = [];
  vs.forEach((a, i) => {
    const b = vs[(i + 1) % vs.length];
    if (a.depth >= NEAR) out.push(a);
    if (a.depth >= NEAR !== b.depth >= NEAR) {
      const t = (NEAR - a.depth) / (b.depth - a.depth);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, depth: NEAR });
    }
  });
  if (out.length < 3) return false;
  ctx.beginPath();
  for (const v of out) {
    const p = toPage(cam, v);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  return true;
}
