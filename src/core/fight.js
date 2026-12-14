// The fight: fighters, hits and waves. Pure and deterministic.
// step(fight, input) advances exactly one tick; the same inputs always give
// the same fight.
//
// The street runs along +z, away from the reader. +x is to the right. A
// heading is in radians: 0 faces +z and a positive heading turns to the right.

import { MOVES, moveLength } from "./moves.js";

export const TICKS = 60;
export const STREET = { length: 2600, half: 210 };
export const WAVES = [
  { at: 420, thugs: 2 },
  { at: 1350, thugs: 3 },
];
export const ARENA = { back: 220, front: 520 }; // how far you can go either side of a wave's start
export const ARC = (50 * Math.PI) / 180; // a move hits this far either side of the heading
export const BODY = 36; // closest two standing fighters get
export const HURT = 18;
export const DOWN = 50;
const SLIDE = 0.8; // share of a push's speed kept each tick
const TURN = 0.3; // radians per tick
const AIM = 130; // the hero turns to a thug this close when attacking
const ATTACKERS = 2; // thugs that close in at once; the rest hang back
const COOLDOWN = 70;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const gap = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const headingTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function fighter(id, team, x, z, heading, hp, speed) {
  return { id, team, x, z, heading, hp, maxHp: hp, speed, state: "idle", t: 0, move: null, landed: [], slideX: 0, slideZ: 0, wait: 0, steps: 0 };
}

export function createFight() {
  const hero = fighter(0, "hero", 0, 80, 0, 100, 3.6);
  return { tick: 0, status: "fight", hero, fighters: [hero], wave: 0, arena: null, nextId: 1, events: [] };
}

function enter(f, state, move = null) {
  f.state = state;
  f.t = 0;
  f.move = move;
  f.landed = [];
}

const free = (f) => f.state === "idle" || f.state === "walk";
const standing = (f) => f.state !== "down" && f.state !== "out";

function turn(f, heading) {
  f.heading = wrap(f.heading + clamp(wrap(heading - f.heading), -TURN, TURN));
}

function walk(f, dx, dz) {
  const d = Math.hypot(dx, dz);
  if (d > 0) {
    const pace = Math.min(f.speed, d);
    f.x += (dx / d) * pace;
    f.z += (dz / d) * pace;
    f.steps++;
    if (f.state !== "walk") enter(f, "walk");
  } else if (f.state !== "idle") enter(f, "idle");
}

function strike(fight, f) {
  const m = MOVES[f.move];
  for (const foe of fight.fighters) {
    if (foe.team === f.team || !standing(foe) || f.landed.includes(foe.id)) continue;
    const heading = headingTo(f, foe);
    if (gap(f, foe) > m.reach || Math.abs(wrap(heading - f.heading)) > ARC) continue;
    f.landed.push(foe.id);
    foe.hp = Math.max(0, foe.hp - m.damage);
    foe.heading = wrap(heading + Math.PI);
    foe.slideX = Math.sin(heading) * m.push * (1 - SLIDE);
    foe.slideZ = Math.cos(heading) * m.push * (1 - SLIDE);
    enter(foe, m.knockdown || foe.hp === 0 ? "down" : "hurt");
    fight.events.push({ type: foe.hp === 0 ? "ko" : "hit", move: f.move, by: f.id, to: foe.id, x: foe.x, z: foe.z });
  }
}

// Timed states: attacking, reeling, on the ground.
function advance(fight, f) {
  f.t++;
  f.x += f.slideX;
  f.z += f.slideZ;
  f.slideX *= SLIDE;
  f.slideZ *= SLIDE;
  if (f.state === "attack") {
    const m = MOVES[f.move];
    if (f.t > m.startup && f.t <= m.startup + m.active) strike(fight, f);
    if (f.t >= moveLength(m)) enter(f, "idle");
  } else if (f.state === "hurt" && f.t >= HURT) enter(f, "idle");
  else if (f.state === "down" && f.t >= DOWN) enter(f, f.hp > 0 ? "idle" : "out");
}

