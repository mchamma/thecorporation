import { describe, expect, it } from 'vitest';
import { SeaChart } from '../rendering/seaRoutes';

/** A sea 120 cells by 60 with a wall of land down the middle, open only at the bottom. */
function chart() {
    const cols = 120;
    const rows = 60;
    const water = new Uint8Array(cols * rows).fill(1);
    for (let y = 0; y < 50; y++) for (let x = 58; x < 62; x++) water[y * cols + x] = 0;
    return { sea: new SeaChart(water, cols, rows, 4), water, cols };
}

describe('sea lanes', () => {
    it('go round the land, never over it', () => {
        const { sea, water, cols } = chart();
        const lane = sea.route([[40, 40]], [[440, 40]])!;
        expect(lane.length).toBeGreaterThan(2);
        expect(lane[0]).toEqual([42, 42]);
        // Sampled closely along every leg, the lane is always on open water.
        for (let i = 1; i < lane.length; i++)
            for (let k = 0; k <= 10; k++) {
                const x = lane[i - 1][0] + ((lane[i][0] - lane[i - 1][0]) * k) / 10;
                const y = lane[i - 1][1] + ((lane[i][1] - lane[i - 1][1]) * k) / 10;
                expect(water[Math.floor(y / 4) * cols + Math.floor(x / 4)]).toBe(1);
            }
        // It had to go down to the gap.
        expect(Math.max(...lane.map((p) => p[1]))).toBeGreaterThan(200);
    });

    it('picks the nearer of two ports, and gives up when there is no way by sea', () => {
        const { sea } = chart();
        const lane = sea.route(
            [[40, 40]],
            [
                [440, 40],
                [100, 40]
            ]
        )!;
        expect(lane[lane.length - 1][0]).toBeLessThan(120);
        const cols = 20;
        const water = new Uint8Array(cols * 10).fill(1);
        for (let y = 0; y < 10; y++) water[y * cols + 10] = 0;
        expect(new SeaChart(water, cols, 10, 4).route([[8, 8]], [[70, 8]])).toBeNull();
    });
});
