// Draws a fight as a comic panel, in third person: the camera follows behind
// the hero and looks up the street. The only place where fight state meets the
// art: it picks a pose and a costume for each fighter. Draws only.

import { MOVES, moveLength } from "./core/moves.js";
import { DOWN, HURT } from "./core/fight.js";
import { createCamera, horizon, project, trace } from "./art/camera.js";
import { POSES, blend, drawFigure } from "./art/figure.js";
import { INK, PAPER, box, burst, caption, fillInked, letter, shade } from "./art/ink.js";

export const PAGE = { w: 960, h: 540, gutter: 14 };
const VIEW = { behind: 330, height: 235, pitch: 0.27, shoulder: 40 };
const WALL = 310; // x of the shopfronts
const KERB = 235;
const BLOCK = 300; // length of one building
const FAR = 2700; // how far up the street buildings are drawn
const FX_TICKS = 32;

const LOOKS = {
  hero: { skin: "#e8a878", hair: "#3b2430", top: "#ffc928", sleeve: "#ffc928", trousers: "#2f62c9", shoes: "#e5322d", band: "#e5322d" },
  thug: { skin: "#c98f6b", hair: "#2fa36b", top: "#8a4fc4", sleeve: "#8a4fc4", trousers: "#4a4653", shoes: "#2c2833" },
};
const SOUNDS = { punch: ["POW!", "#ff7a1a"], kick: ["KRAK!", "#e5322d"], jab: ["BIFF!", "#2f8fe0"] };
const SHOPS = ["LAUNDRY", "NOODLES", "PAWN", "RECORDS", "HOTEL", "DELI", "BOOKS"];
const WALLS = ["#b5523f", "#3f7f8c", "#c98a3a", "#7a5a94", "#5f8a55"];

export function poseFor(f) {
  const { t } = f;
  if (f.state === "walk") return blend(POSES.strideA, POSES.strideB, 0.5 - 0.5 * Math.cos((f.steps * Math.PI) / 11));
  if (f.state === "attack") {
    const m = MOVES[f.move];
    const [wind, hit] = f.move === "kick" ? [POSES.kickWind, POSES.kickHit] : [POSES.punchWind, POSES.punchHit];
    if (t <= m.startup) return blend(POSES.guard, wind, Math.min(1, (t * 1.4) / m.startup));
    if (t <= m.startup + m.active) return hit;
    return blend(hit, POSES.guard, (t - m.startup - m.active) / m.recovery);
  }
  if (f.state === "hurt") return blend(POSES.hurt, POSES.guard, Math.max(0, (t / HURT) * 2 - 1));
  if (f.state === "down" || f.state === "out") {
    if (t < 10) return blend(POSES.hurt, POSES.down, t / 10);
    const rise = f.hp > 0 ? Math.max(0, (t - DOWN + 12) / 12) : 0;
    return blend(POSES.down, POSES.guard, rise);
  }
  return POSES.guard;
}

const behind = (hero) => ({ x: hero.x * 0.75 + VIEW.shoulder, z: hero.z - VIEW.behind });

export function createScene(fight) {
  return { fx: [], cam: createCamera({ ...behind(fight.hero), y: VIEW.height, pitch: VIEW.pitch, cx: PAGE.w / 2, cy: PAGE.h / 2 }) };
}

// Call once per tick: moves the camera after the hero and turns the tick's
// events into lettered sound effects.
export function react(scene, fight) {
  const want = behind(fight.hero);
  scene.cam.x += (want.x - scene.cam.x) * 0.12;
  scene.cam.z += (want.z - scene.cam.z) * 0.18;
  for (const fx of scene.fx) fx.t++;
  scene.fx = scene.fx.filter((fx) => fx.t < FX_TICKS);
  for (const e of fight.events) {
    if (e.type !== "hit" && e.type !== "ko") continue;
    const [text, fill] = e.type === "ko" ? ["K.O.!", "#e5322d"] : SOUNDS[e.move];
    scene.fx.push({ t: 0, x: e.x, z: e.z, text, fill, rot: ((fight.tick % 5) - 2) * 0.08 });
  }
}

// Flat rectangles in the world: on a side wall, facing the reader, on the road.
const onWall = (x, y0, y1, z0, z1) => [{ x, y: y0, z: z0 }, { x, y: y1, z: z0 }, { x, y: y1, z: z1 }, { x, y: y0, z: z1 }];
const facing = (x0, x1, y0, y1, z) => [{ x: x0, y: y0, z }, { x: x1, y: y0, z }, { x: x1, y: y1, z }, { x: x0, y: y1, z }];
const onRoad = (x0, x1, z0, z1, y = 0) => [{ x: x0, y, z: z0 }, { x: x1, y, z: z0 }, { x: x1, y, z: z1 }, { x: x0, y, z: z1 }];

function drawBuilding(ctx, cam, side, i, dots) {
  const z = i * BLOCK;
  const x = side * WALL;
  const n = Math.abs(i * 2 + (side > 0 ? 1 : 0));
  const near = project(cam, { x, y: 0, z: Math.max(z, cam.z + 60) });
  const width = near ? Math.max(1, Math.min(4, near.scale * 3)) : 3;
  const panel = (y0, y1, z0, z1, fill, dotted = 0) => {
    if (!trace(ctx, cam, onWall(x, y0, y1, z + z0, z + z1))) return;
    fillInked(ctx, fill, width);
    if (dotted) shade(ctx, dots, dotted);
  };
  panel(0, 360 + ((n * 37) % 90), 0, BLOCK, WALLS[n % WALLS.length], 0.3);
  for (let k = 0; k < 3; k++) panel(230, 300, 30 + k * 90, 85 + k * 90, (n * 3 + k) % 4 ? "#33405e" : "#ffe27a");
  panel(40, 135, 30, 175, "#9fd8e0");
  panel(0, 130, 205, 265, "#5c3a2c");
  panel(145, 175, 15, 280, PAPER);

  // A sign hung out over the pavement, square on to the reader.
  const [x0, x1] = side > 0 ? [WALL - 96, WALL] : [-WALL, -WALL + 96];
  const middle = project(cam, { x: (x0 + x1) / 2, y: 203, z: z + 150 });
  if (!middle || !trace(ctx, cam, facing(x0, x1, 186, 220, z + 150))) return;
  fillInked(ctx, PAPER, width);
  if (middle.scale > 0.25) letter(ctx, SHOPS[n % SHOPS.length], middle.x, middle.y, 21 * middle.scale, "#ffc928");
}

