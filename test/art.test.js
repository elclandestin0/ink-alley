import test from "node:test";
import assert from "node:assert/strict";
import { createCamera, horizon, project, trace } from "../src/art/camera.js";
import { BONES, POSES, blend, drawFigure, solve } from "../src/art/figure.js";
import { MOVES } from "../src/core/moves.js";
import { createFight, step } from "../src/core/fight.js";
import { createScene, drawScene, poseFor, react } from "../src/scene.js";
import { bot } from "./support/bot.js";

const dist = (a, b) => Math.hypot(a.f - b.f, a.u - b.u, a.s - b.s);

// Accepts every canvas call, and fails on a NaN or infinite number.
function fakeContext() {
  const calls = [];
  const ctx = new Proxy({ globalAlpha: 1 }, {
    get(target, name) {
      if (name in target) return target[name];
      return (...args) => {
        for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${String(name)}(${args})`);
        calls.push(name === "fillText" ? `text:${args[0]}` : name);
        return { width: 100 };
      };
    },
    set: (target, name, value) => ((target[name] = value), true),
  });
  return { ctx, calls };
}

test("the camera puts things where they belong", () => {
  const cam = createCamera({ y: 200, pitch: 0.3 });
  const at = (x, y, z) => project(cam, { x, y, z });
  assert.ok(at(50, 0, 400).x > at(-50, 0, 400).x, "+x is to the right");
  assert.ok(at(0, 150, 400).y < at(0, 0, 400).y, "+y is up the page");
  assert.ok(at(0, 0, 900).y < at(0, 0, 400).y, "ground further away is higher up");
  assert.ok(at(0, 0, 900).scale < at(0, 0, 400).scale, "and smaller");
  assert.ok(Math.abs(at(0, 0, 1e7).y - horizon(cam)) < 0.1, "until it meets the horizon");
  assert.equal(at(0, 200, -50), null);
  const turned = createCamera({ yaw: Math.PI / 2 });
  assert.ok(Math.abs(project(turned, { x: 300, y: 0, z: 0 }).x - turned.cx) < 1e-9, "yaw turns right");
});

test("a polygon that passes the camera is cut, and one behind it is dropped", () => {
  const { ctx, calls } = fakeContext();
  const cam = createCamera({ y: 200 });
  const road = (z0, z1) => [{ x: -9, y: 0, z: z0 }, { x: 9, y: 0, z: z0 }, { x: 9, y: 0, z: z1 }, { x: -9, y: 0, z: z1 }];
  assert.equal(trace(ctx, cam, road(-500, -100)), false);
  assert.equal(trace(ctx, cam, road(-500, 500)), true);
  assert.equal(calls.filter((c) => c === "lineTo").length, 4);
});

test("a figure draws in every pose from every side", () => {
  const look = { skin: "a", hair: "b", top: "c", sleeve: "d", trousers: "e", shoes: "f", band: "g" };
  for (const pose of Object.values(POSES)) for (let heading = 0; heading < 6.3; heading += 0.4) {
    const { ctx, calls } = fakeContext();
    drawFigure(ctx, createCamera({ y: 200, pitch: 0.3 }), { x: 0, z: 350, heading }, pose, look);
    assert.ok(calls.includes("stroke"));
  }
});

test("bones keep their length in every pose and between poses", () => {
  const poses = Object.values(POSES);
  for (const a of poses) for (const b of poses) for (const t of [0, 0.37, 1]) {
    const j = solve(blend(a, b, t));
    for (const [p, q, bone] of [["hip", "neck", "torso"], ["shoulderR", "elbowR", "upperArm"], ["elbowL", "handL", "foreArm"], ["hipR", "kneeR", "thigh"], ["kneeL", "footL", "shin"]]) {
      assert.ok(Math.abs(dist(j[p], j[q]) - BONES[bone]) < 1e-9, bone);
    }
  }
});

test("every pose touches the ground and nothing sinks below it", () => {
  for (const [name, pose] of Object.entries(POSES)) {
    const lowest = Math.min(...Object.values(solve(pose)).map((p) => p.u));
    assert.ok(lowest >= 0 && lowest <= 15, `${name}: ${lowest}`);
  }
});

test("moves reach about as far as they are drawn", () => {
  const drawn = { punch: solve(POSES.punchHit).handR.f, jab: solve(POSES.punchHit).handR.f, kick: solve(POSES.kickHit).footR.f };
  for (const [name, m] of Object.entries(MOVES)) {
    const gap = m.reach - drawn[name];
    assert.ok(gap >= 0 && gap <= 26, `${name} is drawn to ${drawn[name].toFixed(1)} and reaches ${m.reach}`);
  }
});

test("a whole fight draws without a bad number, and hits are lettered", () => {
  const fight = createFight();
  const scene = createScene(fight);
  const { ctx, calls } = fakeContext();
  for (let i = 0; i < 60 * 120 && fight.status === "fight"; i++) {
    step(fight, bot(fight));
    react(scene, fight);
    if (i % 3 === 0) drawScene(ctx, scene, fight, "play");
  }
  for (const mode of ["title", "paused", "won", "lost"]) drawScene(ctx, scene, fight, mode);
  assert.ok(calls.includes("text:KRAK!"));
  assert.ok(calls.includes("text:K.O.!"));
  assert.equal(calls.filter((c) => c === "save").length, calls.filter((c) => c === "restore").length);
});

test("an attack is drawn fully extended while it can hit", () => {
  const m = MOVES.kick;
  assert.equal(poseFor({ state: "attack", move: "kick", t: m.startup + 1 }), POSES.kickHit);
  assert.equal(poseFor({ state: "attack", move: "kick", t: m.startup + m.active }), POSES.kickHit);
});
