/**
 * Procedural "hand-drawn" dark gothic graveyard art for the Pixi scene.
 * Everything is drawn from shapes so it scales with the grid.
 */
import { Container, Graphics } from 'pixi.js';

export interface Flicker { g: Container; base: number; ph: number; amp: number }
export interface Mist { g: Graphics; x0: number; speed: number; ph: number }

function rng(seed: number) {
    let s = (seed * 9301 + 49297) % 233280 || 1;
    return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}
const hash = (c: number, r: number) => Math.abs((c * 73856093) ^ (r * 19349663)) % 1000;

function groundGrave(bg: Graphics, N: number, T: number, OY: number, spawnRow: number, cryptRow: number) {
    const rand = rng(N * 7 + 3);
    const W = N * T;
    bg.rect(-600, OY - 600, W + 1200, W + 1200).fill(0x0e0a18);
    const grass = [0x1a2a27, 0x182621, 0x1d2b2a, 0x20232f, 0x1b2a22];
    for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) {
        const x = c * T, y = OY + r * T;
        const cobble = r === cryptRow && c >= N - 3;
        const dirt = r === spawnRow && c <= 1;
        if (cobble) {
            bg.rect(x, y, T + 0.5, T + 0.5).fill(0x3a3d48);
            for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
                const off = (j % 2) * T * 0.12;
                bg.roundRect(x + i * T / 4 + off + 1, y + j * T / 4 + 1, T / 4 - 2, T / 4 - 2, 3).fill(0x4b4f5c).stroke({ width: 1, color: 0x22242c });
            }
            continue;
        }
        bg.rect(x, y, T + 0.5, T + 0.5).fill(dirt ? 0x4a3a30 : grass[Math.floor(rand() * grass.length)]);
        for (let i = 0; i < 4; i++) {
            const gx = x + rand() * T, gy = y + rand() * T;
            bg.moveTo(gx, gy).lineTo(gx - 2, gy - 6).moveTo(gx, gy).lineTo(gx + 2, gy - 7).stroke({ width: 1.2, color: 0x3d5a40, alpha: 0.8 });
        }
        if (rand() < 0.22) bg.ellipse(x + T / 2, y + T / 2, T * 0.35, T * 0.2).fill({ color: 0x3b2a5a, alpha: 0.25 });
        // faint grid lines so tiles are readable
        bg.rect(x, y, T, T).stroke({ width: 1, color: 0x000000, alpha: 0.18 });
    }
}

