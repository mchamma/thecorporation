import { geoCentroid, geoContains, geoNaturalEarth1, geoPath, type GeoProjection } from 'd3-geo';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { feature, merge } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import topology from 'world-atlas/countries-110m.json';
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

function polygonsOf(f: CountryFeature): Position[][][] {
    return f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
}

/** GPU world map. Geometry is built once; per-tick updates only change tints and label text. */
export class WorldMapRenderer {
    private app = new Application();
    private world = new Container();
    private selection = new Graphics();
    private labelLayer = new Container();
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
        this.world.addChild(this.selection, this.labelLayer);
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
