/**
 * Graveyard tower defense scene with 25 levels.
 * Open grass grid (72-unit tiles). Enemies pathfind (shortest path) around towers
 * and Cursed Tombstones. The board pans/zooms with touch gestures.
 * UI (HUD, build menu) is React; this module exposes startNextWave / buildTower.
 */
import { Container, Graphics, Text, type Application } from 'pixi.js';
import RundotGameAPI from '@series-inc/rundot-game-sdk/api';
import type { Stage } from './stage.ts';
import { drawGround, drawDecor, makeGate, makeCrypt, makeBackdrop, makeOverlay, makeLamp, type Flicker, type Tick } from './graveyardArt.ts';
import { store } from '../state/store.ts';
import { TOWER_STATS, catapultSplash } from './towerStats.ts';
import { meta, castCost, poltergeistDuration, poisonDotSeconds, startEcto, startHealth, repairCost, skeletonCritChance, minionLife } from '../state/meta.ts';

export interface Scene { destroy(): void }

export const MAX_LEVEL = 25;
const OY = 0; // world origin; the world container itself is offset below the header
const TILE = 72;
const BASE_T = 60; // visuals are authored for a 60-unit tile
const MAX_INTEGRITY = 12;
const DECAY_SECONDS = 10;
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function track(name: string, props?: Record<string, unknown>) {
    try { void RundotGameAPI.analytics.recordCustomEvent(name, props); } catch { /* offline */ }
}

export const gridSizeFor = (level: number) => 10 + 4 * Math.floor((level - 1) / 5);

type EnemyKind = 'teen' | 'vlogger' | 'hunter' | 'exorcist' | 'vandal' | 'hoa' | 'planner';
// speed in tiles/sec
const ENEMIES: Record<EnemyKind, { speed: number; hp: number; reward: number; emoji: string; color: number; size: number }> = {
    teen: { speed: 2, hp: 50, reward: 5, emoji: '🧒', color: 0xf472b6, size: 22 },
    vlogger: { speed: 1.17, hp: 100, reward: 9, emoji: '🤳', color: 0x60a5fa, size: 24 },
    hunter: { speed: 0.67, hp: 300, reward: 25, emoji: '🔦', color: 0xfacc15, size: 28 },
    vandal: { speed: 1.6, hp: 80, reward: 12, emoji: '🦹', color: 0xa855f7, size: 22 },
    exorcist: { speed: 0.9, hp: 600, reward: 80, emoji: '✝️', color: 0xfde68a, size: 30 },
    hoa: { speed: 0.55, hp: 2000, reward: 300, emoji: '🏡', color: 0xef4444, size: 40 },
    planner: { speed: 0.4, hp: 10000, reward: 1000, emoji: '📐', color: 0xf97316, size: 48 },
};

export type TowerKind = 'tombstone' | 'skeleton' | 'banshee' | 'catapult' | 'werewolf';
export const TOWERS: Record<TowerKind, { name: string; cost: number; emoji: string; desc: string }> = {
    tombstone: { name: 'Cursed Tombstone', cost: 5, emoji: '🪦', desc: 'A wall. Enemies must walk around it.' },
    skeleton: { name: 'Skeleton', cost: 20, emoji: '💀', desc: 'Rapid shots' },
    banshee: { name: 'Banshee', cost: 50, emoji: '👻', desc: 'Slows 40%' },
    catapult: { name: 'Pumpkin Catapult', cost: 100, emoji: '🎃', desc: 'Area damage' },
    werewolf: { name: 'Werewolf', cost: 150, emoji: '🐺', desc: 'Melee 30/s' },
};

export type CastKind = 'poltergeist' | 'poison' | 'elixir';
export const CASTS: Record<CastKind, { name: string; cost: number }> = {
    poltergeist: { name: 'Poltergeist Potion', get cost() { return castCost('poltergeist'); } },
    poison: { name: 'Grave-Rot Poison', get cost() { return castCost('poison'); } },
    elixir: { name: 'Abyssal Elixir', get cost() { return castCost('elixir'); } },
};
// range in tiles
const RANGE: Record<TowerKind, number> = {
    tombstone: TOWER_STATS.tombstone.range, skeleton: TOWER_STATS.skeleton.range, banshee: TOWER_STATS.banshee.range,
    catapult: TOWER_STATS.catapult.range, werewolf: TOWER_STATS.werewolf.range,
};

interface Poison { ticks: number; next: number }
interface Enemy {
    kind: EnemyKind; node: Container; bar: Graphics; hp: number; maxHp: number;
    x: number; y: number; tc: number; tr: number; wp: number; slow: number; pause: number; nextPause: number;
    dying: number; stopped: boolean; reward: number; poison: Poison[]; tinted: boolean;
    gate: number; zone: number; hallowPause: number;
}
interface Tower {
    kind: TowerKind; c: number; r: number; cd: number; node: Container;
    baseSpeed: number; attackSpeed: number; hasteT: number; poisonT: number; immuneT: number; stunT: number;
    is_stun_immune: boolean; poisonRing: Graphics | null; immuneRing: Graphics | null; stunMark: Text | null;
    integrity: number; flash: number; decayT: number; bar: Graphics; silenced: boolean; lowTinted: boolean;
}
interface Proj { node: Graphics; x: number; y: number; target?: Enemy; tx: number; ty: number; speed: number; dmg: number; aoe: number; poison?: boolean }
interface Minion { node: Container; bar: Graphics; x: number; y: number; tc: number; tr: number; timer: number; max: number }
interface Particle { g: Graphics; vx: number; vy: number; life: number }

interface Controller {
    castAt(x: number, y: number): boolean; hoverAt(x: number, y: number): void;
    startNextWave(): void; build(kind: TowerKind): void; closeMenu(): void; retry(): void;
}
let active: Controller | null = null;
export const startNextWave = () => active?.startNextWave();
export const retryLevel = () => active?.retry();
export const buildTower = (k: TowerKind) => active?.build(k);
export const castAtClient = (x: number, y: number) => active?.castAt(x, y) ?? false;
export const hoverAtClient = (x: number, y: number) => active?.hoverAt(x, y);
export const closeBuildMenu = () => active?.closeMenu();


