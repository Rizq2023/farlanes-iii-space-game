// A small seeded random source, so ?seed=N always deals the same sector. Nothing in the
// game calls Math.random directly: the sector, the asteroids and the events all come from
// here, which is what makes a screenshot reproducible and a play-test repeatable.

/** mulberry32: a short, well-tested generator for a 32-bit seed. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number between low and high, from the seeded source. */
export function range(random, low, high) {
  return low + random() * (high - low);
}

/** One item from a list, from the seeded source. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** A shuffled copy of a list, from the seeded source. */
export function shuffle(random, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
