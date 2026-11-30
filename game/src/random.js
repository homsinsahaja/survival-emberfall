// Emberfall Vale — a small seeded random generator. Every run that starts from
// the same seed deals the same vale, the same wolves and the same storms, so a
// screenshot scene can be replayed exactly and a play-test can be repeated.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a value in [min, max) from a generator function. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick an integer in [min, max] from a generator function. */
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one element of an array from a generator function. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
