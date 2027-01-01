import { geoCentroid, geoContains, geoNaturalEarth1, geoPath, type GeoProjection } from 'd3-geo';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { feature, merge } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import topology from 'world-atlas/countries-110m.json';
import { PORTS } from '../data/ports';
import { regionOfCountry } from '../data/regionMap';

const WORLD_W = 2000;
const WORLD_H = 1000;
const OCEAN = 0x0b1118;
const NEUTRAL = 0x1f2630;
const BORDER = 0x0b1118;
const MAX_ZOOM = 10;
const LABEL_ZOOM = 1.7;

type CountryFeature = Feature<Polygon | MultiPolygon, { name: string }>;

export interface MapCallbacks {
    onSelect(id: string | null): void;
    onHover(id: string | null, name: string, x: number, y: number): void;
}

export interface CountryLabel {
    short: string;
    long: string;
    /** Always visible, even when zoomed out. */
    pinned: boolean;
    /** A row of coloured dots with a figure each, shown under the label: who holds what here. */
    shares?: { color: number; text: string }[];
    /** The company's mark before the name: its initial on a badge in its colour. Marks its headquarters. */
    logo?: { color: number; letter: string };
}

/** Something travelling from one region's centre to another's: the company jet, or ships carrying stock. */
export interface Flight {
    kind: 'jet' | 'ship';
    from: string;
    to: string;
    /** Ships only: how many are on the route at once (more stock, more ships). */
    count?: number;
    /** The jet only: the company's mark and a caption carried above it. */
    logo?: { color: number; letter: string };
    label?: string;
}

/** One trip takes this long in real time; the jet then waits before setting off again. Ships never stop. */
const TRIP_MS = { jet: 5200, ship: 16000 };
const JET_WAIT_MS = 1400;
const SEA = 0x7fd1ff;

/** The company jet, nose to the right, about 22 screen pixels long. */
function drawJet(): Graphics {
    return new Graphics()
        .poly(
            [
                11, 0, 6, -1.6, 1, -1.8, -4, -9, -7, -9, -4.5, -1.8, -9, -1.6, -11, -5, -12.5, -5, -11.5, 0, -12.5, 5,
                -11, 5, -9, 1.6, -4.5, 1.8, -7, 9, -4, 9, 1, 1.8, 6, 1.6
            ],
            true
        )
        .fill(0xffffff)
        .stroke({ width: 1.2, color: 0x0b1118, join: 'round' });
}