function tree(g: Graphics, rand: () => number) {
    g.moveTo(-9, 28).lineTo(-6, 6).lineTo(-10, -10).lineTo(-4, -22).lineTo(4, -22).lineTo(8, -8).lineTo(5, 8).lineTo(10, 28).closePath()
        .fill(0x1a120f).stroke({ width: 2, color: 0x0a0605 });
    for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (rand() - 0.5) * 2.6;
        const len = 18 + rand() * 18;
        const sx = (rand() - 0.5) * 8, sy = -16 - rand() * 6;
        const mx = sx + Math.cos(a) * len * 0.5 + (rand() - 0.5) * 8, my = sy + Math.sin(a) * len * 0.5;
        const ex = sx + Math.cos(a) * len, ey = sy + Math.sin(a) * len;
        g.moveTo(sx, sy).lineTo(mx, my).lineTo(ex, ey).stroke({ width: 3, color: 0x1a120f });
        const a2 = a + (rand() - 0.5) * 1.6;
        g.moveTo(mx, my).lineTo(mx + Math.cos(a2) * 12, my + Math.sin(a2) * 12).stroke({ width: 2, color: 0x1a120f });
    }
    // knot hole glint
    g.ellipse(0, 0, 2.5, 4).fill(0x050304);
}
function tomb(g: Graphics, kind: number) {
    if (kind === 0) {
        g.moveTo(-11, 16).lineTo(-11, -4).arc(0, -4, 11, Math.PI, 0).lineTo(11, 16).closePath()
            .fill(0x5b606e).stroke({ width: 2, color: 0x20232c });
        g.moveTo(0, -8).lineTo(0, 4).moveTo(-4, -3).lineTo(4, -3).stroke({ width: 2, color: 0x2b2f3a });
        g.moveTo(-11, 16).lineTo(-3, 10).lineTo(0, 16).fill({ color: 0x2f5a3a, alpha: 0.7 });
    } else {
        g.rect(-4, -18, 8, 36).fill(0x575c69).stroke({ width: 2, color: 0x20232c });
        g.rect(-13, -10, 26, 7).fill(0x575c69).stroke({ width: 2, color: 0x20232c });
    }
}
function lantern(g: Graphics) {
    g.ellipse(0, 4, 17, 13).fill(0xe8691a).stroke({ width: 2, color: 0x6b2a06 });
    g.ellipse(-7, 4, 7, 12).stroke({ width: 1.5, color: 0x9c3f0b });
    g.ellipse(7, 4, 7, 12).stroke({ width: 1.5, color: 0x9c3f0b });
    g.rect(-2, -10, 4, 6).fill(0x2f5a2a);
    g.poly([-9, 0, -3, -4, -2, 2]).fill(0xffe066);
    g.poly([9, 0, 3, -4, 2, 2]).fill(0xffe066);
    g.moveTo(-9, 9).lineTo(-5, 6).lineTo(-2, 10).lineTo(2, 6).lineTo(5, 10).lineTo(9, 7).stroke({ width: 2, color: 0xffe066 });
}

/** Decorations live in a ring OUTSIDE the playable grid so the board itself is entirely open grass. */
function decorGrave(layer: Container, N: number, T: number, K: number, OY: number, spawnRow: number, cryptRow: number, flickers: Flicker[]) {
    for (let c = -2; c <= N + 1; c++) for (let r = -2; r <= N + 1; r++) {
        const inside = c >= 0 && c < N && r >= 0 && r < N;
        if (inside) continue;
        if ((c === -1 && Math.abs(r - spawnRow) <= 1) || (c === N && Math.abs(r - cryptRow) <= 1)) continue;
        const h = hash(c + 5, r + 5);
        const cx = c * T + T / 2, cy = OY + r * T + T / 2;
        const rand = rng(h + 1);
        let node: Graphics | null = null;
        if (h % 3 === 0) { node = new Graphics(); tree(node, rand); node.scale.set(K * 1.2); }
        else if (h % 5 === 0) { node = new Graphics(); tomb(node, h % 2); node.rotation = (rand() - 0.5) * 0.4; node.scale.set(K * 0.9); }
        else if (h % 7 === 1) {
            const wrap = new Container();
            const glow = new Graphics();
            glow.circle(0, 4, 30).fill({ color: 0xff8a1f, alpha: 0.22 }).circle(0, 4, 20).fill({ color: 0xffa530, alpha: 0.22 });
            const l = new Graphics(); lantern(l);
            wrap.addChild(glow, l); wrap.scale.set(K * 0.7); wrap.position.set(cx, cy + T * 0.1);
            layer.addChild(wrap);
            flickers.push({ g: glow, base: 1, ph: rand() * 6, amp: 0.25 });
            continue;
        }
        if (node) { node.position.set(cx, cy); layer.addChild(node); }
    }
}

function flame(g: Graphics, color: number, inner: number) {
    g.moveTo(0, -22).bezierCurveTo(12, -8, 9, 4, 0, 6).bezierCurveTo(-9, 4, -12, -8, 0, -22).fill({ color, alpha: 0.9 });
    g.moveTo(0, -12).bezierCurveTo(6, -4, 4, 3, 0, 4).bezierCurveTo(-4, 3, -6, -4, 0, -12).fill({ color: inner, alpha: 0.9 });
}

