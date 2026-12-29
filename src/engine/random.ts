/** Seeded mulberry32 generator whose state lives in the saved game state. */
export function nextRandom(holder: { rng: number }): number {
    holder.rng = (holder.rng + 0x6d2b79f5) | 0;
    let t = holder.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function pick<T>(holder: { rng: number }, items: T[]): T {
    return items[Math.floor(nextRandom(holder) * items.length)];
}