export function createTdScene(app: Application, stage: Stage): Scene {
    // Campaign progress is kept: resume at the saved level (or the level the Hud asked for).
    const startLvl = Math.max(1, Math.min(MAX_LEVEL, store.get().startLevel ?? meta.get().highestLevel));
    store.patch({ startLevel: null });
    store.patch({
        ecto: startEcto(), health: startHealth(), maxHealth: startHealth(), runShards: 0, level: startLvl, waveActive: false, gameOver: false, victory: false,
        buildTile: null, notice: '', cast: null, summon: null, repair: false, info: '', selected: null,
    });

    // `root` is the pannable / zoomable world; it lives inside the design-scaled stage root.
    const root = new Container();
    stage.root.addChild(root);
    root.eventMode = 'none';
    const mapLayer = new Container();
    const hintG = new Graphics();
    const towerLayer = new Container();
    const enemyLayer = new Container();
    const minionLayer = new Container();
    const projLayer = new Container();
    const fx = new Graphics();
    const sel = new Graphics();
    const auraLayer = new Container();
    const hov = new Graphics();
    const mistLayer = new Container();
    const hallowLayer = new Container();
    const ghostNode = new Container();
    const ghostG = new Graphics();
    const ghostEmoji = new Text({ text: '', style: { fontSize: 36 } });
    ghostEmoji.anchor.set(0.5);
    ghostNode.addChild(ghostG, ghostEmoji);
    ghostNode.visible = false;
    root.addChild(mapLayer, hintG, hallowLayer, auraLayer, towerLayer, enemyLayer, minionLayer, projLayer, mistLayer, fx, sel, hov, ghostNode);
    const flickers: Flicker[] = [];
    const hallowFlick: Flicker[] = [];
    let ambientTicks: Tick[] = [];
    let pending: EnemyKind[] = [];

    // ---- state ----
    const T = TILE, K = T / BASE_T;
    let N = 10;
    let spawnRow = 5, cryptC = 9, cryptR = 5;
    let distW: Float64Array = new Float64Array(0); // weighted (Hallowed Ground is cheap) distance to the Crypt
    let distS: Int32Array = new Int32Array(0); // plain distance to the first gate (minions)
    let theme = 0;
    let ghostTile: { c: number; r: number } | null = null;
    let ghostKey = '';
    let selectedTower: Tower | null = null;
    let ghostDrag = false;
    let gate2: { c: number; r: number } | null = null;
    let gate2Node: Container | null = null;
    let spawnToggle = 0;
    let fitZoom = 1;
    const hallow = new Map<string, number>(); // cell -> zone id
    const HALLOW_COST = 0.05;
    const occupied = new Set<string>(); // towers + tombstones: tiles enemies must walk around
    const enemies: Enemy[] = [];
    const towers: Tower[] = [];
    const projs: Proj[] = [];
    const minions: Minion[] = [];
    const particles: Particle[] = [];
    const auras: { g: Graphics; life: number }[] = [];
    const pulses: { g: Graphics; life: number }[] = [];
    let spawnQueue: EnemyKind[] = [];
    let spawnTimer = 0;
    let selTile: { c: number; r: number } | null = null;
    let hoverTile: { c: number; r: number } | null = null;
    let clock = 0;
    let noticeTimer: ReturnType<typeof setTimeout> | null = null;

    const px = (c: number) => c * T + T / 2;
    const py = (r: number) => OY + r * T + T / 2;
    const key = (c: number, r: number) => `${c},${r}`;
    const inGrid = (c: number, r: number) => c >= 0 && r >= 0 && c < N && r < N;
    const cellOf = (x: number, y: number): [number, number] => [Math.round((x - T / 2) / T), Math.round((y - OY - T / 2) / T)];
    const isSpecial = (c: number, r: number) =>
        (c === 0 && r === spawnRow) || (c === cryptC && r === cryptR) || (gate2 !== null && c === gate2.c && r === gate2.r);

    // ---- pathfinding ----
    function bfs(tc: number, tr: number): Int32Array {
        const d = new Int32Array(N * N).fill(-1);
        const q: number[] = [tr * N + tc];
        d[q[0]] = 0;
        for (let h = 0; h < q.length; h++) {
            const i = q[h], c = i % N, r = (i - c) / N;
            for (const [dc, dr] of DIRS) {
                const nc = c + dc, nr = r + dr;
                if (!inGrid(nc, nr) || occupied.has(key(nc, nr))) continue;
                const ni = nr * N + nc;
                if (d[ni] >= 0) continue;
                d[ni] = d[i] + 1;
                q.push(ni);
            }
        }
        return d;
    }
    const cellCost = (c: number, r: number) => (hallow.has(key(c, r)) ? HALLOW_COST : 1);
    /** Dijkstra from the Crypt: stepping onto a Hallowed Ground tile is nearly free, so enemies detour through it. */
    function dijkstra(): Float64Array {
        const d = new Float64Array(N * N).fill(Infinity);
        const done = new Uint8Array(N * N);
        d[cryptR * N + cryptC] = 0;
        for (;;) {
            let u = -1, best = Infinity;
            for (let i = 0; i < d.length; i++) if (!done[i] && d[i] < best) { best = d[i]; u = i; }
            if (u < 0) break;
            done[u] = 1;
            const c = u % N, r = (u - c) / N, cu = cellCost(c, r);
            for (const [dc, dr] of DIRS) {
                const nc = c + dc, nr = r + dr;
                if (!inGrid(nc, nr) || occupied.has(key(nc, nr))) continue;
                const v = nr * N + nc;
                if (d[u] + cu < d[v]) d[v] = d[u] + cu;
            }
        }
        return d;
    }
    /** Neighbour of (c,r) with the smallest plain distance in the field, or null. */
    function nextCell(field: Int32Array, c: number, r: number): [number, number] | null {
        let best: [number, number] | null = null, bd = Infinity;
        for (const [dc, dr] of DIRS) {
            const nc = c + dc, nr = r + dr;
            if (!inGrid(nc, nr)) continue;
            const d = field[nr * N + nc];
            if (d >= 0 && d < bd) { bd = d; best = [nc, nr]; }
        }
        return best;
    }
    /** Next step toward the Crypt using the weighted field. */
    function nextCellW(c: number, r: number): [number, number] | null {
        let best: [number, number] | null = null, bd = Infinity;
        for (const [dc, dr] of DIRS) {
            const nc = c + dc, nr = r + dr;
            if (!inGrid(nc, nr) || occupied.has(key(nc, nr))) continue;
            const d = distW[nr * N + nc] + cellCost(nc, nr);
            if (d < bd) { bd = d; best = [nc, nr]; }
        }
        return best;
    }
    function drawHint() {
        hintG.clear();
        const starts: [number, number][] = [[0, spawnRow]];
        if (gate2) starts.push([gate2.c, gate2.r]);
        for (const [sc, sr] of starts) {
            let c = sc, r = sr, guard = 0;
            while (guard++ < N * N && !(c === cryptC && r === cryptR)) {
                hintG.circle(px(c), py(r), 4).fill({ color: 0xe8dcc0, alpha: 0.28 });
                const n = nextCellW(c, r);
                if (!n) break;
                [c, r] = n;
            }
        }
    }
    function recompute() {
        distW = dijkstra();
        distS = bfs(0, spawnRow);
        drawHint();
    }

    // ---- camera: fit the whole grid (incl. gates + Crypt), lock pan to the map ----
    const VIEW_TOP = 150, VIEW_BOTTOM = 200;
    const S = () => stage.scale();
    const bounds = () => ({ x0: -T * 1.1, x1: N * T + T * 1.1, y0: -T * 0.2, y1: N * T + T * 0.2 });
    const viewRect = () => ({ x0: 8, x1: 712, y0: VIEW_TOP, y1: Math.max(VIEW_TOP + 100, stage.designHeight() - VIEW_BOTTOM) });
    /** Fixed camera: scale so the WHOLE map (left gate to Crypt) fits the screen, centred. */
    function computeFit() {
        const b = bounds(), v = viewRect();
        fitZoom = Math.min((v.x1 - v.x0) / (b.x1 - b.x0), (v.y1 - v.y0) / (b.y1 - b.y0));
    }
    function clampAxis(pos: number, z: number, b0: number, b1: number, v0: number, v1: number) {
        if ((b1 - b0) * z <= v1 - v0) return (v0 + v1) / 2 - ((b0 + b1) / 2) * z; // map smaller than view: centre it
        return Math.min(v0 - b0 * z, Math.max(v1 - b1 * z, pos));
    }
    function clampView() {
        const z = root.scale.x, b = bounds(), v = viewRect();
        root.x = clampAxis(root.x, z, b.x0, b.x1, v.x0, v.x1);
        root.y = clampAxis(root.y, z, b.y0, b.y1, v.y0, v.y1);
    }
    const toWorld = (gx: number, gy: number) => {
        const z = root.scale.x;
        return { x: (gx / S() - root.x) / z, y: (gy / S() - root.y) / z };
    };
    function resetCamera() {
        computeFit();
        root.scale.set(fitZoom);
        clampView(); // centres the map
        ghostTile = null;
    }
    const offResize = stage.onResize(() => {
        computeFit();
        root.scale.set(fitZoom);
        clampView();
    });

    // ---- map ----
    function buildMap(level: number) {
        N = gridSizeFor(level);
        theme = Math.floor((level - 1) / 5);
        spawnRow = Math.floor(N / 2); cryptC = N - 1; cryptR = Math.floor(N / 2);
        for (const ch of mapLayer.removeChildren()) ch.destroy({ children: true });
        for (const ch of mistLayer.removeChildren()) ch.destroy({ children: true });
        flickers.length = 0; ambientTicks = [];
        gate2 = null; gate2Node = null;
        const back = makeBackdrop(mapLayer, theme, N, T, OY);
        if (back) ambientTicks.push(back);
        const bg = new Graphics();
        drawGround(bg, theme, N, T, OY, spawnRow, cryptR);
        mapLayer.addChild(bg);
        drawDecor(mapLayer, theme, N, T, K, OY, spawnRow, cryptR, flickers);
        const gate = makeGate();
        gate.scale.set(K * 0.95); gate.position.set(px(0) - T * 0.15, py(spawnRow));
        const crypt = makeCrypt(flickers);
        crypt.scale.set(K * 1.15); crypt.position.set(px(cryptC) - T * 0.55, py(cryptR) - T * 0.15);
        mapLayer.addChild(gate, crypt);
        ambientTicks.push(makeOverlay(mistLayer, theme, N, T, OY));
        occupied.clear();
    }

    /** Hallowed Ground: 2-4 lamp-lit 3x3 zones, re-rolled every level. */
    function generateHallow() {
        for (const ch of hallowLayer.removeChildren()) ch.destroy({ children: true });
        hallow.clear(); hallowFlick.length = 0;
        const count = 2 + Math.floor(Math.random() * 3);
        let zones = 0, tries = 0;
        while (zones < count && tries++ < 300) {
            const c = 1 + Math.floor(Math.random() * (N - 2)), r = 1 + Math.floor(Math.random() * (N - 2));
            let ok = true;
            for (let dc = -1; dc <= 1 && ok; dc++) for (let dr = -1; dr <= 1 && ok; dr++) {
                const cc = c + dc, rr = r + dr;
                if (!inGrid(cc, rr) || occupied.has(key(cc, rr)) || isSpecial(cc, rr) || hallow.has(key(cc, rr))) ok = false;
            }
            if (!ok) continue;
            for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) hallow.set(key(c + dc, r + dr), zones);
            const light = new Graphics();
            light.circle(px(c), py(r), T * 1.7).fill({ color: 0xffe066, alpha: 0.12 })
                .circle(px(c), py(r), T * 1.2).fill({ color: 0xffe066, alpha: 0.14 })
                .rect((c - 1) * T + 2, OY + (r - 1) * T + 2, T * 3 - 4, T * 3 - 4).stroke({ width: 2, color: 0xfde047, alpha: 0.45 });
            const lamp = makeLamp();
            lamp.node.scale.set(K * 0.85); lamp.node.position.set(px(c), py(r) + T * 0.1);
            hallowLayer.addChild(light, lamp.node);
            hallowFlick.push({ g: lamp.glow, base: 1, ph: Math.random() * 6, amp: 0.3 });
            hallowFlick.push({ g: light, base: 1, ph: Math.random() * 6, amp: 0.15 });
            zones++;
        }
    }

    /** Per-level setup: second spawn gate (Level 10+), fresh Hallowed Ground, camera fit. */
    function applyLevelFeatures(level: number) {
        if (gate2Node && !gate2Node.destroyed) gate2Node.destroy({ children: true });
        gate2Node = null; gate2 = null;
        if (level >= 10) {
            const d = bfs(cryptC, cryptR);
            const rows: number[] = [];
            for (let r = 1; r < N - 1; r++) if (Math.abs(r - cryptR) >= 3 && !occupied.has(key(N - 1, r)) && d[r * N + N - 1] >= 0) rows.push(r);
            if (rows.length) {
                const r = rows[Math.floor(Math.random() * rows.length)];
                gate2 = { c: N - 1, r };
                gate2Node = makeGate();
                gate2Node.scale.set(-K * 0.95, K * 0.95);
                gate2Node.position.set(px(N - 1) + T * 0.15, py(r));
                mapLayer.addChild(gate2Node);
            }
        }
        generateHallow();
        recompute();
        resetCamera();
    }

    function clearTowers(refund: boolean) {
        let total = 0;
        for (const t of towers) { total += TOWERS[t.kind].cost; t.node.destroy({ children: true }); }
        towers.length = 0; occupied.clear();
        for (const a of auras) a.g.destroy();
        auras.length = 0;
        if (refund && total > 0) store.patch({ ecto: store.get().ecto + total });
        return total;
    }

    buildMap(startLvl);
    applyLevelFeatures(startLvl);

    function drawSel() {
        sel.clear();
        if (!selTile) return;
        sel.rect(selTile.c * T + 2, OY + selTile.r * T + 2, T - 4, T - 4).stroke({ width: 3, color: 0x86efac });
    }
    const unsub = store.subscribe(() => {
        const bt = store.get().buildTile;
        const same = bt === selTile || (bt && selTile && bt.c === selTile.c && bt.r === selTile.r);
        if (!same) { selTile = bt; drawSel(); }
    });

    // ---- input: tap vs. drag-pan vs. pinch-zoom ----
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    const pts = new Map<number, { x: number; y: number }>();
    let moved = false, downX = 0, downY = 0;
    type PtrEvt = { pointerId: number; clientX: number; clientY: number };
    /** DOM client coords -> stage screen px: subtract the canvas rect offset, then apply the CSS-to-canvas scale ratio. */
    function canvasPoint(cx: number, cy: number) {
        const rect = app.canvas.getBoundingClientRect();
        return {
            x: (cx - rect.left) * (app.screen.width / rect.width),
            y: (cy - rect.top) * (app.screen.height / rect.height),
        };
    }
    const onDown = (ev: PtrEvt) => {
        const e = { pointerId: ev.pointerId, global: canvasPoint(ev.clientX, ev.clientY) };
        pts.set(e.pointerId, { x: e.global.x, y: e.global.y });
        if (pts.size === 1) {
            downX = e.global.x; downY = e.global.y; moved = false;
            const st = store.get();
            if (st.summon && !st.cast && !st.repair && !st.gameOver && !st.victory) { ghostDrag = true; moveGhostTo(e.global.x, e.global.y); }
        } else { moved = true; ghostDrag = false; }
    };
    const onMove = (ev: PtrEvt) => {
        const e = { pointerId: ev.pointerId, global: canvasPoint(ev.clientX, ev.clientY) };
        const p = pts.get(e.pointerId);
        if (!p) return;
        if (ghostDrag && pts.size === 1) { p.x = e.global.x; p.y = e.global.y; moveGhostTo(p.x, p.y); return; }
        if (Math.hypot(e.global.x - downX, e.global.y - downY) > 10) moved = true; // a drag is not a tap
        p.x = e.global.x; p.y = e.global.y;
    };
    const onUp = (ev: PtrEvt) => {
        const e = { pointerId: ev.pointerId, global: canvasPoint(ev.clientX, ev.clientY) };
        const had = pts.has(e.pointerId);
        const wasSingle = pts.size === 1;
        const wasGhost = ghostDrag;
        ghostDrag = false;
        pts.delete(e.pointerId);
        if (had && wasSingle && wasGhost) placeGhost();
        else if (had && wasSingle && !moved) handleTap(e.global.x, e.global.y);
        if (pts.size === 0) moved = false;
    };
    app.stage.on('pointerdown', onDown);
    app.stage.on('pointermove', onMove);
    app.stage.on('pointerup', onUp);
    app.stage.on('pointerupoutside', onUp);
    app.stage.on('pointercancel', onUp);

    /** The ghost snaps to the grid tile exactly under the pointer (no offset). */
    function moveGhostTo(gx: number, gy: number) {
        const w = toWorld(gx, gy);
        ghostTile = {
            c: Math.max(0, Math.min(N - 1, Math.floor(w.x / T))),
            r: Math.max(0, Math.min(N - 1, Math.floor((w.y - OY) / T))),
        };
    }
    function placeGhost() {
        const st = store.get();
        if (!ghostTile || !st.summon) return;
        track('ghost_released', { kind: st.summon, c: ghostTile.c, r: ghostTile.r });
        store.patch({ buildTile: { c: ghostTile.c, r: ghostTile.r } });
        active?.build(st.summon);
        store.patch({ buildTile: null });
    }
    function updateGhost() {
        const st = store.get();
        if (!st.summon || st.gameOver || st.victory) { ghostNode.visible = false; ghostTile = null; ghostKey = ''; return; }
        if (!ghostTile) {
            const v = viewRect();
            moveGhostTo(360 * S(), ((v.y0 + v.y1) / 2) * S());
        }
        const gt = ghostTile!;
        const cost = TOWERS[st.summon].cost;
        const gk = `${gt.c},${gt.r},${st.summon},${occupied.size},${st.ecto >= cost}`;
        ghostNode.visible = true;
        ghostNode.position.set(px(gt.c), py(gt.r));
        ghostNode.alpha = 0.75 + 0.25 * Math.sin(anim * 6);
        if (gk === ghostKey) return;
        ghostKey = gk;
        const ok = st.ecto >= cost && placementProblem(gt.c, gt.r) === null;
        const col = ok ? 0x4ade80 : 0xef4444;
        ghostG.clear();
        if (RANGE[st.summon] > 0) ghostG.circle(0, 0, RANGE[st.summon] * T).fill({ color: col, alpha: 0.07 }).stroke({ width: 1.5, color: col, alpha: 0.5 });
        ghostG.rect(-T / 2 + 2, -T / 2 + 2, T - 4, T - 4).fill({ color: col, alpha: 0.28 }).stroke({ width: 3, color: col });
        ghostG.circle(0, 0, T * 0.55).fill({ color: col, alpha: 0.18 });
        ghostEmoji.text = TOWERS[st.summon].emoji;
        ghostEmoji.alpha = 0.7;
    }

    function handleTap(gx: number, gy: number) {
        const st = store.get();
        if (st.gameOver || st.victory) return;
        const w = toWorld(gx, gy);
        const c = Math.floor(w.x / T), r = Math.floor((w.y - OY) / T);
        if (st.cast) { tryCast(c, r); return; }
        if (st.repair) { repairAt(c, r); return; }
        if (inGrid(c, r) && hallow.has(key(c, r))) {
            store.patch({ buildTile: null });
            setMenuNotice('Hallowed Ground — nothing can be built here.');
            return;
        }
        const tapped = towers.find((q) => q.c === c && q.r === r);
        if (tapped) {
            store.patch({ buildTile: null, selected: { kind: tapped.kind, integrity: tapped.integrity, max: MAX_INTEGRITY } });
            selectedTower = tapped;
            track('tower_inspected', { kind: tapped.kind });
            return;
        }
        selectedTower = null;
        store.patch({ selected: null });
        if (!inGrid(c, r) || occupied.has(key(c, r)) || isSpecial(c, r)) {
            store.patch({ buildTile: null });
            return;
        }
        store.patch({ buildTile: { c, r } });
        if (st.summon) { active?.build(st.summon); return; }
        track('build_tile_selected', { c, r });
    }

    // ---- enemies ----
    const hpMult = (level: number) => Math.pow(1.1, level - 1);
    const rewardMult = (level: number) => Math.pow(1.06, level - 1);

    function makeEnemy(kind: EnemyKind, gate: number) {
        const d = ENEMIES[kind];
        const level = store.get().level;
        const boss = kind === 'hoa' || kind === 'planner';
        const hp = Math.round(boss ? d.hp : d.hp * hpMult(level));
        const node = new Container();
        const body = new Graphics();
        body.circle(0, 0, d.size).fill(0x2a1445).stroke({ width: 3, color: d.color });
        const label = new Text({ text: d.emoji, style: { fontSize: d.size * 1.2 } });
        label.anchor.set(0.5);
        const bar = new Graphics();
        node.addChild(body, label, bar);
        if (kind === 'exorcist') {
            // Holy Aura: 3x3 tiles around the Exorcist
            const aura = new Graphics();
            const h = (3 * T) / K / 2;
            aura.rect(-h, -h, h * 2, h * 2).fill({ color: 0xfde68a, alpha: 0.14 }).stroke({ width: 2, color: 0xfde68a, alpha: 0.6 });
            node.addChildAt(aura, 0);
        }
        node.scale.set(K);
        const g2 = gate === 1 && gate2 !== null;
        const sx = g2 ? N * T + T * 0.5 : -T * 0.5, sy = py(g2 ? gate2!.r : spawnRow);
        node.position.set(sx, sy);
        enemyLayer.addChild(node);
        const e: Enemy = {
            kind, node, bar, hp, maxHp: hp, x: sx, y: sy, tc: g2 ? gate2!.c : 0, tr: g2 ? gate2!.r : spawnRow, wp: 0, gate, zone: -1, hallowPause: 0, slow: 1, pause: 0,
            nextPause: 2 + Math.random() * 3, dying: 0, stopped: false, poison: [], tinted: false,
            reward: Math.round(d.reward * (boss ? 1 : rewardMult(level))),
        };
        drawBar(e);
        enemies.push(e);
    }
    function drawBar(e: Enemy) {
        const w = Math.max(44, ENEMIES[e.kind].size * 2), y = -ENEMIES[e.kind].size - 10;
        e.bar.clear().rect(-w / 2, y, w, 6).fill(0x000000).rect(-w / 2, y, w * Math.max(0, e.hp / e.maxHp), 6).fill(0x4ade80);
    }
    function awardShards(n: number, reason: string) {
        meta.addShards(n);
        store.patch({ runShards: store.get().runShards + n });
        track('soul_shards_earned', { amount: n, reason });
    }
    function damage(e: Enemy, dmg: number) {
        if (e.dying > 0) return;
        e.hp -= dmg;
        drawBar(e);
        if (e.hp <= 0) {
            e.dying = 0.45;
            e.bar.visible = false;
            store.patch({ ecto: store.get().ecto + e.reward });
            track('combat_enemy_killed', { kind: e.kind, reward: e.reward });
            if (e.kind === 'hoa' || e.kind === 'exorcist' || e.kind === 'vandal' || e.kind === 'planner') awardShards(5, 'boss_' + e.kind);
        }
    }

    function waveList(level: number): EnemyKind[] {
        const count = Math.round(6 * Math.pow(1.2, level - 1));
        const list: EnemyKind[] = [];
        for (let i = 0; i < count; i++) {
            const r = Math.random();
            if (level >= 4 && r < 0.1) list.push('hunter');
            else if (level >= 2 && r < 0.35) list.push('vlogger');
            else list.push('teen');
        }
        if (level >= 15) {
            const n = Math.floor((level - 13) / 2);
            for (let i = 0; i < n; i++) list.splice(Math.floor(Math.random() * (list.length + 1)), 0, 'exorcist');
        }
        if (level >= 3) {
            const n = 1 + Math.floor((level - 3) / 3);
            for (let i = 0; i < n; i++) list.splice(Math.floor(Math.random() * (list.length + 1)), 0, 'vandal');
        }
        if (level === 10) list.push('hoa');
        if (level === 25) list.push('planner');
        return list;
    }
    function previewWave(level: number) {
        pending = waveList(level);
        const n = { teen: 0, vlogger: 0, hunter: 0, exorcist: 0, vandal: 0, boss: 0 };
        for (const k of pending) { if (k === 'hoa' || k === 'planner') n.boss++; else n[k]++; }
        store.patch({ intruders: n, total: pending.length, remaining: pending.length });
    }
    previewWave(startLvl);

    // ---- particles ----
    function burst(x: number, y: number, color: number, n = 14) {
        for (let i = 0; i < n; i++) {
            const g = new Graphics();
            g.circle(0, 0, 3 + Math.random() * 3).fill(color);
            g.position.set(x, y);
            projLayer.addChild(g);
            const a = Math.random() * Math.PI * 2, sp = (60 + Math.random() * 140) * K;
            particles.push({ g, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6 });
        }
    }

    // ---- minions ----
    function spawnMinion(x: number, y: number) {
        const node = new Container();
        const body = new Graphics();
        body.circle(0, 0, 20).fill(0x14532d).stroke({ width: 3, color: 0x4ade80 });
        const label = new Text({ text: '🐺', style: { fontSize: 26 } });
        label.anchor.set(0.5);
        const bar = new Graphics();
        node.addChild(body, label, bar);
        node.scale.set(K);
        node.position.set(x, y);
        minionLayer.addChild(node);
        const [cc, cr] = cellOf(x, y);
        const n = nextCell(distS, cc, cr) ?? [0, spawnRow];
        minions.push({ node, bar, x, y, tc: n[0], tr: n[1], timer: minionLife(), max: minionLife() });
        burst(x, y, 0x4ade80, 10);
    }
    function removeMinion(i: number, withParticles: boolean) {
        const m = minions[i];
        if (withParticles) burst(m.x, m.y, 0xa3e635, 18);
        m.node.destroy({ children: true });
        minions.splice(i, 1);
    }

    function setMenuNotice(msg: string) {
        store.patch({ notice: msg });
        if (noticeTimer) clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => store.patch({ notice: '' }), 4000);
    }

    // ---- building / repair ----
    function drawIntegrity(t: Tower) {
        if (selectedTower === t) store.patch({ selected: { kind: t.kind, integrity: t.integrity, max: MAX_INTEGRITY } });
        const f = t.integrity / MAX_INTEGRITY;
        const w = 40;
        t.bar.clear().rect(-w / 2, 29, w, 5).fill(0x000000)
            .rect(-w / 2, 29, w * f, 5).fill(f < 0.3 ? 0xef4444 : f < 0.6 ? 0xfacc15 : 0x4ade80);
    }
    /** Reason the tile can't be built on, or null if OK (never fully block the Crypt). */
    function placementProblem(c: number, r: number): string | null {
        if (!inGrid(c, r) || isSpecial(c, r)) return 'That ground is sacred.';
        if (occupied.has(key(c, r))) return 'Tile already taken.';
        if (hallow.has(key(c, r))) return 'Hallowed Ground — nothing can be built here.';
        occupied.add(key(c, r));
        const d = bfs(cryptC, cryptR);
        let ok = d[spawnRow * N] >= 0 && (!gate2 || d[gate2.r * N + gate2.c] >= 0);
        if (ok) {
            for (const e of enemies) {
                if (e.dying > 0) continue;
                const [ec, er] = cellOf(e.x, e.y);
                if (inGrid(ec, er) && !(ec === c && er === r) && d[er * N + ec] < 0) { ok = false; break; }
            }
        }
        occupied.delete(key(c, r));
        return ok ? null : "You can't completely block the path to the Crypt!";
    }

    function repairAt(c: number, r: number) {
        const t = towers.find((q) => q.c === c && q.r === r);
        const s = store.get();
        if (!t) { setMenuNotice('Tap a tower to repair it.'); return; }
        if (t.integrity >= MAX_INTEGRITY) { setMenuNotice('Already sturdy.'); return; }
        if (s.ecto < repairCost()) { setMenuNotice('Not enough Ectoplasm to repair.'); return; }
        store.patch({ ecto: s.ecto - repairCost() });
        t.integrity = MAX_INTEGRITY; t.decayT = 0;
        drawIntegrity(t);
        burst(px(c), py(r), 0x86efac, 10);
        track('tower_repaired', { kind: t.kind, cost: repairCost() });
    }

    function crumble(i: number, msg?: string) {
        const t = towers[i];
        if (selectedTower === t) { selectedTower = null; store.patch({ selected: null }); }
        burst(px(t.c), py(t.r), 0x9ca3af, 16);
        t.node.destroy({ children: true });
        occupied.delete(key(t.c, t.r));
        towers.splice(i, 1);
        recompute();
        setMenuNotice(msg ?? `A ${TOWERS[t.kind].name} crumbled to dust!`);
        track(msg ? 'tower_vandalized' : 'tower_crumbled', { kind: t.kind });
    }

    active = {
        castAt(x, y) {
            const { c, r } = tileFromClient(x, y);
            return tryCast(c, r);
        },
        hoverAt(x, y) { hoverTile = tileFromClient(x, y); },
        startNextWave() {
            const s = store.get();
            if (s.waveActive || s.gameOver || s.victory) return;
            store.patch({ waveActive: true, buildTile: null });
            spawnQueue = pending.length ? pending.slice() : waveList(s.level);
            store.patch({ total: spawnQueue.length, remaining: spawnQueue.length });
            spawnTimer = 0;
            track('level_started', { level: s.level, enemies: spawnQueue.length });
        },
        build(kind) {
            const s = store.get();
            const bt = s.buildTile;
            if (!bt || s.gameOver || s.victory) return;
            const cost = TOWERS[kind].cost;
            if (s.ecto < cost) { setMenuNotice('Not enough Ectoplasm.'); track('build_failed_funds', { kind }); return; }
            const problem = placementProblem(bt.c, bt.r);
            if (problem) { setMenuNotice(problem); track('build_blocked', { kind }); return; }
            occupied.add(key(bt.c, bt.r));
            const node = new Container();
            node.position.set(px(bt.c), py(bt.r));
            node.scale.set(K);
            const base = new Graphics();
            base.circle(0, 0, 25).fill(kind === 'tombstone' ? 0x3a3d49 : 0x3b1d5e).stroke({ width: 3, color: kind === 'tombstone' ? 0x9ca3af : 0xa78bfa });
            const em = new Text({ text: TOWERS[kind].emoji, style: { fontSize: 32 } });
            em.anchor.set(0.5);
            const ring = new Graphics();
            if (RANGE[kind] > 0) ring.circle(0, 0, RANGE[kind] * BASE_T).stroke({ width: 1, color: 0x86efac, alpha: 0.3 });
            const bar = new Graphics();
            node.addChild(ring, base, em, bar);
            towerLayer.addChild(node);
            setTimeout(() => { if (!ring.destroyed) ring.destroy(); }, 1500);
            const baseSpeed = TOWER_STATS[kind].fireRate > 0 ? 1 / TOWER_STATS[kind].fireRate : 0; // attacks per second
            const t: Tower = {
                kind, c: bt.c, r: bt.r, cd: 0, node, baseSpeed, attackSpeed: baseSpeed, hasteT: 0, poisonT: 0, immuneT: 0, stunT: 0,
                is_stun_immune: false, poisonRing: null, immuneRing: null, stunMark: null,
                integrity: MAX_INTEGRITY, flash: 0, decayT: 0, bar, silenced: false, lowTinted: false,
            };
            towers.push(t);
            drawIntegrity(t);
            recompute();
            store.patch({ ecto: s.ecto - cost, buildTile: null });
            track('tower_built', { kind, cost });
        },
        closeMenu() { store.patch({ buildTile: null }); },
        /** Defeat -> retry: same level, clean board, full Crypt, default starting Ectoplasm, wave 1 again. */
        retry() {
            const level = store.get().level;
            for (const e of enemies) e.node.destroy({ children: true });
            enemies.length = 0;
            for (const p of projs) p.node.destroy();
            projs.length = 0;
            for (let i = minions.length - 1; i >= 0; i--) removeMinion(i, false);
            for (const p of particles) p.g.destroy();
            particles.length = 0;
            for (const a of pulses) a.g.destroy();
            pulses.length = 0;
            spawnQueue = [];
            spawnToggle = 0;
            selectedTower = null;
            clearTowers(false);
            fx.clear();
            buildMap(level);
            applyLevelFeatures(level);
            previewWave(level);
            store.patch({
                ecto: startEcto(), health: startHealth(), maxHealth: startHealth(), runShards: 0,
                waveActive: false, gameOver: false, victory: false,
                buildTile: null, summon: null, cast: null, repair: false, selected: null, notice: '',
            });
            track('level_retry', { level });
        },
    };

    function shoot(t: Tower, target: Enemy) {
        const x = px(t.c), y = py(t.r);
        const g = new Graphics();
        let p: Proj;
        if (t.kind === 'skeleton') {
            g.circle(0, 0, 5).fill(0xe5e7eb);
            p = { node: g, x, y, target, tx: target.x, ty: target.y, speed: 520 * K, dmg: TOWER_STATS.skeleton.damage * (Math.random() < skeletonCritChance() ? 2 : 1), aoe: 0 };
        } else {
            g.circle(0, 0, 11).fill(0xf97316).stroke({ width: 2, color: 0x7c2d12 });
            p = { node: g, x, y, tx: target.x, ty: target.y, speed: 300 * K, dmg: TOWER_STATS.catapult.damage, aoe: catapultSplash() * T };
        }
        g.scale.set(K);
        g.position.set(x, y);
        p.poison = t.poisonT > 0;
        projLayer.addChild(g);
        projs.push(p);
    }

    function explode(x: number, y: number, r: number) {
        const g = new Graphics();
        g.circle(0, 0, r).fill({ color: 0xf97316, alpha: 0.5 });
        g.position.set(x, y);
        projLayer.addChild(g);
        let life = 0.25;
        const tick = (tk: { deltaMS: number }) => {
            life -= tk.deltaMS / 1000;
            if (!g.destroyed) g.alpha = Math.max(0, life / 0.25);
            if (life <= 0) { app.ticker.remove(tick as never); if (!g.destroyed) g.destroy(); }
        };
        app.ticker.add(tick as never);
    }

    function finishLevel() {
        const s = store.get();
        const level = s.level;
        for (let i = minions.length - 1; i >= 0; i--) removeMinion(i, true);
        track('level_completed', { level, health: s.health });
        awardShards(1, 'level_complete');
        meta.unlockLevel(Math.min(MAX_LEVEL, level + 1));
        if (level >= MAX_LEVEL) {
            store.patch({ waveActive: false, victory: true, buildTile: null });
            track('victory', { health: s.health });
            return;
        }
        const next = level + 1;
        const bonus = 10 + level * 2;
        store.patch({ waveActive: false, level: next, ecto: s.ecto + bonus });
        if (gridSizeFor(next) !== gridSizeFor(level)) {
            const refund = clearTowers(true);
            buildMap(next);
            store.patch({ buildTile: null });
            const names = ['Midnight Graveyard', 'Drowned Catacombs', 'Blood Moon Forest', 'Victorian Streets', 'The Abyssal Void'];
            setMenuNotice(`Welcome to the ${names[theme]}! Grid is now ${gridSizeFor(next)}x${gridSizeFor(next)}. Towers refunded (+${refund}).`);
            track('grid_expanded', { level: next, size: gridSizeFor(next), theme });
        }
        applyLevelFeatures(next);
        if (next === 10) setMenuNotice('A second spawn gate has opened on the far side!');
        previewWave(next);
    }

    // ---- potions & effects ----
    function addPoison(e: Enemy) {
        if (e.dying > 0) return;
        e.poison.push({ ticks: poisonDotSeconds(), next: 1 }); // stacks: every hit adds another stack of 10 dmg/sec
    }

    function stunNearbyTower(e: Enemy) {
        let best: Tower | null = null, bd = T * 2.5;
        for (const t of towers) {
            const d = Math.hypot(px(t.c) - e.x, py(t.r) - e.y);
            if (d < bd) { bd = d; best = t; }
        }
        if (!best) return;
        if (!best.is_stun_immune) { best.stunT = 2; track('tower_stunned', { kind: best.kind }); }
    }

    function updateEffects(dt: number) {
        clock += dt;
        // Holy Aura: silence towers caught in an Exorcist's 3x3 (only while inside)
        for (const t of towers) t.silenced = false;
        for (const e of enemies) {
            if (e.kind !== 'exorcist' || e.dying > 0) continue;
            const [ec, er] = cellOf(e.x, e.y);
            for (const t of towers) if (Math.abs(t.c - ec) <= 1 && Math.abs(t.r - er) <= 1) t.silenced = true;
            const aura = e.node.children[0] as Graphics;
            aura.alpha = 0.75 + 0.25 * Math.sin(clock * 4);
        }
        for (let i = towers.length - 1; i >= 0; i--) {
            const t = towers[i];
            // decay
            t.decayT += dt;
            if (t.decayT >= DECAY_SECONDS) {
                t.decayT -= DECAY_SECONDS;
                t.integrity--;
                if (t.integrity <= 0) { crumble(i); continue; }
                drawIntegrity(t);
            }
            const low = t.integrity / MAX_INTEGRITY < 0.3;
            if (low !== t.lowTinted) {
                t.lowTinted = low;
                for (let k = 1; k <= 2; k++) (t.node.children[k] as Graphics).tint = low ? 0x7d7d85 : 0xffffff;
            }
            t.node.alpha = (low ? 0.6 + 0.35 * Math.sin(clock * 12) : 1) * (t.silenced ? 0.65 : 1);

            if (t.hasteT > 0) {
                t.hasteT -= dt;
                if (t.hasteT <= 0) { t.hasteT = 0; t.attackSpeed = t.baseSpeed; }
            }
            if (t.poisonT > 0) {
                t.poisonT -= dt;
                if (t.poisonT <= 0) { t.poisonT = 0; t.poisonRing?.destroy(); t.poisonRing = null; }
            }
            if (t.immuneT > 0) {
                t.immuneT -= dt;
                if (t.immuneT <= 0) { t.immuneT = 0; t.is_stun_immune = false; t.immuneRing?.destroy(); t.immuneRing = null; }
            }
            if (t.stunT > 0) {
                t.stunT -= dt;
                if (!t.stunMark) {
                    t.stunMark = new Text({ text: '💫', style: { fontSize: 24 } });
                    t.stunMark.anchor.set(0.5); t.stunMark.y = -34; t.node.addChild(t.stunMark);
                }
                t.stunMark.visible = t.stunT > 0;
            } else if (t.stunMark) t.stunMark.visible = false;
        }
        for (let i = auras.length - 1; i >= 0; i--) {
            const a = auras[i];
            a.life -= dt;
            if (a.life <= 0) { a.g.destroy(); auras.splice(i, 1); continue; }
            a.g.alpha = 0.7 + 0.3 * Math.sin(clock * 5);
        }
        for (let i = pulses.length - 1; i >= 0; i--) {
            const p = pulses[i];
            p.life -= dt;
            if (p.life <= 0) { p.g.destroy(); pulses.splice(i, 1); continue; }
            const k = 1 - p.life / 0.7;
            p.g.scale.set(1 + k * 3); p.g.alpha = 1 - k;
        }
        for (const e of enemies) {
            if (e.dying > 0) continue;
            for (const s of e.poison) {
                s.next -= dt;
                if (s.next <= 0) { s.next += 1; s.ticks--; damage(e, e.kind === 'exorcist' ? 20 : 10); } // Exorcist takes double
            }
            if (e.poison.length) e.poison = e.poison.filter((s) => s.ticks > 0);
            const want = e.poison.length > 0;
            if (want !== e.tinted) {
                e.tinted = want;
                const base = e.kind === 'exorcist' ? 1 : 0; // aura sits at child 0 for exorcists
                for (let i = 0; i < 2; i++) (e.node.children[base + i] as Graphics).tint = want ? 0x66ff66 : 0xffffff;
            }
        }
    }

    function tileFromClient(cx: number, cy: number) {
        const p = canvasPoint(cx, cy);
        const w = toWorld(p.x, p.y);
        return { c: Math.floor(w.x / T), r: Math.floor((w.y - OY) / T) };
    }

    function applyPoltergeist(c: number, r: number) {
        const g = new Graphics();
        for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
            const cc = c + dc, rr = r + dr;
            if (!inGrid(cc, rr)) continue;
            g.rect(cc * T + 2, OY + rr * T + 2, T - 4, T - 4).fill({ color: 0x7dd3fc, alpha: 0.35 }).stroke({ width: 2, color: 0xbae6fd });
        }
        auraLayer.addChild(g);
        auras.push({ g, life: poltergeistDuration() });
        let hit = 0;
        for (const t of towers) {
            if (Math.abs(t.c - c) <= 1 && Math.abs(t.r - r) <= 1) {
                t.hasteT = poltergeistDuration(); t.attackSpeed = t.baseSpeed * 3; hit++;
            }
        }
        track('potion_poltergeist_applied', { towers: hit });
    }
    function applyPoison(t: Tower) {
        t.poisonT = 15;
        if (!t.poisonRing) {
            const g = new Graphics();
            g.roundRect(-28, -28, 56, 56, 8).stroke({ width: 4, color: 0x39ff14 });
            t.node.addChild(g); t.poisonRing = g;
        }
        track('potion_poison_applied', { kind: t.kind });
    }
    function applyElixir(t: Tower) {
        t.cd = 0; t.stunT = 0;
        t.immuneT = 20; t.is_stun_immune = true;
        if (!t.immuneRing) {
            const g = new Graphics();
            g.circle(0, 0, 32).stroke({ width: 3, color: 0x1d4ed8 });
            t.node.addChild(g); t.immuneRing = g;
        }
        const pg = new Graphics();
        pg.circle(0, 0, T * 0.5).fill({ color: 0x1e3a8a, alpha: 0.35 }).stroke({ width: 4, color: 0x1d4ed8 });
        pg.position.set(px(t.c), py(t.r));
        projLayer.addChild(pg);
        pulses.push({ g: pg, life: 0.7 });
        track('potion_elixir_applied', { kind: t.kind });
    }
    function tryCast(c: number, r: number): boolean {
        const kind = store.get().cast;
        if (!kind || !inGrid(c, r)) return false;
        if (kind === 'poltergeist') applyPoltergeist(c, r);
        else {
            const t = towers.find((q) => q.c === c && q.r === r);
            if (!t) { setMenuNotice('Drop it on a tower!'); return true; }
            if (kind === 'poison') applyPoison(t); else applyElixir(t);
        }
        store.patch({ cast: null });
        hoverTile = null;
        return true;
    }
    function drawHover() {
        hov.clear();
        const st = store.get();
        const k = st.cast;
        if (!k || !hoverTile) return;
        const { c, r } = hoverTile;
        if (!inGrid(c, r)) return;
        if (k === 'poltergeist') {
            for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
                const cc = c + dc, rr = r + dr;
                if (!inGrid(cc, rr)) continue;
                hov.rect(cc * T + 1, OY + rr * T + 1, T - 2, T - 2).fill({ color: 0xffffff, alpha: 0.15 }).stroke({ width: 2, color: 0xffffff });
            }
        } else {
            const has = towers.some((q) => q.c === c && q.r === r);
            hov.rect(c * T + 1, OY + r * T + 1, T - 2, T - 2).stroke({ width: 3, color: has ? 0x39ff14 : 0xef4444 });
        }
    }

    // ---- main update ----
    function update(dt: number) {
        const st = store.get();
        if (st.gameOver || st.victory) return;
        fx.clear();

        // spawning
        if (spawnQueue.length) {
            spawnTimer -= dt;
            if (spawnTimer <= 0) {
                makeEnemy(spawnQueue.shift()!, gate2 ? spawnToggle++ % 2 : 0);
                spawnTimer = Math.max(0.1, 0.8 * Math.pow(0.92, st.level - 1));
            }
        }

        updateEffects(dt);

        // slow auras (Exorcists are immune)
        for (const e of enemies) { e.slow = 1; e.stopped = false; }
        for (const t of towers) if (t.kind === 'banshee' && t.stunT <= 0 && !t.silenced) {
            const tx = px(t.c), ty = py(t.r);
            for (const e of enemies) {
                if (e.dying <= 0 && e.kind !== 'exorcist' && Math.hypot(e.x - tx, e.y - ty) <= RANGE.banshee * T) e.slow = 1 - (TOWER_STATS.banshee.slowMultiplier ?? 0);
            }
        }

        // minions (walk backwards toward the spawn gate)
        for (let i = minions.length - 1; i >= 0; i--) {
            const m = minions[i];
            m.timer -= dt;
            if (m.timer <= 0) { removeMinion(i, true); track('minion_expired'); continue; }
            m.bar.clear().rect(-20, -34, 40, 5).fill(0x000000).rect(-20, -34, 40 * (m.timer / m.max), 5).fill(0xa3e635);
            let target: Enemy | null = null, bd = T * 0.75;
            for (const e of enemies) {
                if (e.dying > 0) continue;
                const d = Math.hypot(e.x - m.x, e.y - m.y);
                if (d < bd) { bd = d; target = e; }
            }
            if (target) {
                target.stopped = true;
                damage(target, 30 * dt);
                fx.moveTo(m.x, m.y).lineTo(target.x, target.y).stroke({ width: 3, color: 0xbef264 });
                continue;
            }
            if (occupied.has(key(m.tc, m.tr))) {
                const [cc, cr] = cellOf(m.x, m.y);
                const n = nextCell(distS, cc, cr);
                if (n) { m.tc = n[0]; m.tr = n[1]; }
            }
            let step = ENEMIES.teen.speed * T * dt;
            let guard = 0;
            while (step > 0 && guard++ < 8) {
                const tx = px(m.tc), ty = py(m.tr);
                const dx = tx - m.x, dy = ty - m.y, dist = Math.hypot(dx, dy);
                if (dist <= step) {
                    m.x = tx; m.y = ty; step -= dist;
                    if (m.tc === 0 && m.tr === spawnRow) { step = 0; break; }
                    const n = nextCell(distS, m.tc, m.tr);
                    if (!n) { step = 0; break; }
                    m.tc = n[0]; m.tr = n[1];
                } else { m.x += (dx / dist) * step; m.y += (dy / dist) * step; step = 0; }
            }
            m.node.position.set(m.x, m.y);
        }

        // enemies
        for (let i = enemies.length - 1; i >= 0; i--) {
            const e = enemies[i];
            if (e.dying > 0) {
                e.dying -= dt;
                const a = Math.max(0, e.dying / 0.45);
                e.node.alpha = a;
                e.node.scale.set(K * (0.6 + 0.4 * a));
                e.node.x -= 160 * K * dt; // run away
                if (e.dying <= 0) { e.node.destroy({ children: true }); enemies.splice(i, 1); }
                continue;
            }
            if (e.stopped) continue;
            // Hallowed Ground: pause 2s and regenerate 25% max HP on entering a zone
            const [hc, hr] = cellOf(e.x, e.y);
            const zid = inGrid(hc, hr) ? (hallow.get(key(hc, hr)) ?? -1) : -1;
            if (zid !== e.zone) {
                e.zone = zid;
                if (zid >= 0) {
                    e.hallowPause = 2;
                    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.25);
                    drawBar(e);
                    track('enemy_hallowed_heal', { kind: e.kind });
                }
            }
            if (e.hallowPause > 0) { e.hallowPause -= dt; continue; }
            if (e.kind === 'vlogger') {
                if (e.pause > 0) { e.pause -= dt; continue; }
                e.nextPause -= dt;
                if (e.nextPause <= 0) { e.pause = 1; e.nextPause = 3 + Math.random() * 3; stunNearbyTower(e); continue; }
            }
            // target tile was walled off: re-route from where we stand
            if (e.kind !== 'vandal' && occupied.has(key(e.tc, e.tr))) {
                const [cc, cr] = cellOf(e.x, e.y);
                const n = nextCellW(cc, cr);
                if (n) { e.tc = n[0]; e.tr = n[1]; }
            }
            let step = ENEMIES[e.kind].speed * T * e.slow * dt;
            let reached = false, guard = 0;
            if (e.kind === 'vandal') {
                // walks a straight line to the Crypt, smashing any Cursed Tombstone in the way
                const tx = px(cryptC), ty = py(cryptR);
                const dx = tx - e.x, dy = ty - e.y, dist = Math.hypot(dx, dy);
                e.wp = 1e6 - dist;
                if (dist <= step + 4) reached = true;
                else { e.x += (dx / dist) * step; e.y += (dy / dist) * step; }
                const [vc, vr] = cellOf(e.x, e.y);
                const ti = towers.findIndex((q) => q.kind === 'tombstone' && q.c === vc && q.r === vr);
                if (ti >= 0) crumble(ti, 'A Vandal smashed a Cursed Tombstone!');
                step = 0;
            }
            while (step > 0 && guard++ < 8) {
                const tx = px(e.tc), ty = py(e.tr);
                const dx = tx - e.x, dy = ty - e.y, dist = Math.hypot(dx, dy);
                if (dist <= step) {
                    e.x = tx; e.y = ty; step -= dist;
                    if (e.tc === cryptC && e.tr === cryptR) { reached = true; break; }
                    const n = nextCellW(e.tc, e.tr);
                    if (!n) { step = 0; break; }
                    e.tc = n[0]; e.tr = n[1];
                    e.wp = 1e6 - distW[n[1] * N + n[0]];
                } else { e.x += (dx / dist) * step; e.y += (dy / dist) * step; step = 0; }
            }
            e.node.position.set(e.x, e.y);
            if (reached) {
                e.node.destroy({ children: true });
                enemies.splice(i, 1);
                const h = store.get().health - 1;
                store.patch({ health: h });
                track('crypt_hit', { health: h });
                if (h <= 0) {
                    store.patch({ gameOver: true, buildTile: null });
                    track('game_over', { level: st.level });
                    return;
                }
            }
        }

        // towers
        for (const t of towers) {
            if (t.kind === 'banshee' || t.kind === 'tombstone' || t.stunT > 0 || t.silenced) continue;
            const tx = px(t.c), ty = py(t.r);
            if (t.kind === 'werewolf') {
                t.cd -= dt;
                let best: Enemy | null = null, bd = RANGE.werewolf * T;
                for (const e of enemies) {
                    if (e.dying > 0) continue;
                    const d = Math.hypot(e.x - tx, e.y - ty);
                    if (d <= bd) { bd = d; best = e; }
                }
                if (!best) continue;
                if (best.kind === 'vlogger') {
                    // special event: vlogger becomes a Werewolf Minion
                    const idx = enemies.indexOf(best);
                    enemies.splice(idx, 1);
                    best.node.destroy({ children: true });
                    spawnMinion(best.x, best.y);
                    track('werewolf_vlogger_converted');
                } else {
                    if (t.cd <= 0) {
                        damage(best, TOWER_STATS.werewolf.damage);
                        if (t.poisonT > 0) addPoison(best);
                        t.cd = 1 / t.attackSpeed;
                        t.flash = 0.15;
                    }
                    if (t.flash > 0) { t.flash -= dt; fx.moveTo(tx, ty).lineTo(best.x, best.y).stroke({ width: 4, color: 0xfca5a5 }); }
                }
                continue;
            }
            t.cd -= dt;
            if (t.cd > 0) continue;
            let best: Enemy | null = null, bestProg = -1;
            for (const e of enemies) {
                if (e.dying > 0) continue;
                if (Math.hypot(e.x - tx, e.y - ty) > RANGE[t.kind] * T) continue;
                if (e.wp > bestProg) { best = e; bestProg = e.wp; }
            }
            if (best) { shoot(t, best); t.cd = 1 / t.attackSpeed; }
        }

        // projectiles
        for (let i = projs.length - 1; i >= 0; i--) {
            const p = projs[i];
            if (p.target && p.target.dying <= 0 && p.target.hp > 0 && !p.target.node.destroyed) { p.tx = p.target.x; p.ty = p.target.y; }
            else if (p.target) { p.node.destroy(); projs.splice(i, 1); continue; }
            const dx = p.tx - p.x, dy = p.ty - p.y, dist = Math.hypot(dx, dy), step = p.speed * dt;
            if (dist <= step) {
                if (p.aoe > 0) {
                    explode(p.tx, p.ty, p.aoe);
                    for (const e of enemies.slice()) if (e.dying <= 0 && Math.hypot(e.x - p.tx, e.y - p.ty) <= p.aoe) { damage(e, p.dmg); if (p.poison) addPoison(e); }
                } else if (p.target) { damage(p.target, p.dmg); if (p.poison) addPoison(p.target); }
                p.node.destroy(); projs.splice(i, 1);
            } else {
                p.x += (dx / dist) * step; p.y += (dy / dist) * step;
                p.node.position.set(p.x, p.y);
            }
        }

        // particles
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            if (p.life <= 0) { p.g.destroy(); particles.splice(i, 1); continue; }
            p.g.x += p.vx * dt; p.g.y += p.vy * dt; p.g.alpha = p.life / 0.6;
        }

        // level end
        if (st.waveActive && !spawnQueue.length && enemies.length === 0) finishLevel();
    }

    let lastRem = -1, anim = 0;
    const tick = (tk: { deltaMS: number }) => {
        const dt = Math.min(tk.deltaMS, 50) / 1000;
        anim += dt;
        for (const f of flickers) f.g.alpha = f.base - f.amp * (0.5 + 0.5 * Math.sin(anim * 9 + f.ph)) * (0.6 + 0.4 * Math.sin(anim * 23 + f.ph * 2));
        for (const f of hallowFlick) f.g.alpha = f.base - f.amp * (0.5 + 0.5 * Math.sin(anim * 7 + f.ph));
        for (const fn of ambientTicks) fn(anim, dt);
        drawHover();
        updateGhost();
        update(dt);
        const st = store.get();
        if (st.waveActive) {
            const rem = spawnQueue.length + enemies.length;
            if (rem !== lastRem) { lastRem = rem; store.patch({ remaining: rem }); }
        } else lastRem = -1;
    };
    app.ticker.add(tick as never);

    return {
        destroy() {
            app.ticker.remove(tick as never);
            app.stage.off('pointerdown', onDown);
            app.stage.off('pointermove', onMove);
            app.stage.off('pointerup', onUp);
            app.stage.off('pointerupoutside', onUp);
            app.stage.off('pointercancel', onUp);
            unsub();
            offResize();
            if (noticeTimer) clearTimeout(noticeTimer);
            active = null;
        },
    };
}