function gargoyle(g: Graphics, x: number, y: number, s = 1) {
    g.poly([x - 14 * s, y + 4 * s, x - 6 * s, y - 14 * s, x - 2 * s, y + 2 * s]).fill(0x2b2d36); // wing
    g.poly([x + 14 * s, y + 4 * s, x + 6 * s, y - 14 * s, x + 2 * s, y + 2 * s]).fill(0x2b2d36);
    g.ellipse(x, y + 4 * s, 7 * s, 9 * s).fill(0x3a3d49).stroke({ width: 1.5, color: 0x15161b });
    g.circle(x, y - 6 * s, 5 * s).fill(0x3a3d49).stroke({ width: 1.5, color: 0x15161b });
    g.poly([x - 5 * s, y - 9 * s, x - 7 * s, y - 15 * s, x - 2 * s, y - 10 * s]).fill(0x3a3d49);
    g.poly([x + 5 * s, y - 9 * s, x + 7 * s, y - 15 * s, x + 2 * s, y - 10 * s]).fill(0x3a3d49);
    g.circle(x - 2 * s, y - 6 * s, 1 * s).fill(0xff3b3b).circle(x + 2 * s, y - 6 * s, 1 * s).fill(0xff3b3b);
}

/** Rusted gothic gate with gargoyle-topped pillars, drawn across the path in ~60-unit local space. */
export function makeGate(): Container {
    const c = new Container();
    const g = new Graphics();
    // portal swirl on the ground
    for (let i = 0; i < 3; i++) g.circle(18, 0, 16 - i * 5).stroke({ width: 2, color: 0xa78bfa, alpha: 0.5 });
    // pillars
    for (const y of [-44, 44]) {
        g.rect(-14, y - 14, 28, 28).fill(0x4b4f5c).stroke({ width: 2, color: 0x1a1b22 });
        g.rect(-10, y - 10, 20, 3).fill(0x3a3d49).rect(-10, y + 2, 20, 3).fill(0x3a3d49);
        g.rect(-3, y - 6, 6, 8).fill({ color: 0xb69cff, alpha: 0.9 }); // glowing rune
        gargoyle(g, 0, y - (y < 0 ? 24 : 24), 1);
    }
    // rusty bars + rails
    g.rect(-6, -30, 4, 60).fill(0x7c4a2d);
    for (let y = -26; y <= 26; y += 9) {
        g.moveTo(-4, y).lineTo(-4, y - 0).stroke({ width: 1, color: 0x7c4a2d });
    }
    for (let y = -30; y <= 30; y += 10) {
        g.rect(-7, y - 1, 3, 12).fill(0x6a3d26).poly([-7, y - 1, -5.5, y - 7, -4, y - 1]).fill(0x8b5a3a);
    }
    g.rect(-8, -32, 8, 3).fill(0x5a3a28).rect(-8, 29, 8, 3).fill(0x5a3a28);
    c.addChild(g);
    return c;
}

