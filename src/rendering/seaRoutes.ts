/**
 * Sea lanes that stay at sea. The map is read as a grid of cells, each open water or not, and a
 * lane is the cheapest path across open cells between two sets of ports, then straightened and
 * rounded so it looks like a course a ship would steer and not like a staircase.
 */
export class SeaChart {
    /** Dearer to sail right along a coast, so lanes stand off the land where there is room. */
    private coast: Uint8Array;

    constructor(
        /** 1 for open water, 0 for land or off the map; `cols` × `rows`, row by row. */
        private water: Uint8Array,
        private cols: number,
        private rows: number,
        /** Map units per cell. */
        private step: number
    ) {
        this.coast = new Uint8Array(water.length);
        for (let y = 0; y < rows; y++)
            for (let x = 0; x < cols; x++) {
                if (!water[y * cols + x]) continue;
                let near = false;
                for (let dy = -1; dy <= 1 && !near; dy++)
                    for (let dx = -1; dx <= 1; dx++) if (!this.open(x + dx, y + dy)) near = true;
                this.coast[y * cols + x] = near ? 1 : 0;
            }
    }

    private open(x: number, y: number): boolean {
        return x >= 0 && y >= 0 && x < this.cols && y < this.rows && this.water[y * this.cols + x] === 1;
    }

    /** The open cell nearest a point on the map, or -1 if there is none close by. */
    private snap(p: [number, number]): number {
        const cx = Math.floor(p[0] / this.step);
        const cy = Math.floor(p[1] / this.step);
        for (let r = 0; r <= 16; r++) {
            let best = -1;
            let bestD = Infinity;
            for (let dy = -r; dy <= r; dy++)
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !this.open(cx + dx, cy + dy)) continue;
                    const d = dx * dx + dy * dy;
                    if (d < bestD) [bestD, best] = [d, (cy + dy) * this.cols + cx + dx];
                }
            if (best >= 0) return best;
        }
        return -1;
    }

    /** Whether a ship can hold a straight course between two points without touching land. */
    private clear(a: [number, number], b: [number, number], ports: [number, number][] | null): boolean {
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (this.step * 0.5));
        for (let i = 0; i <= n; i++) {
            const t = n ? i / n : 0;
            const x = Math.floor((a[0] + (b[0] - a[0]) * t) / this.step);
            const y = Math.floor((a[1] + (b[1] - a[1]) * t) / this.step);
            if (!this.open(x, y)) return false;
            // Keep a cell of sea room, except close to a port. With no ports given, open water is enough.
            if (!ports || !this.coast[y * this.cols + x]) continue;
            const px = a[0] + (b[0] - a[0]) * t;
            const py = a[1] + (b[1] - a[1]) * t;
            if (!ports.some((q) => Math.hypot(q[0] - px, q[1] - py) < this.step * 3)) return false;
        }
        return true;
    }

    /**
     * The shortest lane from any of one region's ports to any of another's, as points on the map.
     * Null when the two cannot be joined by sea.
     */
    route(from: [number, number][], to: [number, number][]): [number, number][] | null {
        const size = this.cols * this.rows;
        const dist = new Float64Array(size).fill(Infinity);
        const prev = new Int32Array(size).fill(-1);
        const goals = new Set(to.map((p) => this.snap(p)).filter((i) => i >= 0));
        // A binary heap of [cost, cell].
        const heap: [number, number][] = [];
        const push = (item: [number, number]) => {
            heap.push(item);
            let i = heap.length - 1;
            while (i > 0) {
                const up = (i - 1) >> 1;
                if (heap[up][0] <= heap[i][0]) break;
                [heap[up], heap[i]] = [heap[i], heap[up]];
                i = up;
            }
        };
        const pop = (): [number, number] => {
            const top = heap[0];
            const last = heap.pop()!;
            if (heap.length) {
                heap[0] = last;
                let i = 0;
                for (;;) {
                    const l = i * 2 + 1;
                    const r = l + 1;
                    let m = i;
                    if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
                    if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
                    if (m === i) break;
                    [heap[m], heap[i]] = [heap[i], heap[m]];
                    i = m;
                }
            }
            return top;
        };
        for (const p of from) {
            const i = this.snap(p);
            if (i >= 0 && dist[i] > 0) {
                dist[i] = 0;
                push([0, i]);
            }
        }
        let end = -1;
        while (heap.length) {
            const [d, i] = pop();
            if (d > dist[i]) continue;
            if (goals.has(i)) {
                end = i;
                break;
            }
            const x = i % this.cols;
            const y = (i - x) / this.cols;
            for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) {
                    if ((!dx && !dy) || !this.open(x + dx, y + dy)) continue;
                    // No cutting a corner between two pieces of land.
                    if (dx && dy && (!this.open(x + dx, y) || !this.open(x, y + dy))) continue;
                    const j = (y + dy) * this.cols + x + dx;
                    const next = d + (dx && dy ? Math.SQRT2 : 1) * (this.coast[j] ? 3 : 1);
                    if (next < dist[j]) {
                        dist[j] = next;
                        prev[j] = i;
                        push([next, j]);
                    }
                }
        }
        if (end < 0) return null;
        const cells: [number, number][] = [];
        for (let i = end; i >= 0; i = prev[i])
            cells.push([((i % this.cols) + 0.5) * this.step, (Math.floor(i / this.cols) + 0.5) * this.step]);
        cells.reverse();
        // Straighten: from each point, steer for the farthest one that can be reached on one heading.
        const ends = [cells[0], cells[cells.length - 1]];
        const legs: [number, number][] = [cells[0]];
        for (let i = 0; i < cells.length - 1;) {
            // Reach forward a cell at a time: cheap, and good enough once the turns are rounded.
            let j = i + 1;
            while (j + 1 < cells.length && this.clear(cells[i], cells[j + 1], ends)) j++;
            legs.push(cells[j]);
            i = j;
        }
        // Round the turns, twice over, keeping both ports where they are.
        let pts = legs;
        for (let pass = 0; pass < 2; pass++) {
            const next: [number, number][] = [pts[0]];
            for (let i = 0; i < pts.length - 1; i++) {
                const [ax, ay] = pts[i];
                const [bx, by] = pts[i + 1];
                next.push(
                    [ax + (bx - ax) * 0.25, ay + (by - ay) * 0.25],
                    [ax + (bx - ax) * 0.75, ay + (by - ay) * 0.75]
                );
            }
            next.push(pts[pts.length - 1]);
            // Rounding a turn cuts its corner: if that would clip the land, keep the sharper course.
            if (next.some((q, i) => i > 0 && !this.clear(next[i - 1], q, null))) break;
            pts = next;
        }
        return pts;
    }
}