function drawStreet(ctx, cam, dots) {
  const sky = horizon(cam);
  ctx.beginPath();
  ctx.rect(0, 0, PAGE.w, PAGE.h);
  ctx.fillStyle = "#ffb45e";
  ctx.fill();
  shade(ctx, dots, 0.18);
  const centre = project(cam, { x: 0, y: cam.y, z: cam.z + 20000 }).x;
  ctx.beginPath();
  ctx.arc(centre, sky - 12, 62, 0, Math.PI * 2);
  fillInked(ctx, "#ffe27a", 3);
  for (let i = -4; i < 4; i++) box(ctx, centre + i * 46, sky - 22 - ((i * i * 31 + 17) % 48), 46, 90, "#d96a4a", 2);

  const end = cam.z + 9000;
  if (trace(ctx, cam, onRoad(-WALL * 8, WALL * 8, cam.z, end))) {
    ctx.fillStyle = "#8d8798";
    ctx.fill();
    shade(ctx, dots, 0.16);
  }
  for (const side of [-1, 1]) if (trace(ctx, cam, onRoad(side * KERB, side * WALL, cam.z, end))) fillInked(ctx, "#c9c2b4", 3);
  for (let i = Math.floor(cam.z / 200); i * 200 < cam.z + FAR; i++) {
    if (!trace(ctx, cam, onRoad(-5, 5, i * 200, i * 200 + 100))) continue;
    ctx.fillStyle = PAPER;
    ctx.fill();
  }
  const first = Math.floor(cam.z / BLOCK);
  for (let i = first + Math.ceil(FAR / BLOCK); i >= first; i--) for (const side of [-1, 1]) drawBuilding(ctx, cam, side, i, dots);
}

function drawFighter(ctx, cam, f, dots) {
  if (f.state === "out" || (f.state === "down" && f.hp === 0 && f.t > DOWN - 20 && f.t % 6 < 3)) return;
  const foot = project(cam, { x: f.x, y: 0, z: f.z });
  if (!foot) return;
  ctx.fillStyle = "rgba(23, 18, 28, 0.35)";
  ctx.beginPath();
  ctx.ellipse(foot.x, foot.y, 34 * foot.scale, 13 * foot.scale, 0, 0, Math.PI * 2);
  ctx.fill();
  drawFigure(ctx, cam, f, poseFor(f), LOOKS[f.team], dots);
}

function healthBar(ctx, f, x, y, w, h) {
  box(ctx, x, y, w, h, "#4a4653", Math.min(3, h / 3));
  ctx.fillStyle = f.hp > f.maxHp * 0.3 ? "#5fd068" : "#e5322d";
  ctx.fillRect(x + 1.5, y + 1.5, ((w - 3) * f.hp) / f.maxHp, h - 3);
}

export function drawScene(ctx, scene, fight, mode, dots = null) {
  const { cam } = scene;
  const { hero } = fight;
  const g = PAGE.gutter;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, PAGE.w, PAGE.h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(g, g, PAGE.w - 2 * g, PAGE.h - 2 * g);
  ctx.clip();

  drawStreet(ctx, cam, dots);
  for (const f of [...fight.fighters].sort((a, b) => b.z - a.z || a.id - b.id)) drawFighter(ctx, cam, f, dots);
  for (const f of fight.fighters) {
    const top = f !== hero && f.hp > 0 && project(cam, { x: f.x, y: 168, z: f.z });
    if (top) healthBar(ctx, f, top.x - 30 * top.scale, top.y, 60 * top.scale, Math.max(5, 9 * top.scale));
  }
  for (const fx of scene.fx) {
    const at = project(cam, { x: fx.x, y: 195 + fx.t * 0.6, z: fx.z });
    if (at) burst(ctx, fx.text, at.x, at.y, 25 * at.scale * Math.min(1, 0.5 + fx.t / 8), fx.fill, fx.rot);
  }

  letter(ctx, "ROXY", 62, 46, 24, "#ffc928");
  healthBar(ctx, hero, 98, 34, 240, 22);
  const text = fight.arena ? "Trouble up ahead!" : fight.wave === 0 ? "Sundown. The alley was too quiet..." : "The way is clear. Keep moving!";
  if (mode === "play") caption(ctx, text, 28, 70);

  if (mode !== "play") {
    ctx.fillStyle = "rgba(23, 18, 28, 0.55)";
    ctx.fillRect(0, 0, PAGE.w, PAGE.h);
    const [title, line] = {
      title: ["INK ALLEY", "Enter to start    Arrows move    J punch    K kick"],
      paused: ["PAUSED", "P to resume"],
      won: ["THE END", "Street cleared. Enter to run it back"],
      lost: ["TO BE CONTINUED", "Enter to try again"],
    }[mode];
    letter(ctx, title, PAGE.w / 2, 220, 100, "#ffc928", -0.05);
    letter(ctx, line, PAGE.w / 2, 330, 26, "#ffffff");
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.strokeRect(g, g, PAGE.w - 2 * g, PAGE.h - 2 * g);
}