/** Crumbling mausoleum with green/purple spirit fire. Flame graphics are returned for flicker. */
export function makeCrypt(flickers: Flicker[]): Container {
    const c = new Container();
    const g = new Graphics();
    // body
    g.rect(-34, -12, 68, 46).fill(0x4b4f5c).stroke({ width: 2.5, color: 0x1a1b22 });
    g.poly([-40, -12, 0, -42, 40, -12]).fill(0x2f323d).stroke({ width: 2.5, color: 0x1a1b22 });
    for (let i = -3; i <= 3; i++) g.moveTo(i * 10, -14).lineTo(i * 6, -38 + Math.abs(i) * 8).stroke({ width: 1, color: 0x1a1b22, alpha: 0.7 });
    // spires
    g.poly([-38, -12, -34, -34, -30, -12]).fill(0x3a3d49).poly([30, -12, 34, -34, 38, -12]).fill(0x3a3d49);
    // door
    g.moveTo(-13, 34).lineTo(-13, 4).bezierCurveTo(-13, -10, 13, -10, 13, 4).lineTo(13, 34).closePath().fill(0x0d0b12).stroke({ width: 2, color: 0x6b7080 });
    for (let x = -9; x <= 9; x += 6) g.moveTo(x, 34).lineTo(x, 0).stroke({ width: 1.5, color: 0x3a3d49 });
    g.circle(0, -18, 5).fill(0x4ade80).stroke({ width: 1.5, color: 0x14532d });
    // crumbling chips + cracks
    g.moveTo(-34, 10).lineTo(-26, 16).lineTo(-30, 24).stroke({ width: 1.5, color: 0x1a1b22 });
    g.poly([30, -12, 38, -12, 34, -6]).fill(0x0e0a18);
    // steps
    g.rect(-20, 34, 40, 5).fill(0x3a3d49).rect(-26, 39, 52, 5).fill(0x30333d);
    c.addChild(g);
    gargoyle(g, -34, -40, 0.8);
    // braziers with spirit fire
    const specs: [number, number, number, number][] = [[-48, 22, 0xa855f7, 0xe9d5ff], [48, 22, 0xa855f7, 0xe9d5ff], [-14, -46, 0x4ade80, 0xd9f99d], [14, -46, 0x4ade80, 0xd9f99d]];
    for (const [x, y, col, inner] of specs) {
        const b = new Graphics();
        if (y > 0) { b.rect(-2, 8, 4, 18).fill(0x3a3d49); b.poly([-8, 8, 8, 8, 4, 14, -4, 14]).fill(0x4b4f5c); }
        const glow = new Graphics();
        glow.circle(0, -6, 18).fill({ color: col, alpha: 0.25 });
        const f = new Graphics();
        flame(f, col, inner);
        const holder = new Container();
        holder.addChild(glow, f); holder.position.set(0, 0);
        const w = new Container();
        w.addChild(b, holder); w.position.set(x, y);
        c.addChild(w);
        flickers.push({ g: holder, base: 1, ph: Math.random() * 6, amp: 0.2 });
    }
    return c;
}

export function makeMist(layer: Container, N: number, T: number, OY: number, mists: Mist[]) {
    for (let i = 0; i < 9; i++) {
        const g = new Graphics();
        for (let k = 0; k < 4; k++) g.ellipse(0, 0, 150 - k * 28, 40 - k * 7).fill({ color: 0xb6c4e0, alpha: 0.05 });
        const y = OY + 40 + (i / 9) * (N * T - 40);
        g.position.set((i * 97) % (N * T), y);
        layer.addChild(g);
        mists.push({ g, x0: g.x, speed: 6 + (i % 4) * 3, ph: i });
    }
}


/* ================= themes ================= */
export type Tick = (t: number, dt: number) => void;

function jitterPoly(rand: () => number, cx: number, cy: number, rad: number, n = 9): number[] {
    const pts: number[] = [];
    for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, r = rad * (0.78 + rand() * 0.3);
        pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9);
    }
    return pts;
}

