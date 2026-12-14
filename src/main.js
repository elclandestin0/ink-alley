// Page wiring: canvas, keyboard and the fixed-step loop.
// ?start=1 skips the title, ?z=NUM places the hero, ?paused=1 starts paused.
// window.inkAlley holds the live state; set inkAlley.drive = (fight) => input
// to replace the keyboard.

import { TICKS, createFight, step } from "./core/fight.js";
import { PAGE, createScene, drawScene, react } from "./scene.js";
import { INK } from "./art/ink.js";

const canvas = document.getElementById("page");
const ctx = canvas.getContext("2d", { alpha: false });
const params = new URLSearchParams(location.search);
const app = { fight: null, scene: null, mode: "title", drive: null };
window.inkAlley = app;

const tile = document.createElement("canvas");
tile.width = tile.height = 6;
const tileCtx = tile.getContext("2d");
tileCtx.fillStyle = INK;
tileCtx.arc(3, 3, 1.5, 0, Math.PI * 2);
tileCtx.fill();
const dots = ctx.createPattern(tile, "repeat");

const KEYS = { left: ["ArrowLeft", "KeyA"], right: ["ArrowRight", "KeyD"], up: ["ArrowUp", "KeyW"], down: ["ArrowDown", "KeyS"] };
const keys = new Set();
const pressed = { punch: false, kick: false };
const held = (name) => (KEYS[name].some((code) => keys.has(code)) ? 1 : 0);

function restart(mode = "play") {
  app.fight = createFight();
  app.fight.hero.z = Number(params.get("z")) || app.fight.hero.z;
  app.scene = createScene(app.fight);
  app.mode = mode;
}

addEventListener("keydown", (e) => {
  if (e.code.startsWith("Arrow")) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === "KeyJ") pressed.punch = true;
  if (e.code === "KeyK") pressed.kick = true;
  if (e.code === "KeyP" && app.mode === "play") app.mode = "paused";
  else if (e.code === "KeyP" && app.mode === "paused") app.mode = "play";
  if (e.code === "Enter" && app.mode !== "play" && app.mode !== "paused") restart();
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());

function readInput() {
  const input = { mx: held("right") - held("left"), mz: held("up") - held("down"), ...pressed };
  pressed.punch = pressed.kick = false;
  return input;
}

function fit() {
  const scale = Math.min(innerWidth / PAGE.w, innerHeight / PAGE.h);
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.style.width = `${PAGE.w * scale}px`;
  canvas.style.height = `${PAGE.h * scale}px`;
  canvas.width = Math.round(PAGE.w * scale * ratio);
  canvas.height = Math.round(PAGE.h * scale * ratio);
}
addEventListener("resize", fit);
fit();

restart(params.has("paused") ? "paused" : params.has("start") ? "play" : "title");

let last = performance.now();
let owed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  owed = Math.min(owed + ((now - last) * TICKS) / 1000, 5);
  last = now;
  if (app.mode !== "play") {
    owed = 0;
    pressed.punch = pressed.kick = false;
  }
  for (; owed >= 1 && app.mode === "play"; owed--) {
    step(app.fight, app.drive ? app.drive(app.fight) : readInput());
    react(app.scene, app.fight);
    if (app.fight.status !== "fight") app.mode = app.fight.status;
  }
  ctx.setTransform(canvas.width / PAGE.w, 0, 0, canvas.height / PAGE.h, 0, 0);
  drawScene(ctx, app.scene, app.fight, app.mode, dots);
}
requestAnimationFrame(frame);
