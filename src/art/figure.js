// The figure rig: a pose is a handful of joint angles, solve() turns it into
// 3D joints, drawFigure() inks them from wherever the camera is. Knows nothing
// about fighting.
//
// Angles are in degrees. A limb at 0 hangs straight down and a positive angle
// swings it forward. Elbows bend the forearm forward, knees bend the shin back.
// An arm's third number lifts its elbow away from the body. `lean` tips the
// torso forward; `roll` turns the whole body, so -90 lies on its back.

import { project } from "./camera.js";
import { INK } from "./ink.js";

export const BONES = { torso: 50, neck: 20, upperArm: 25, foreArm: 25, thigh: 34, shin: 36 };
const RADIUS = { head: 15, hipL: 10, hipR: 10, shoulderL: 9, shoulderR: 9, handR: 7, handL: 7, footR: 6, footL: 6 };
const SHOULDERS = 16;
const HIPS = 8;

export const POSES = {
  guard: { lean: 8, roll: 0, armR: [38, 92, 26], armL: [48, 84, 26], legR: [-18, 14], legL: [24, 18] },
  strideA: { lean: 12, roll: 0, armR: [-30, 70, 22], armL: [46, 70, 22], legR: [32, 10], legL: [-30, 22] },
  strideB: { lean: 12, roll: 0, armR: [46, 70, 22], armL: [-30, 70, 22], legR: [-30, 22], legL: [32, 10] },
  punchWind: { lean: -4, roll: 0, armR: [-48, 118, 30], armL: [50, 90, 26], legR: [-20, 14], legL: [18, 20] },
  punchHit: { lean: 20, roll: 0, armR: [88, 2, 0], armL: [20, 110, 26], legR: [-34, 6], legL: [36, 30] },
  kickWind: { lean: -12, roll: 0, armR: [20, 95, 34], armL: [30, 100, 34], legR: [82, 100], legL: [-6, 8] },
  kickHit: { lean: -26, roll: 0, armR: [-18, 70, 40], armL: [35, 80, 40], legR: [94, 4], legL: [-8, 4] },
  hurt: { lean: -24, roll: 0, armR: [52, 20, 45], armL: [28, 30, 45], legR: [22, 8], legL: [-10, 34] },
  down: { lean: 0, roll: -90, armR: [60, 20, 60], armL: [20, 20, 60], legR: [14, 34], legL: [-4, 6] },
};

const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : a + (b - a) * t);

export function blend(a, b, t) {
  return Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)]));
}

const rad = (deg) => (deg * Math.PI) / 180;

// A point `len` from p: swung `deg` forward from straight down, `out` to the side.
function along(p, deg, len, out = 0) {
  const flat = len * Math.cos(rad(out));
  return { f: p.f + Math.sin(rad(deg)) * flat, u: p.u - Math.cos(rad(deg)) * flat, s: p.s + Math.sin(rad(out)) * len };
}

// Joints as { f: forward, u: up, s: to the figure's right }, with the lowest
// part of the body at u = 0.
export function solve(pose) {
  const j = { hip: { f: 0, u: 0, s: 0 } };
  j.neck = along(j.hip, 180 - pose.lean, BONES.torso);
  j.head = along(j.neck, 180 - pose.lean * 0.6, BONES.neck);
  for (const [side, sign] of [["R", 1], ["L", -1]]) {
    const [shoulder, elbow, out] = pose[`arm${side}`];
    const [hip, knee] = pose[`leg${side}`];
    j[`shoulder${side}`] = { ...j.neck, s: sign * SHOULDERS };
    j[`elbow${side}`] = along(j[`shoulder${side}`], shoulder, BONES.upperArm, sign * out);
    j[`hand${side}`] = along(j[`elbow${side}`], shoulder + elbow, BONES.foreArm, -sign * out);
    j[`hip${side}`] = { ...j.hip, s: sign * HIPS };
    j[`knee${side}`] = along(j[`hip${side}`], hip, BONES.thigh, sign * 5);
    j[`foot${side}`] = along(j[`knee${side}`], hip - knee, BONES.shin);
    j[`toe${side}`] = along(j[`foot${side}`], hip - knee + 90, 11);
  }
  const c = Math.cos(rad(pose.roll));
  const s = Math.sin(rad(pose.roll));
  for (const p of Object.values(j)) [p.f, p.u] = [p.f * c + p.u * s, p.u * c - p.f * s];
  const floor = Math.min(...Object.entries(RADIUS).map(([name, r]) => j[name].u - r));
  for (const p of Object.values(j)) p.u -= floor;
  return j;
}