export function drawGround(bg: Graphics, theme: number, N: number, T: number, OY: number, spawnRow: number, cryptRow: number) {
    if (theme === 0) { groundGrave(bg, N, T, OY, spawnRow, cryptRow); return; }
    const rand = rng(N * 11 + theme);
    const W = N * T;
    const back = [0, 0x07161a, 0x14080a, 0x14161c, 0][theme];
    if (theme !== 4) bg.rect(-600, OY - 600, W + 1200, W + 1200).fill(back);
    for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) {
        const x = c * T, y = OY + r * T;
        if (theme === 1) {
            const walk = r === spawnRow || r === cryptRow || c <= 1 || c >= N - 2;
            if (walk) {
                bg.rect(x, y, T + 0.5, T + 0.5).fill(0x4a5256);
                bg.rect(x + 2, y + 2, T - 4, T / 2 - 3).stroke({ width: 1, color: 0x1d2224 });
                bg.rect(x + 2, y + T / 2, T - 4, T / 2 - 3).stroke({ width: 1, color: 0x1d2224 });
                if (rand() < 0.4) bg.ellipse(x + rand() * T, y + rand() * T, 5, 3).fill({ color: 0x2f5a3a, alpha: 0.6 });
            } else {
                bg.rect(x, y, T + 0.5, T + 0.5).fill([0x0f2a2e, 0x11302f, 0x0d2528][Math.floor(rand() * 3)]);
                bg.ellipse(x + rand() * T, y + rand() * T, T * 0.28, T * 0.07).stroke({ width: 1.2, color: 0x4d8a87, alpha: 0.5 });
                if (rand() < 0.2) bg.ellipse(x + rand() * T, y + rand() * T, 6, 3).fill({ color: 0x3b6b3a, alpha: 0.7 });
                bg.rect(x, y, T, T).stroke({ width: 1, color: 0x000000, alpha: 0.18 });
            }
        } else if (theme === 2) {
            bg.rect(x, y, T + 0.5, T + 0.5).fill([0x2a1414, 0x301717, 0x25110f, 0x2c1a1a][Math.floor(rand() * 4)]);
            for (let i = 0; i < 4; i++) {
                const gx = x + rand() * T, gy = y + rand() * T;
                bg.moveTo(gx, gy).lineTo(gx - 3, gy - 7).moveTo(gx, gy).lineTo(gx + 2, gy - 8).stroke({ width: 1.2, color: 0x6b2a22, alpha: 0.8 });
            }
            if (rand() < 0.18) bg.ellipse(x + T / 2, y + T / 2, T * 0.3, T * 0.16).fill({ color: 0x6a0f14, alpha: 0.45 });
            bg.rect(x, y, T, T).stroke({ width: 1, color: 0x000000, alpha: 0.2 });
        } else if (theme === 3) {
            bg.rect(x, y, T + 0.5, T + 0.5).fill([0x2b3038, 0x303641, 0x272c34][Math.floor(rand() * 3)]);
            for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
                const off = (j % 2) * T * 0.16;
                bg.roundRect(x + i * T / 3 + off + 1, y + j * T / 3 + 1, T / 3 - 2, T / 3 - 2, 4).stroke({ width: 1, color: 0x14171c });
            }
            if (rand() < 0.5) bg.ellipse(x + rand() * T, y + rand() * T, T * 0.22, T * 0.06).fill({ color: 0x9fb4d8, alpha: 0.16 });
        } else {
            // floating chunk of broken stone
            const cx = x + T / 2, cy = y + T / 2;
            bg.poly(jitterPoly(rand, cx + 3, cy + 7, T * 0.46)).fill({ color: 0x05020d, alpha: 0.45 });
            const pts = jitterPoly(rand, cx, cy, T * 0.46);
            bg.poly(pts).fill([0x4a4358, 0x544c63, 0x413a50][Math.floor(rand() * 3)]).stroke({ width: 2, color: 0x1c1730 });
            bg.poly(jitterPoly(rand, cx - 3, cy - 4, T * 0.3, 7)).fill({ color: 0x7a7090, alpha: 0.35 });
            bg.moveTo(cx - T * 0.2, cy - T * 0.1).lineTo(cx, cy + T * 0.05).lineTo(cx + T * 0.15, cy + T * 0.25).stroke({ width: 1.3, color: 0x1c1730 });
        }
    }
}

