// A simple player for tests: walk up to the nearest thug and kick, otherwise
// walk up the street.
export function bot(fight) {
  const { hero } = fight;
  const thugs = fight.fighters.filter((f) => f.team === "thug" && f.hp > 0 && f.state !== "down");
  if (!thugs.length) return { mz: fight.arena ? 0 : 1 };
  const gap = (f) => Math.hypot(f.x - hero.x, f.z - hero.z);
  const near = thugs.reduce((a, b) => (gap(b) < gap(a) ? b : a));
  if (gap(near) < 85) return { kick: true };
  const toward = (d) => (Math.abs(d) > 20 ? Math.sign(d) : 0);
  return { mx: toward(near.x - hero.x), mz: toward(near.z - hero.z) };
}
