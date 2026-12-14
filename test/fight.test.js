import test from "node:test";
import assert from "node:assert/strict";
import { BODY, DOWN, HURT, STREET, WAVES, createFight, step } from "../src/core/fight.js";
import { MOVES, moveLength } from "../src/core/moves.js";
import { bot } from "./support/bot.js";

const run = (fight, ticks, input = {}) => {
  const events = [];
  for (let i = 0; i < ticks; i++) events.push(...step(fight, typeof input === "function" ? input(fight) : input).events);
  return events;
};

// Wave one with a single thug that has been told to wait, `dist` from the hero
// in the direction `heading`.
function duel(dist = 60, heading = 0) {
  const fight = createFight();
  fight.hero.z = WAVES[0].at;
  step(fight);
  const thug = fight.fighters[1];
  fight.fighters = [fight.hero, thug];
  Object.assign(thug, { x: fight.hero.x + Math.sin(heading) * dist, z: fight.hero.z + Math.cos(heading) * dist, wait: 1000 });
  return { fight, hero: fight.hero, thug };
}

test("the hero walks in any direction at one speed and stays on the street", () => {
  const straight = createFight();
  const z = straight.hero.z;
  run(straight, 10, { mz: 1 });
  assert.ok(Math.abs(straight.hero.z - z - 36) < 1e-9);
  assert.equal(straight.hero.heading, 0);

  const diagonal = createFight();
  run(diagonal, 10, { mx: 1, mz: 1 });
  assert.ok(Math.abs(Math.hypot(diagonal.hero.x, diagonal.hero.z - z) - 36) < 1e-9);
  assert.ok(Math.abs(diagonal.hero.heading - Math.PI / 4) < 1e-9);

  run(diagonal, 300, { mx: 1, mz: -1 });
  assert.deepEqual([diagonal.hero.x, diagonal.hero.z], [STREET.half, 40]);
});

test("a punch hits once, on its first active tick", () => {
  const { fight, thug } = duel();
  assert.deepEqual(run(fight, MOVES.punch.startup, { punch: true }), []);
  const [hit] = run(fight, 1);
  assert.deepEqual([hit.type, hit.move, hit.to], ["hit", "punch", thug.id]);
  assert.deepEqual(run(fight, moveLength(MOVES.punch)), []);
  assert.equal(thug.hp, thug.maxHp - MOVES.punch.damage);
});

test("attacking turns the hero to a thug nearby, whichever side it is on", () => {
  for (const heading of [0, 1.5, -1.5, 3]) {
    const { fight, hero, thug } = duel(60, heading);
    run(fight, MOVES.punch.startup + 1, { punch: true });
    assert.equal(thug.hp, thug.maxHp - MOVES.punch.damage, `heading ${heading}`);
    assert.ok(Math.abs(Math.cos(hero.heading - heading) - 1) < 0.02);
  }
});

test("a hit needs the reach and the arc", () => {
  const far = duel(200);
  run(far.fight, 1, { kick: true });
  far.thug.x = far.hero.x;
  far.thug.z = far.hero.z + MOVES.kick.reach + 20 + far.thug.speed * moveLength(MOVES.kick); // it walks closer meanwhile
  run(far.fight, MOVES.kick.startup + MOVES.kick.active);
  assert.equal(far.thug.hp, far.thug.maxHp, "out of reach");

  const behind = duel(60);
  run(behind.fight, 1, { kick: true });
  behind.hero.heading = Math.PI;
  run(behind.fight, MOVES.kick.startup + MOVES.kick.active);
  assert.equal(behind.thug.hp, behind.thug.maxHp, "behind the hero");
});

test("a punch staggers, a kick knocks down and the thug gets up again", () => {
  const a = duel();
  run(a.fight, MOVES.punch.startup + 1, { punch: true });
  assert.equal(a.thug.state, "hurt");
  run(a.fight, HURT + 1);
  assert.notEqual(a.thug.state, "hurt");

  const b = duel();
  const before = b.thug.z;
  run(b.fight, MOVES.kick.startup + 1, { kick: true });
  assert.equal(b.thug.state, "down");
  const hp = b.thug.hp;
  b.thug.slideZ = 0;
  run(b.fight, 34, { punch: true });
  assert.equal(b.thug.hp, hp, "fighters on the ground can't be hit");
  assert.ok(b.thug.z > before, "pushed away from the hero");
  run(b.fight, DOWN);
  assert.notEqual(b.thug.state, "down");
});

test("a thug with no health is knocked out and removed", () => {
  const { fight, thug } = duel();
  thug.hp = 1;
  const events = run(fight, MOVES.punch.startup + DOWN + 2, { punch: true });
  assert.ok(events.some((e) => e.type === "ko" && e.to === thug.id));
  assert.ok(!fight.fighters.includes(thug));
});

test("standing thugs keep clear of the hero and come at them from ahead", () => {
  const fight = createFight();
  fight.hero.z = WAVES[1].at;
  fight.wave = 1;
  run(fight, 400, () => ({}));
  const { hero } = fight;
  const thugs = fight.fighters.filter((f) => f.team === "thug");
  assert.equal(thugs.length, WAVES[1].thugs);
  for (const t of thugs) {
    assert.ok(Math.hypot(t.x - hero.x, t.z - hero.z) >= BODY - 1e-6);
    assert.ok(t.z > hero.z, "a thug behind the hero would be off camera");
  }
});

test("a wave closes the street until it is cleared", () => {
  const fight = createFight();
  fight.hero.z = WAVES[0].at;
  assert.ok(step(fight).events.some((e) => e.type === "wave"));
  assert.equal(fight.fighters.length, 1 + WAVES[0].thugs);
  fight.hero.z = 5000;
  step(fight);
  assert.equal(fight.hero.z, fight.arena.to);
  fight.fighters = [fight.hero];
  assert.ok(step(fight).events.some((e) => e.type === "clear"));
  assert.equal(fight.arena, null);
});

test("standing still loses, and the bot clears the street", () => {
  const idle = createFight();
  idle.hero.z = WAVES[0].at;
  run(idle, 60 * 60);
  assert.equal(idle.status, "lost");

  const played = createFight();
  run(played, 60 * 120, bot);
  assert.equal(played.status, "won");
  assert.equal(played.wave, WAVES.length);
  assert.ok(played.hero.hp > 0);
});

test("the same inputs give the same fight", () => {
  const a = createFight();
  const b = createFight();
  run(a, 1500, bot);
  run(b, 1500, bot);
  assert.deepEqual(a, b);
});