function thorns(g: Graphics, rand: () => number) {
    for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (rand() - 0.5) * 2.4, len = 18 + rand() * 22;
        const bx = (rand() - 0.5) * 18, by = 20;
        const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len * 1.4;
        g.poly([bx - 3, by, ex, ey, bx + 3, by]).fill(0x0a0506).stroke({ width: 1, color: 0x3a0d10 });
        const mx = (bx + ex) / 2, my = (by + ey) / 2;
        g.poly([mx, my, mx + 9 * (rand() < 0.5 ? -1 : 1), my - 6, mx, my - 2]).fill(0x0a0506);
    }
}
function column(g: Graphics, rand: () => number) {
    g.rect(-9, -22, 18, 44).fill(0x59605f).stroke({ width: 2, color: 0x1d2224 });
    g.poly([-12, -22, 12, -22, 8, -28, -8, -28]).fill(0x6b7372);
    g.poly([-9, -22, 9, -22, 9, -14 + rand() * 6, 0, -10, -9, -16]).fill(0x0f2a2e); // broken top
    g.moveTo(-3, -6).lineTo(2, 4).lineTo(-2, 14).stroke({ width: 1.3, color: 0x1d2224 });
}
function rock(g: Graphics, rand: () => number) {
    g.poly(jitterPoly(rand, 0, 0, 20, 7)).fill(0x4a4358).stroke({ width: 2, color: 0x1c1730 });
    g.poly(jitterPoly(rand, -3, -4, 11, 6)).fill({ color: 0x7a7090, alpha: 0.4 });
}

/** Streetlamp used for Hallowed Ground and Victorian gas lamps. */
export function makeLamp(): { node: Container; glow: Container } {
    const node = new Container();
    const glow = new Graphics();
    glow.circle(0, -30, 26).fill({ color: 0xffe066, alpha: 0.3 }).circle(0, -30, 14).fill({ color: 0xfff2a8, alpha: 0.4 });
    const g = new Graphics();
    g.rect(-8, 22, 16, 5).fill(0x1b1b22).rect(-2, -26, 4, 50).fill(0x1b1b22);
    g.roundRect(-8, -42, 16, 18, 3).fill(0xffe066).stroke({ width: 2, color: 0x1b1b22 });
    g.poly([-10, -42, 0, -52, 10, -42]).fill(0x1b1b22);
    node.addChild(glow, g);
    return { node, glow };
}

export function drawDecor(
    layer: Container, theme: number, N: number, T: number, K: number, OY: number,
    spawnRow: number, cryptRow: number, flickers: Flicker[],
) {
    if (theme === 0) { decorGrave(layer, N, T, K, OY, spawnRow, cryptRow, flickers); return; }
    for (let c = -2; c <= N; c++) for (let r = -2; r <= N + 1; r++) {
        const inside = c >= 0 && c < N && r >= 0 && r < N;
        if (inside || c === N) continue;
        if (c === -1 && Math.abs(r - spawnRow) <= 1) continue;
        const h = hash(c + 5, r + 5);
        const cx = c * T + T / 2, cy = OY + r * T + T / 2;
        const rand = rng(h + 1);
        const g = new Graphics();
        let used = true;
        if (h % 3 === 0) {
            if (theme === 1) { column(g, rand); g.scale.set(K * 1.1); }
            else if (theme === 2) { thorns(g, rand); g.scale.set(K * 1.2); }
            else if (theme === 3) {
                const lamp = makeLamp();
                lamp.node.scale.set(K * 0.9); lamp.node.position.set(cx, cy);
                layer.addChild(lamp.node);
                flickers.push({ g: lamp.glow, base: 1, ph: rand() * 6, amp: 0.4 });
                g.destroy(); continue;
            } else { rock(g, rand); g.scale.set(K * 0.9); }
        } else if (h % 5 === 0 && theme !== 4) { tomb(g, h % 2); g.rotation = (rand() - 0.5) * 0.4; g.scale.set(K * 0.9); }
        else if (h % 7 === 1) {
            const glow = new Graphics();
            const col = theme === 4 ? 0xa78bfa : theme === 2 ? 0xff3b30 : 0xff8a1f;
            glow.circle(0, 0, 22).fill({ color: col, alpha: 0.25 }).circle(0, 0, 11).fill({ color: col, alpha: 0.5 });
            glow.position.set(cx, cy);
            layer.addChild(glow);
            flickers.push({ g: glow, base: 1, ph: rand() * 6, amp: 0.3 });
            g.destroy(); continue;
        } else used = false;
        if (used) { g.position.set(cx, cy); layer.addChild(g); } else g.destroy();
    }
}