// Inks a thick line through page points: ink first, then each colour.
function tube(ctx, pts, width, colours, closed = false) {
  const s = pts[0].scale;
  const path = (list) => {
    ctx.beginPath();
    for (const p of list) ctx.lineTo(p.x, p.y);
    if (closed) ctx.closePath();
    ctx.stroke();
  };
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = width * s + Math.max(2, 6 * s);
  path(pts);
  ctx.lineWidth = width * s;
  colours.forEach((colour, i) => {
    ctx.strokeStyle = colour;
    path(closed ? pts : pts.slice(i, i + 2));
  });
}

function disc(ctx, p, r, fill) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * p.scale, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

// `at` is { x, z, heading } on the ground. `look` is the costume:
// { skin, hair, top, sleeve, trousers, shoes, band } (band is optional).
export function drawFigure(ctx, cam, at, pose, look, dots = null) {
  const j = solve(pose);
  const sin = Math.sin(at.heading);
  const cos = Math.cos(at.heading);
  const place = ({ f, u, s }) => project(cam, { x: at.x + f * sin + s * cos, y: u, z: at.z + f * cos - s * sin });
  const p = {};
  for (const [name, joint] of Object.entries(j)) {
    p[name] = place(joint);
    if (!p[name]) return; // too close to the camera to draw
  }
  const depth = (...names) => names.reduce((sum, n) => sum + p[n].depth, 0) / names.length;
  const parts = [];

  for (const s of ["L", "R"]) {
    parts.push([depth(`elbow${s}`, `hand${s}`), () => {
      tube(ctx, [p[`shoulder${s}`], p[`elbow${s}`], p[`hand${s}`]], 11, [look.sleeve, look.skin]);
      tube(ctx, [p[`hand${s}`], p[`hand${s}`]], 14, [look.skin]);
    }]);
    parts.push([depth(`hip${s}`, `knee${s}`, `foot${s}`), () => {
      tube(ctx, [p[`hip${s}`], p[`knee${s}`], p[`foot${s}`]], 14, [look.trousers, look.trousers]);
      tube(ctx, [p[`foot${s}`], p[`toe${s}`]], 11, [look.shoes]);
    }]);
  }

  parts.push([depth("neck", "hip"), () => {
    const outline = [p.shoulderL, p.shoulderR, p.hipR, p.hipL];
    tube(ctx, outline, 16, [look.top], true);
    ctx.fillStyle = look.top;
    ctx.fill();
    if (!dots) return;
    ctx.save();
    ctx.globalAlpha *= 0.35;
    ctx.fillStyle = dots;
    ctx.fill();
    ctx.restore();
  }]);

  parts.push([depth("head"), () => drawHead(ctx, p.head, (f, u, s) => place({ f: j.head.f + f, u: j.head.u + u, s: j.head.s + s }), pose.roll, look)]);

  parts.sort((a, b) => b[0] - a[0]);
  for (const [, draw] of parts) draw();
}

// Hair all round, the face on the side the figure is facing.
function drawHead(ctx, head, near, roll, look) {
  const lying = roll < -45;
  const point = (f, u, s) => (lying ? near(-u, f, s) : near(f, u, s)) ?? head;
  const s = head.scale;
  disc(ctx, head, 16 + Math.max(1, 3 * s) / s, INK);
  ctx.save();
  ctx.beginPath();
  ctx.arc(head.x, head.y, 16 * s, 0, Math.PI * 2);
  ctx.clip();
  disc(ctx, head, 16, look.hair);
  const front = point(14, 0, 0);
  if (head.depth - front.depth > -6) {
    disc(ctx, point(7, -4, 0), 13.5, look.skin);
    for (const side of [-5, 5]) {
      const eye = point(14, -1, side);
      if (eye.depth < head.depth + 2) disc(ctx, eye, 2.4, INK);
    }
    const mouth = [point(14, -9, -3), point(14, -9, 3)];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    for (const m of mouth) ctx.lineTo(m.x, m.y);
    ctx.stroke();
  }
  if (look.band) {
    // Only the near half of the ring round the head shows.
    ctx.strokeStyle = look.band;
    ctx.lineWidth = 6 * s;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const [m, n] = [i, i + 1].map((k) => point(Math.cos((k * Math.PI) / 6) * 17, 6, Math.sin((k * Math.PI) / 6) * 17));
      if (m.depth + n.depth > head.depth * 2 + 6) continue;
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(n.x, n.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