function steerHero(f, input, thugs) {
  if (!free(f)) return;
  const move = input.kick ? "kick" : input.punch ? "punch" : null;
  if (move) {
    const near = thugs.filter((t) => standing(t) && gap(f, t) <= AIM).sort((a, b) => gap(f, a) - gap(f, b))[0];
    if (near) f.heading = headingTo(f, near);
    enter(f, "attack", move);
    return;
  }
  const mx = Math.sign(input.mx || 0);
  const mz = Math.sign(input.mz || 0);
  if (mx || mz) turn(f, Math.atan2(mx, mz));
  walk(f, mx * 1000, mz * 1000);
}

// The first two thugs come at the hero from ahead, one on each side, so both
// stay in view. The others wait further up the street.
function steerThug(f, hero, rank, leadSide) {
  if (f.wait > 0) f.wait--;
  if (!free(f)) return;
  const attacking = rank < ATTACKERS;
  turn(f, headingTo(f, hero));
  if (attacking && f.wait === 0 && standing(hero) && gap(f, hero) <= MOVES.jab.reach - 8) {
    f.heading = headingTo(f, hero);
    enter(f, "attack", "jab");
    f.wait = COOLDOWN;
    return;
  }
  const side = rank % 2 ? -leadSide : leadSide;
  const x = clamp(hero.x + side * (attacking ? 48 : 130), -STREET.half, STREET.half);
  const z = hero.z + (attacking ? 42 : 260);
  const far = Math.hypot(x - f.x, z - f.z) > f.speed * 2;
  walk(f, far ? x - f.x : 0, far ? z - f.z : 0);
}

// Standing thugs never overlap the hero or each other. Only thugs give way.
function separate(fight) {
  const up = fight.fighters.filter(standing);
  for (const f of up) {
    if (f === fight.hero) continue;
    for (const other of up) {
      const d = gap(other, f);
      if (other === f || d >= BODY) continue;
      const heading = d > 0 ? headingTo(other, f) : 0;
      f.x = other.x + Math.sin(heading) * BODY;
      f.z = other.z + Math.cos(heading) * BODY;
    }
  }
}

function runWaves(fight) {
  const next = WAVES[fight.wave];
  if (!fight.arena && next && fight.hero.z >= next.at) {
    fight.arena = { from: next.at - ARENA.back, to: next.at + ARENA.front };
    for (let i = 0; i < next.thugs; i++) {
      fight.fighters.push(fighter(fight.nextId++, "thug", [-130, 130, 0][i % 3], fight.arena.to + 40 + i * 50, Math.PI, 30, 2.1));
    }
    fight.events.push({ type: "wave", number: fight.wave + 1 });
  } else if (fight.arena && fight.fighters.length === 1) {
    fight.arena = null;
    fight.wave++;
    fight.events.push({ type: "clear", number: fight.wave });
  }
}

export function step(fight, input = {}) {
  fight.events = [];
  if (fight.status !== "fight") return fight;
  fight.tick++;
  const { hero } = fight;

  const thugs = fight.fighters.filter((f) => f.team === "thug" && f.hp > 0);
  steerHero(hero, input, thugs);
  const leadSide = thugs.length ? Math.sign(thugs[0].x - hero.x) || 1 : 1;
  thugs.forEach((f, rank) => steerThug(f, hero, rank, leadSide));
  for (const f of fight.fighters) advance(fight, f);
  separate(fight);

  for (const f of fight.fighters) f.x = clamp(f.x, -STREET.half, STREET.half);
  hero.z = clamp(hero.z, fight.arena?.from ?? 40, fight.arena?.to ?? STREET.length);
  fight.fighters = fight.fighters.filter((f) => f === hero || f.state !== "out");
  runWaves(fight);

  if (hero.state === "out") fight.status = "lost";
  else if (fight.wave === WAVES.length && hero.z >= STREET.length - 80) fight.status = "won";
  return fight;
}