export function makeBackdrop(layer: Container, theme: number, N: number, T: number, OY: number): Tick | null {
    if (theme !== 4) return null;
    const W = N * T, P = 300;
    const rand = rng(77);
    const stars = Array.from({ length: 16 }, () => ({ x: rand() * P, y: rand() * P, r: 0.8 + rand() * 1.8, a: 0.4 + rand() * 0.6 }));
    const neb = Array.from({ length: 3 }, () => ({ x: rand() * P, y: rand() * P, r: 60 + rand() * 60, c: [0x4c1d95, 0x6d28d9, 0x2e1065][Math.floor(rand() * 3)] }));
    const g = new Graphics();
    const span = Math.ceil((W + 1800) / P) + 1;
    g.rect(-900, OY - 900, span * P, span * P).fill(0x0a0420);
    for (let tx = 0; tx < span; tx++) for (let ty = 0; ty < span; ty++) {
        const ox = -900 + tx * P, oy = OY - 900 + ty * P;
        for (const n of neb) g.circle(ox + n.x, oy + n.y, n.r).fill({ color: n.c, alpha: 0.12 });
        for (const st of stars) g.circle(ox + st.x, oy + st.y, st.r).fill({ color: 0xe9d5ff, alpha: st.a });
    }
    layer.addChild(g);
    return (t) => { g.x = (t * 16) % P; g.y = (t * 7) % P; };
}

export function makeOverlay(layer: Container, theme: number, N: number, T: number, OY: number): Tick {
    const W = N * T;
    const blobs: { g: Graphics; x0: number; sp: number; ph: number; amp: number }[] = [];
    const addBlobs = (count: number, color: number, alpha: number, sc: number, amp: number) => {
        for (let i = 0; i < count; i++) {
            const g = new Graphics();
            for (let k = 0; k < 4; k++) g.ellipse(0, 0, (150 - k * 28) * sc, (40 - k * 7) * sc).fill({ color, alpha });
            g.position.set((i * 97) % W, OY + 40 + (i / count) * (W - 40));
            layer.addChild(g);
            blobs.push({ g, x0: g.x, sp: 6 + (i % 4) * 3, ph: i, amp });
        }
    };
    let extra: Tick | null = null;
    if (theme === 0) addBlobs(9, 0xb6c4e0, 0.05, 1, 60);
    else if (theme === 1) addBlobs(28, 0xa9c4c0, 0.09, 1.7, 120); // heavy fog
    else if (theme === 2) {
        const tint = new Graphics();
        tint.rect(-600, OY - 600, W + 1200, W + 1200).fill({ color: 0xb0101c, alpha: 0.24 });
        layer.addChild(tint);
        addBlobs(8, 0xff6b6b, 0.04, 1, 60);
    } else if (theme === 3) {
        const tint = new Graphics();
        tint.rect(-600, OY - 600, W + 1200, W + 1200).fill({ color: 0x1a2a55, alpha: 0.12 });
        layer.addChild(tint);
        const rain = new Graphics();
        layer.addChild(rain);
        const drops = Array.from({ length: 110 }, () => ({ x: Math.random() * W, y: OY + Math.random() * W, v: 420 + Math.random() * 260 }));
        extra = (_t, dt) => {
            rain.clear();
            for (const d of drops) {
                d.y += d.v * dt;
                if (d.y > OY + W) { d.y = OY - 40; d.x = Math.random() * W; }
                rain.moveTo(d.x, d.y).lineTo(d.x - 3, d.y + 16).stroke({ width: 1.3, color: 0xa8c0ff, alpha: 0.45 });
            }
        };
    } else addBlobs(10, 0x8b5cf6, 0.06, 1.4, 80);
    return (t, dt) => {
        for (const b of blobs) b.g.x = b.x0 + Math.sin(t * 0.15 * (b.sp / 6) + b.ph) * b.amp;
        extra?.(t, dt);
    };
}
