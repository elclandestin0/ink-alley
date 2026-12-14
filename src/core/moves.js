// Move data. Times are in ticks (1/60 s), distances in world units.
// A move runs startup -> active -> recovery and can only hit while active.

export const MOVES = {
  punch: { startup: 4, active: 3, recovery: 9, reach: 80, damage: 8, push: 12, knockdown: false },
  kick: { startup: 9, active: 4, recovery: 17, reach: 92, damage: 14, push: 60, knockdown: true },
  jab: { startup: 20, active: 3, recovery: 18, reach: 78, damage: 6, push: 14, knockdown: false },
};

export const moveLength = (m) => m.startup + m.active + m.recovery;