/** A container ship seen from the side, bow to the right, about 20 screen pixels long. */
function drawShip(): Graphics {
    return (
        new Graphics()
            // Hull
            .poly([-10, 0, 10, 0, 7.5, 4.5, -8.5, 4.5], true)
            .fill(0xdfe7ee)
            .stroke({ width: 1.2, color: 0x0b1118, join: 'round' })
            // Containers and the bridge at the stern
            .rect(-3.5, -3.5, 4, 3.5)
            .fill(0xf5a623)
            .rect(1, -3.5, 4, 3.5)
            .fill(SEA)
            .rect(-8.5, -5.5, 3.5, 5.5)
            .fill(0xffffff)
            .stroke({ width: 1, color: 0x0b1118, join: 'round' })
    );
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
/** Size of the company mark on the map, in screen pixels. */
const LOGO = 18;

/** The player's company mark: the first letter of the company's name on a rounded badge in its colour. */
function drawLogo(box: Container, color: number, letter: string): void {
    for (const old of box.removeChildren()) old.destroy();
    const r = LOGO / 2;
    const badge = new Graphics().roundRect(-r, -r, LOGO, LOGO, 5).fill(color).stroke({ width: 1.5, color: 0xffffff });
    const text = new Text({
        text: letter,
        style: { fontFamily: FONT, fontSize: 12, fontWeight: '800', fill: 0xffffff },
        resolution: 2
    });
    text.anchor.set(0.5);
    box.addChild(badge, text);
}

/** A small national flag, simplified to its bands and crosses, with its top-left corner at (x, y). */
function drawFlag(g: Graphics, code: string, x: number, y: number, w: number, h: number): void {
    const band = (i: number, n: number, color: number, upright = false) =>
        upright ? g.rect(x + (i * w) / n, y, w / n, h).fill(color) : g.rect(x, y + (i * h) / n, w, h / n).fill(color);
    const cross = (field: number, arm: number) => {
        g.rect(x, y, w, h).fill(field);
        g.rect(x + w * 0.28, y, w * 0.2, h).fill(arm);
        g.rect(x, y + h * 0.38, w, h * 0.24).fill(arm);
    };
    switch (code) {
        case 'de':
            [0x1a1a1a, 0xd00000, 0xffce00].forEach((c, i) => band(i, 3, c));
            break;
        case 'nl':
            [0xae1c28, 0xffffff, 0x21468b].forEach((c, i) => band(i, 3, c));
            break;
        case 'fr':
            [0x0055a4, 0xffffff, 0xef4135].forEach((c, i) => band(i, 3, c, true));
            break;
        case 'mx':
            [0x006847, 0xffffff, 0xce1126].forEach((c, i) => band(i, 3, c, true));
            g.circle(x + w / 2, y + h / 2, h * 0.16).fill(0x8a5a2b);
            break;
        case 'ca':
            g.rect(x, y, w, h).fill(0xffffff);
            g.rect(x, y, w * 0.25, h).fill(0xd52b1e);
            g.rect(x + w * 0.75, y, w * 0.25, h).fill(0xd52b1e);
            g.poly([
                x + w / 2,
                y + h * 0.18,
                x + w * 0.62,
                y + h / 2,
                x + w / 2,
                y + h * 0.82,
                x + w * 0.38,
                y + h / 2
            ]).fill(0xd52b1e);
            break;
        case 'se':
            cross(0x006aa7, 0xfecc00);
            break;
        case 'fi':
            cross(0xffffff, 0x003580);
            break;
        case 'gb':
            g.rect(x, y, w, h).fill(0x012169);
            g.moveTo(x, y)
                .lineTo(x + w, y + h)
                .moveTo(x + w, y)
                .lineTo(x, y + h)
                .stroke({ width: 1.6, color: 0xffffff });
            g.rect(x + w * 0.4, y, w * 0.2, h).fill(0xffffff);
            g.rect(x, y + h * 0.35, w, h * 0.3).fill(0xffffff);
            g.rect(x + w * 0.45, y, w * 0.1, h).fill(0xc8102e);
            g.rect(x, y + h * 0.42, w, h * 0.16).fill(0xc8102e);
            break;
        default:
            // The United States: stripes and a blue canton.
            for (let i = 0; i < 5; i++) band(i, 5, i % 2 ? 0xffffff : 0xb22234);
            g.rect(x, y, w * 0.45, h * 0.6).fill(0x3c3b6e);
    }
    g.rect(x, y, w, h).stroke({ width: 0.75, color: 0x0b1118 });
}

/** The headquarters: a small office block in the company's colour, flying its country's flag. The city is at (0, 0). */
function drawHq(box: Container, color: number, letter: string, flag: string): void {
    for (const old of box.removeChildren()) old.destroy();
    const g = new Graphics();
    // The block, standing on the city.
    g.roundRect(-8, -18, 16, 18, 2).fill(color).stroke({ width: 1.5, color: 0xffffff });
    // The pole on its roof, and the flag.
    g.moveTo(6, -18).lineTo(6, -33).stroke({ width: 1.5, color: 0xffffff });
    drawFlag(g, flag, 7, -33, 13, 9);
    const text = new Text({
        text: letter,
        style: { fontFamily: FONT, fontSize: 11, fontWeight: '800', fill: 0xffffff },
        resolution: 2
    });
    text.anchor.set(0.5);
    text.position.set(0, -9);
    box.addChild(g, text);
}

function polygonsOf(f: CountryFeature): Position[][][] {
    return f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
}

/** GPU world map. Geometry is built once; per-tick updates only change tints and label text. */
export class WorldMapRenderer {
    private app = new Application();
    private world = new Container();
    private selection = new Graphics();
    private labelLayer = new Container();
    /** Routes for the jet and for ships: a dotted arc each, and whatever is travelling on top. */
    private routeLayer = new Graphics();
    private jetLayer = new Container();
    private hqNode = new Container();
    private hqKey = '';
    private centers = new Map<string, [number, number]>();
    private flights: {
        key: string;
        kind: Flight['kind'];
        from: string;
        to: string;
        /** Where this one is on its lap, in milliseconds. */
        t: number;
        /** Moves along the route; the body inside it turns to face the way it is going. */
        node: Container;
        body: Graphics;
    }[] = [];
    private flying = true;
    /** The ports each sea lane runs between, worked out once. */
    private lanes = new Map<string, [number, number][]>();
    private fills = new Map<string, Graphics>();
    private labels = new Map<string, Text>();
    private labelData = new Map<string, CountryLabel>();
    /** The share rows under the labels, and what each was last drawn from. */
    private chips = new Map<string, Container>();
    private chipKeys = new Map<string, string>();
    /** The company's mark beside its home region's name. */
    private logos = new Map<string, Container>();
    private logoKeys = new Map<string, string>();
    private features: CountryFeature[] = [];
    private outlines = new Map<string, number[][]>();
    private projection: GeoProjection = geoNaturalEarth1();
    private host: HTMLElement | null = null;
    private observer: ResizeObserver | null = null;
    private pointers = new Map<number, { x: number; y: number }>();
    private dragDistance = 0;
    private pinchStart = 0;
    private minScale = 1;
    private selectedId: string | null = null;
    private hoverQueued = false;
    private ready = false;
    private destroyed = false;

    async init(host: HTMLElement, playableIds: string[], callbacks: MapCallbacks): Promise<void> {
        this.host = host;
        await this.app.init({
            background: OCEAN,
            antialias: true,
            autoDensity: true,
            resolution: Math.min(window.devicePixelRatio || 1, 2),
            preference: 'webgl',
            width: host.clientWidth || 800,
            height: host.clientHeight || 600
        });
        if (this.destroyed) {
            this.app.destroy(true);
            return;
        }
        host.appendChild(this.app.canvas);
        this.app.canvas.style.touchAction = 'none';
        this.app.canvas.style.display = 'block';

        // Countries are merged into one shape per playable region, so internal borders disappear.
        const topo = topology as unknown as Topology;
        const countries = (topology.objects.countries as GeometryCollection<{ name: string }>).geometries;
        const parts: { region: string | null; geometry: unknown }[] = [];
        for (const g of countries) {
            const region = regionOfCountry(
                g.id === undefined ? undefined : String(g.id),
                (g.properties as { name?: string } | undefined)?.name ?? ''
            );
            // A country with territory across the Atlantic (French Guiana) is split by landmass.
            if (region === 'eu' && g.type === 'MultiPolygon') {
                for (const arcs of g.arcs) {
                    const piece = { type: 'Polygon' as const, arcs };
                    const [lon] = geoCentroid(feature(topo, piece as never) as never);
                    parts.push({ region: lon < -30 ? 'sa' : 'eu', geometry: piece });
                }
            } else parts.push({ region, geometry: g });
        }
        this.features = playableIds.map((regionId) => ({
            type: 'Feature',
            id: regionId,
            properties: { name: regionId },
            geometry: merge(topo, parts.filter((x) => x.region === regionId).map((x) => x.geometry) as never[])
        }));
        this.projection = geoNaturalEarth1().fitExtent(
            [
                [10, 10],
                [WORLD_W - 10, WORLD_H - 10]
            ],
            { type: 'Sphere' }
        );

        this.buildGeometry(new Set(playableIds));
        this.world.addChild(this.selection, this.routeLayer, this.hqNode, this.labelLayer, this.jetLayer);
        this.app.ticker.add((ticker) => this.fly(ticker.deltaMS));
        this.app.stage.addChild(this.world);

        this.bindInput(callbacks);
        this.observer = new ResizeObserver(() => this.resize());
        this.observer.observe(host);
        this.ready = true;
        this.resize(true);
    }

    private project(ring: Position[]): number[] {
        const flat: number[] = [];
        for (const point of ring) {
            const p = this.projection(point as [number, number]);
            if (p) flat.push(p[0], p[1]);
        }
        return flat;
    }

    /**
     * Project an outer ring through d3's path pipeline so rings that cross the antimeridian
     * are clipped into separate screen polygons instead of smearing across the map.
     */
    private projectClipped(ring: Position[]): number[][] {
        const parts: number[][] = [];
        const sink = {
            moveTo: (x: number, y: number) => parts.push([x, y]),
            lineTo: (x: number, y: number) => parts[parts.length - 1]?.push(x, y),
            closePath: () => {},
            arc: () => {},
            rect: () => {},
            quadraticCurveTo: () => {},
            bezierCurveTo: () => {},
            arcTo: () => {}
        };
        geoPath(
            this.projection,
            sink as unknown as CanvasRenderingContext2D
        )({
            type: 'Polygon',
            coordinates: [ring]
        });
        return parts.filter((part) => part.length >= 6);
    }

    private buildGeometry(playable: Set<string>): void {
        const borders = new Graphics();
        const path = geoPath(this.projection);
        const fillLayer = new Container();

        for (const f of this.features) {
            const id = String(f.id);
            const g = new Graphics();
            const outline: number[][] = [];
            this.outlines.set(id, outline);
            let largest: Polygon | null = null;
            let largestArea = -1;
            for (const rings of polygonsOf(f)) {
                const parts = this.projectClipped(rings[0]);
                if (!parts.length) continue;
                for (const part of parts) {
                    g.poly(part, true).fill(0xffffff);
                    borders.poly(part, true).stroke({ width: 0.6, color: BORDER, alpha: 0.9 });
                    outline.push(part);
                }
                for (const hole of rings.slice(1)) {
                    const pts = this.project(hole);
                    if (pts.length >= 6) g.poly(pts, true).cut();
                }
                const polygon: Polygon = { type: 'Polygon', coordinates: rings };
                const area = path.area(polygon);
                if (area > largestArea) {
                    largestArea = area;
                    largest = polygon;
                }
            }
            g.tint = NEUTRAL;
            this.fills.set(id, g);
            fillLayer.addChild(g);

            if (playable.has(id) && largest) {
                const [cx, cy] = path.centroid(largest);
                this.centers.set(id, [cx, cy]);
                const label = new Text({
                    text: '',
                    style: {
                        fontFamily: FONT,
                        fontSize: 12,
                        fontWeight: '600',
                        fill: 0xffffff,
                        stroke: { color: 0x0b1118, width: 3, join: 'round' }
                    },
                    resolution: 2
                });
                label.anchor.set(0.5);
                label.position.set(cx, cy);
                this.labels.set(id, label);
                const chips = new Container();
                chips.position.set(cx, cy);
                this.chips.set(id, chips);
                const logo = new Container();
                logo.position.set(cx, cy);
                logo.visible = false;
                this.logos.set(id, logo);
                this.labelLayer.addChild(label, chips, logo);
            }
        }
        this.world.addChild(fillLayer, borders);
    }

    /** Update fills. Ids not listed fall back to the neutral colour. */
    setColors(colors: Record<string, number>): void {
        if (!this.ready) return;
        for (const [id, g] of this.fills) {
            const next = colors[id] ?? NEUTRAL;
            if (g.tint !== next) g.tint = next;
        }
    }

    setLabels(labels: Record<string, CountryLabel>): void {
        if (!this.ready) return;
        this.labelData = new Map(Object.entries(labels));
        this.refreshLabels();
    }

    setSelected(id: string | null): void {
        this.selectedId = id;
        if (this.ready) {
            this.drawSelection();
            this.refreshLabels();
        }
    }

    private refreshLabels(): void {
        const zoom = this.world.scale.x / this.minScale;
        const inverse = 1 / this.world.scale.x;
        this.hqNode.scale.set(inverse);
        for (const [id, text] of this.labels) {
            const data = this.labelData.get(id);
            const detailed = zoom >= LABEL_ZOOM;
            text.visible = !!data && (detailed || data.pinned || id === this.selectedId);
            if (!data || !text.visible) continue;
            const next = detailed || id === this.selectedId ? data.long : data.short;
            if (text.text !== next) text.text = next;
            text.scale.set(inverse);
        }
        for (const [id, logo] of this.logos) {
            const mark = this.labelData.get(id)?.logo;
            const text = this.labels.get(id);
            logo.visible = !!mark && !!text?.visible;
            if (!mark || !logo.visible || !text) continue;
            const key = `${mark.color}:${mark.letter}`;
            if (this.logoKeys.get(id) !== key) {
                this.logoKeys.set(id, key);
                drawLogo(logo, mark.color, mark.letter);
            }
            logo.scale.set(inverse);
            // Just left of the name, which is centred on the region; the name makes room by sitting a little right.
            const half = text.width / 2;
            logo.x = text.x - half - inverse;
            text.pivot.x = -LOGO / 2 - 3;
        }
        for (const [id, text] of this.labels) if (this.labelData.get(id)?.logo === undefined) text.pivot.x = 0;
        for (const [id, box] of this.chips) {
            const shares = this.labelData.get(id)?.shares ?? [];
            const key = JSON.stringify(shares);
            if (this.chipKeys.get(id) !== key) {
                this.chipKeys.set(id, key);
                this.drawChips(box, shares);
            }
            box.visible = shares.length > 0;
            box.scale.set(inverse);
        }
    }

    /** Mark the headquarters city with the company's building and its country's flag; null removes it. */
    setHq(mark: { at: [number, number]; color: number; letter: string; flag: string } | null): void {
        if (!this.ready) return;
        const key = mark ? `${mark.at}:${mark.color}:${mark.letter}:${mark.flag}` : '';
        if (key === this.hqKey) return;
        this.hqKey = key;
        const at = mark ? this.projection(mark.at) : null;
        this.hqNode.visible = !!mark && !!at;
        if (!mark || !at) return;
        this.hqNode.position.set(at[0], at[1]);
        drawHq(this.hqNode, mark.color, mark.letter, mark.flag);
        this.hqNode.scale.set(1 / this.world.scale.x);
    }

    /**
     * What is travelling, and whether time is running. Anything still wanted stays where it is on its
     * route; anything no longer wanted is removed.
     */
    setFlights(routes: Flight[], moving: boolean): void {
        if (!this.ready) return;
        this.flying = moving;
        const wanted = routes
            .filter((r) => this.centers.has(r.from) && this.centers.has(r.to) && r.from !== r.to)
            .flatMap((r) => {
                const n = r.kind === 'ship' ? Math.max(1, r.count ?? 1) : 1;
                return Array.from({ length: n }, (_, i) => ({
                    ...r,
                    key: `${r.kind}:${r.from}>${r.to}#${i}/${n}:${r.label ?? ''}:${r.logo?.letter ?? ''}${r.logo?.color ?? ''}`,
                    // Ships on one route are spread along it.
                    start: (TRIP_MS[r.kind] * i) / n
                }));
            });
        const keys = new Set(wanted.map((r) => r.key));
        for (const f of this.flights.filter((x) => !keys.has(x.key))) f.node.destroy({ children: true });
        this.flights = this.flights.filter((x) => keys.has(x.key));
        for (const r of wanted) {
            if (this.flights.some((x) => x.key === r.key)) continue;
            const node = new Container();
            const body = r.kind === 'jet' ? drawJet() : drawShip();
            node.addChild(body);
            if (r.kind === 'jet' && (r.label || r.logo)) node.addChild(this.drawTag(r.logo, r.label));
            this.jetLayer.addChild(node);
            this.flights.push({ key: r.key, kind: r.kind, from: r.from, to: r.to, t: r.start, node, body });
        }
        this.drawRoutes();
        this.fly(0);
    }

    /** The caption carried above the jet: the company's mark and who is on board. It does not turn with the jet. */
    private drawTag(logo: Flight['logo'], label = ''): Container {
        const tag = new Container();
        const text = new Text({
            text: label,
            style: {
                fontFamily: FONT,
                fontSize: 11,
                fontWeight: '700',
                fill: 0xffffff,
                stroke: { color: 0x0b1118, width: 3, join: 'round' }
            },
            resolution: 2
        });
        text.anchor.set(0, 0.5);
        const mark = new Container();
        if (logo) {
            drawLogo(mark, logo.color, logo.letter);
            mark.scale.set(0.78);
        }
        const markWidth = logo ? LOGO * 0.78 + 4 : 0;
        const width = markWidth + text.width;
        mark.x = -width / 2 + (LOGO * 0.78) / 2;
        text.x = -width / 2 + markWidth;
        tag.addChild(mark, text);
        tag.y = -24;
        return tag;
    }

    /** Where a sea lane starts and ends: the two regions' ports that lie closest to each other. */
    private seaLane(from: string, to: string): [number, number][] {
        const key = `${from}>${to}`;
        const known = this.lanes.get(key);
        if (known) return known;
        const ports = (id: string): [number, number][] => {
            const list = (PORTS[id] ?? []).map((p) => this.projection(p)).filter((p): p is [number, number] => !!p);
            return list.length ? list : [this.centers.get(id)!];
        };
        let best: [number, number][] = [];
        let shortest = Infinity;
        for (const a of ports(from))
            for (const b of ports(to)) {
                const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
                if (d < shortest) [shortest, best] = [d, [a, b]];
            }
        this.lanes.set(key, best);
        return best;
    }

    /**
     * A point on a route and the way it is heading there. The jet's arc bows toward the top of the map;
     * the sea lane bows the other way, so the two never sit on top of each other.
     */
    private along(kind: Flight['kind'], from: string, to: string, t: number): { x: number; y: number; angle: number } {
        const [[ax, ay], [bx, by]] =
            kind === 'ship' ? this.seaLane(from, to) : [this.centers.get(from)!, this.centers.get(to)!];
        const bow = Math.hypot(bx - ax, by - ay) * (kind === 'jet' ? 0.22 : -0.16);
        const cx = (ax + bx) / 2;
        const cy = (ay + by) / 2 - bow;
        const u = 1 - t;
        return {
            x: u * u * ax + 2 * u * t * cx + t * t * bx,
            y: u * u * ay + 2 * u * t * cy + t * t * by,
            angle: Math.atan2(2 * u * (cy - ay) + 2 * t * (by - cy), 2 * u * (cx - ax) + 2 * t * (bx - cx))
        };
    }

    /** The dotted routes, redrawn when they or the zoom change so the dots keep their size on screen. */
    private drawRoutes(): void {
        this.routeLayer.clear();
        const r = 1.4 / this.world.scale.x;
        const drawn = new Set<string>();
        for (const f of this.flights) {
            const route = `${f.kind}:${f.from}>${f.to}`;
            if (drawn.has(route)) continue;
            drawn.add(route);
            for (let i = 1; i < 28; i++) {
                const p = this.along(f.kind, f.from, f.to, i / 28);
                this.routeLayer
                    .circle(p.x, p.y, r)
                    .fill({ color: f.kind === 'jet' ? 0xffffff : SEA, alpha: f.kind === 'jet' ? 0.45 : 0.3 });
            }
        }
    }

    /** Each frame: move everything along its route. Real time, so it reads the same at any game speed. */
    private fly(ms: number): void {
        if (!this.flights.length) return;
        const inverse = 1 / this.world.scale.x;
        for (const f of this.flights) {
            const trip = TRIP_MS[f.kind];
            const lap = trip + (f.kind === 'jet' ? JET_WAIT_MS : 0);
            if (this.flying) f.t = (f.t + ms) % lap;
            const t = Math.min(1, f.t / trip);
            // The jet eases out of one airport and into the next; a ship keeps a steady pace.
            const p = this.along(f.kind, f.from, f.to, f.kind === 'jet' ? t * t * (3 - 2 * t) : t);
            f.node.position.set(p.x, p.y);
            f.node.scale.set(inverse);
            if (f.kind === 'jet') f.body.rotation = p.angle;
            // A ship stays upright and simply faces the way it is sailing.
            else f.body.scale.x = Math.cos(p.angle) < 0 ? -1 : 1;
            // Fades in on leaving and out on arriving; the jet is gone while it waits to set off again.
            f.node.alpha = f.t >= trip ? 0 : Math.min(1, t * 8, (1 - t) * 8);
        }
    }

    /** A dark pill under the label with a dot in each company's colour and its figure. */
    private drawChips(box: Container, shares: { color: number; text: string }[]): void {
        for (const old of box.removeChildren()) old.destroy();
        if (!shares.length) return;
        const row = new Container();
        let x = 0;
        for (const s of shares) {
            // Ringed in white, so the leader's dot still shows on a region filled with its own colour.
            const dot = new Graphics()
                .circle(x + 5, 0, 5)
                .fill(s.color)
                .stroke({ width: 1.5, color: 0xffffff });
            const text = new Text({
                text: s.text,
                style: { fontFamily: FONT, fontSize: 11, fontWeight: '600', fill: 0xffffff },
                resolution: 2
            });
            text.anchor.set(0, 0.5);
            text.position.set(x + 14, 0);
            row.addChild(dot, text);
            x += 14 + text.width + 10;
        }
        const width = x - 10;
        const back = new Graphics().roundRect(-9, -11, width + 18, 22, 11).fill({ color: 0x0b1118, alpha: 0.85 });
        row.addChildAt(back, 0);
        row.position.set(-width / 2, 20);
        box.addChild(row);
    }

    private drawSelection(): void {
        this.selection.clear();
        const outline = this.selectedId ? this.outlines.get(this.selectedId) : undefined;
        if (!outline) return;
        const width = 2 / this.world.scale.x;
        for (const part of outline) this.selection.poly(part, true).stroke({ width, color: 0xffffff });
    }

    private resize(reset = false): void {
        if (!this.host || !this.ready) return;
        const w = this.host.clientWidth;
        const h = this.host.clientHeight;
        if (!w || !h) return;
        this.app.renderer.resize(w, h);
        const previousMin = this.minScale;
        // Fill the viewport on the tighter axis so there is never empty space around the map.
        this.minScale = Math.max(w / WORLD_W, h / WORLD_H) * 0.98;
        if (reset) {
            this.world.scale.set(this.minScale);
            this.world.position.set((w - WORLD_W * this.minScale) / 2, (h - WORLD_H * this.minScale) / 2);
        } else {
            this.world.scale.set(Math.max(this.minScale, (this.world.scale.x / previousMin) * this.minScale));
        }
        this.afterTransform();
    }

    private afterTransform(): void {
        const w = this.app.screen.width;
        const h = this.app.screen.height;
        const s = this.world.scale.x;
        const clampAxis = (pos: number, view: number, size: number) =>
            size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, pos));
        this.world.position.set(clampAxis(this.world.x, w, WORLD_W * s), clampAxis(this.world.y, h, WORLD_H * s));
        this.drawSelection();
        this.refreshLabels();
        this.drawRoutes();
    }

    private zoomAt(x: number, y: number, factor: number): void {
        const old = this.world.scale.x;
        const next = Math.min(this.minScale * MAX_ZOOM, Math.max(this.minScale, old * factor));
        if (next === old) return;
        const wx = (x - this.world.x) / old;
        const wy = (y - this.world.y) / old;
        this.world.scale.set(next);
        this.world.position.set(x - wx * next, y - wy * next);
        this.afterTransform();
    }

    /** Jump the view so a country is centred. */
    focus(id: string): void {
        const label = this.labels.get(id);
        if (!label || !this.ready) return;
        const s = this.world.scale.x;
        this.world.position.set(this.app.screen.width / 2 - label.x * s, this.app.screen.height / 2 - label.y * s);
        this.afterTransform();
    }

    private countryAt(x: number, y: number): CountryFeature | null {
        const s = this.world.scale.x;
        const lonLat = this.projection.invert?.([(x - this.world.x) / s, (y - this.world.y) / s]);
        if (!lonLat) return null;
        for (const f of this.features) if (geoContains(f, lonLat)) return f;
        return null;
    }

    private local(e: PointerEvent | WheelEvent): { x: number; y: number } {
        const rect = this.app.canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    private bindInput(callbacks: MapCallbacks): void {
        const canvas = this.app.canvas;

        canvas.addEventListener('pointerdown', (e) => {
            canvas.setPointerCapture(e.pointerId);
            this.pointers.set(e.pointerId, this.local(e));
            if (this.pointers.size === 1) this.dragDistance = 0;
            if (this.pointers.size === 2) {
                const [a, b] = [...this.pointers.values()];
                this.pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
                this.dragDistance = 999;
            }
            callbacks.onHover(null, '', 0, 0);
        });

        canvas.addEventListener('pointermove', (e) => {
            const p = this.local(e);
            const prev = this.pointers.get(e.pointerId);
            if (!prev) {
                if (e.pointerType !== 'mouse' || this.hoverQueued) return;
                this.hoverQueued = true;
                requestAnimationFrame(() => {
                    this.hoverQueued = false;
                    if (this.destroyed) return;
                    const f = this.countryAt(p.x, p.y);
                    const playable = !!f && this.labels.has(String(f.id));
                    canvas.style.cursor = playable ? 'pointer' : 'grab';
                    callbacks.onHover(f ? String(f.id) : null, f?.properties.name ?? '', p.x, p.y);
                });
                return;
            }
            this.pointers.set(e.pointerId, p);
            if (this.pointers.size === 1) {
                this.dragDistance += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y);
                this.world.position.set(this.world.x + p.x - prev.x, this.world.y + p.y - prev.y);
                this.afterTransform();
            } else if (this.pointers.size === 2) {
                const [a, b] = [...this.pointers.values()];
                const dist = Math.hypot(a.x - b.x, a.y - b.y);
                if (this.pinchStart > 0) this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, dist / this.pinchStart);
                this.pinchStart = dist;
            }
        });

        const release = (e: PointerEvent, click: boolean) => {
            if (!this.pointers.has(e.pointerId)) return;
            const wasSingle = this.pointers.size === 1;
            this.pointers.delete(e.pointerId);
            if (click && wasSingle && this.dragDistance < 8) {
                const p = this.local(e);
                const f = this.countryAt(p.x, p.y);
                const id = f ? String(f.id) : null;
                callbacks.onSelect(id && this.labels.has(id) ? id : null);
            }
        };
        canvas.addEventListener('pointerup', (e) => release(e, true));
        canvas.addEventListener('pointercancel', (e) => release(e, false));
        canvas.addEventListener('pointerleave', () => callbacks.onHover(null, '', 0, 0));

        canvas.addEventListener(
            'wheel',
            (e) => {
                e.preventDefault();
                const p = this.local(e);
                this.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
            },
            { passive: false }
        );
    }

    zoomBy(factor: number): void {
        if (this.ready) this.zoomAt(this.app.screen.width / 2, this.app.screen.height / 2, factor);
    }

    destroy(): void {
        this.destroyed = true;
        this.observer?.disconnect();
        if (this.ready) this.app.destroy(true, { children: true });
        this.ready = false;
    }
}
