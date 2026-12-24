import { useEffect, useState, type ReactNode } from 'react';
import RundotGameAPI from '@series-inc/rundot-game-sdk/api';
import { store, useStore } from '../state/store.ts';
import { repairCost, castCost, poltergeistDuration, poisonDotSeconds } from '../state/meta.ts';
import { MiniLogo } from './Logo.tsx';
import { describeTower } from '../game/towerStats.ts';
import {
    TOWERS, CASTS, startNextWave, retryLevel, hoverAtClient, MAX_LEVEL,
    type TowerKind, type CastKind,
} from '../game/tdScene.ts';

function track(name: string, props?: Record<string, unknown>) {
    try { void RundotGameAPI.analytics.recordCustomEvent(name, props); } catch { /* offline */ }
}

const INFO: Record<string, string> = {
    repair: 'REPAIR — 10 Ecto. Tap a tower to restore its Structural Integrity. Towers lose 1 every 10 seconds!',
    get poltergeist() { return `POLTERGEIST POTION — ${castCost('poltergeist')} Ecto. Tap the board: a 3x3 aura makes towers inside fire 3x faster for ${poltergeistDuration()}s.`; },
    get poison() { return `GRAVE-ROT — ${castCost('poison')} Ecto. Tap a tower: for 15s its hits poison foes (10 dmg/sec for ${poisonDotSeconds()}s per stack, stacking).`; },
    get elixir() { return `ABYSSAL ELIXIR — ${castCost('elixir')} Ecto. Tap a tower: resets its cooldowns and makes it stun-immune for 20s.`; },
};
const DEFAULT_INFO = 'Pick a SUMMON card, then tap an empty grass tile to raise a defender. Brew potions from ALCHEMY.';

/* ---------- icons ---------- */
function Flask({ color, kind }: { color: string; kind: CastKind }) {
    return (
        <svg width="34" height="40" viewBox="0 0 34 40">
            <rect x="12" y="1" width="10" height="6" rx="2" fill="#7a4a24" stroke="#2a1608" />
            <path d="M13 7h8v7l8 14a5 5 0 0 1-4.4 7.5H9.4A5 5 0 0 1 5 28l8-14z" fill={color} fillOpacity=".85" stroke="#1d1d1d" strokeWidth="1.6" />
            <path d="M9 26h16" stroke="#fff" strokeOpacity=".25" />
            {kind === 'poltergeist' && <path d="M12 29a5 5 0 0 1 10 0v5l-2-1-1.5 1-1.5-1-1.5 1-1.5-1z" fill="#e8f5e0" stroke="#222" strokeWidth=".8" />}
            {kind === 'poison' && <path d="M17 18c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z" fill="#b6ff3d" stroke="#14532d" strokeWidth=".8" />}
            {kind === 'elixir' && <><circle cx="14" cy="27" r="2" fill="#dff" /><circle cx="20" cy="30" r="3" fill="#bff" /><circle cx="18" cy="22" r="1.5" fill="#dff" /></>}
            <circle cx="28" cy="35" r="3.5" fill="#e5e5e5" stroke="#222" strokeWidth=".8" />
        </svg>
    );
}
const POTION_COLOR: Record<CastKind, string> = { poltergeist: '#9ccf7a', poison: '#3ddc3a', elixir: '#3aa7e8' };
const TOWER_BG: Record<TowerKind, string> = { tombstone: '#3a3d49', skeleton: '#3b4a3a', banshee: '#3b4f5f', catapult: '#4a3a24', werewolf: '#3f3a2a' };

/** Stats pulled live from the tower variables (towerStats.ts). */
function StatLines({ kind, dark = true }: { kind: TowerKind; dark?: boolean }) {
    const d = describeTower(kind);
    return (
        <span className={`mt-1 block text-center text-[11px] leading-tight ${dark ? 'opacity-90' : ''}`}>
            Damage: {d.damage} · Fire Rate: {d.fireRate}
            {d.special.map((x) => <span key={x} className="block">{x}</span>)}
        </span>
    );
}

/* ---------- main HUD ---------- */
export default function Hud() {
    const ecto = useStore((s) => s.ecto);
    const health = useStore((s) => s.health);
    const maxHealth = useStore((s) => s.maxHealth);
    const runShards = useStore((s) => s.runShards);
    const level = useStore((s) => s.level);
    const victory = useStore((s) => s.victory);
    const notice = useStore((s) => s.notice);
    const waveActive = useStore((s) => s.waveActive);
    const gameOver = useStore((s) => s.gameOver);
    const bt = useStore((s) => s.buildTile);
    const paused = useStore((s) => s.paused);
    const cast = useStore((s) => s.cast);
    const summon = useStore((s) => s.summon);
    const repair = useStore((s) => s.repair);
    const intr = useStore((s) => s.intruders);
    const remaining = useStore((s) => s.remaining);
    const total = useStore((s) => s.total);
    const selected = useStore((s) => s.selected);
    const [menuOpen, setMenuOpen] = useState(false);
    const [intrOpen, setIntrOpen] = useState(false);

    const refund = (kind: CastKind) => store.patch({ ecto: store.get().ecto + CASTS[kind].cost, cast: null });
    const cancelAll = () => {
        const s = store.get();
        if (s.cast) { refund(s.cast); track('hotbar_cancelled', { kind: s.cast }); }
        store.patch({ summon: null, repair: false, buildTile: null });
    };
    const selectCast = (kind: CastKind) => {
        const s = store.get();
        if (s.ecto < CASTS[kind].cost) return;
        if (s.cast) refund(s.cast);
        store.patch({ ecto: store.get().ecto - CASTS[kind].cost, cast: kind, buildTile: null, summon: null, repair: false });
        track('hotbar_selected', { kind, cost: CASTS[kind].cost });
        setMenuOpen(false);
    };
    const pickTower = (k: TowerKind) => {
        const s = store.get();
        if (s.cast) refund(s.cast);
        store.patch({ repair: false });
        store.patch({ summon: k, buildTile: null });
        track('summon_selected', { kind: k });
        setMenuOpen(false);
    };
    const pickRepair = () => {
        const s = store.get();
        if (s.cast) refund(s.cast);
        store.patch({ repair: true, summon: null, buildTile: null });
        track('repair_tool_selected');
        setMenuOpen(false);
    };

    useEffect(() => {
        const move = (e: PointerEvent) => { if (store.get().cast) hoverAtClient(e.clientX, e.clientY); };
        window.addEventListener('pointermove', move);
        return () => window.removeEventListener('pointermove', move);
    }, []);

    const playAgain = () => {
        track('game_retry');
        store.patch({ startLevel: 1, phase: 'menu' }); // new campaign after a victory
        setTimeout(() => store.patch({ phase: 'playing' }), 50);
    };

    const pct = total > 0 ? (waveActive ? remaining / total : 1) * 100 : 0;
    const blocked = waveActive || gameOver || victory;
    const modeLabel = cast ? CASTS[cast].name : summon ? TOWERS[summon].name : repair ? `Repair (${repairCost()} Ecto)` : null;
    const modeHint = cast ? (cast === 'poltergeist' ? 'Tap the board to place the aura' : 'Tap a tower') : repair ? 'Tap a tower to repair' : 'Drag the ghost, release to place';

    return (
        <div className="gothic pointer-events-none absolute inset-0 z-10 flex flex-col justify-between text-[#e8dcc0]">

            {/* ---------- header: solid dark bar + collapsible intruders tab ---------- */}
            <div className="relative z-30">
                <div className="pointer-events-auto bg-[#0d0a14] pt-safe-top shadow-[0_2px_8px_#000]">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 px-3 pb-6 pt-2">
                        <div className="text-left leading-none">
                            <div className="text-[10px] tracking-widest text-teal-300/70">ECTOPLASM</div>
                            <div className="text-3xl text-teal-200">🧪 {ecto}</div>
                        </div>
                        <MiniLogo className="logo-glow w-[170px]" />
                        <div className="text-right leading-none">
                            <div className="text-[10px] tracking-widest text-rose-300/70">CRYPT INTEGRITY</div>
                            <div className="text-3xl text-rose-300">❤ {health}<span className="text-lg opacity-60">/{maxHealth}</span></div>
                        </div>
                    </div>
                </div>
                {/* hanging stone placard */}
                <div className="pointer-events-none absolute left-1/2 top-[calc(100%-30px)] z-40 -translate-x-1/2">
                    <div className="mx-auto flex w-24 justify-between px-3"><span className="block h-4 w-0.5 bg-[#8b8798]" /><span className="block h-4 w-0.5 bg-[#8b8798]" /></div>
                    <div className="stone rounded-md px-4 py-0.5 text-center text-xl tracking-wider text-green-300 drop-shadow-[0_0_6px_#22c55e]">
                        LEVEL {level}/{MAX_LEVEL}
                    </div>
                </div>
                <div className="pointer-events-none relative flex justify-start pl-3">
                    <button
                        type="button"
                        className="pointer-events-auto rounded-b-lg bg-[#0d0a14]/95 px-3 py-0.5 text-[11px] tracking-widest text-[#d8c9a0]"
                        onClick={() => { track('intruders_tab_toggled', { open: !intrOpen }); setIntrOpen(!intrOpen); }}
                    >
                        NEXT WAVE INTRUDERS {intrOpen ? '▴' : '▾'}
                    </button>
                    <button
                        type="button"
                        className="pointer-events-auto absolute right-3 top-0.5 text-xs underline opacity-70"
                        onClick={() => { track('menu_clicked'); store.patch({ phase: 'menu' }); }}
                    >
                        Menu
                    </button>
                </div>
                {intrOpen && (
                    <div className="pointer-events-auto ml-3 w-[42%] rounded-b-xl bg-[#0d0a14]/95 px-2 pb-2 pt-1">
                        <div className="flex items-center justify-center gap-3 text-sm">
                            <span>🧒 {intr.teen}</span><span>🤳 {intr.vlogger}</span><span>🔦 {intr.hunter}</span>
                            {intr.vandal > 0 && <span className="text-purple-300">🦹 {intr.vandal}</span>}
                            {intr.exorcist > 0 && <span className="text-yellow-200">✝️ {intr.exorcist}</span>}
                            {intr.boss > 0 && <span className="text-red-400">👑 {intr.boss}</span>}
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full border border-black bg-[#1b1626]">
                            <div className="h-full bg-gradient-to-r from-emerald-700 to-lime-400 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                    </div>
                )}
            </div>

            {/* ---------- bottom ---------- */}
            <div className="relative z-30 flex flex-col items-stretch gap-1.5 px-3 pb-3">
                {selected && !menuOpen && (
                    <div className="parchment pointer-events-auto mx-auto w-[86%] rounded-lg p-2 text-[#2a1a0a]">
                        <div className="flex items-center justify-between">
                            <span className="stone rounded px-2 text-sm tracking-widest text-[#e8dcc0]">INFO</span>
                            <span className="text-base">{TOWERS[selected.kind].emoji} {TOWERS[selected.kind].name.toUpperCase()}</span>
                            <button type="button" className="px-1 text-lg" onClick={() => store.patch({ selected: null })}>✕</button>
                        </div>
                        <StatLines kind={selected.kind} />
                        <span className="block text-center text-[11px]">Integrity: {selected.integrity} / {selected.max}</span>
                    </div>
                )}
                {notice && <div className="stone mx-auto max-w-[80%] rounded-md px-3 py-1 text-center text-xs text-green-200">{notice}</div>}
                {modeLabel && (
                    <div className="stone pointer-events-auto mx-auto flex items-center gap-2 rounded-full px-3 py-1 text-xs text-sky-100">
                        <span>{modeLabel} · {modeHint}</span>
                        <button type="button" className="rounded-full bg-black/50 px-2" onClick={() => { track('mode_cancelled'); cancelAll(); }}>✕</button>
                    </div>
                )}
                {bt && null}

                <button
                    type="button"
                    disabled={blocked || waveActive}
                    onClick={() => startNextWave()}
                    className={`stone pointer-events-auto relative mx-auto flex w-[74%] items-center justify-between overflow-hidden rounded-xl px-3 py-1.5 active:scale-[.98] ${gameOver || victory ? 'grayscale' : ''}`}
                    style={{ boxShadow: gameOver || victory ? undefined : waveActive ? '0 0 24px #a855f7aa, inset 0 0 0 2px #7b7894, 0 3px 6px #000' : '0 0 18px #22d3ee55, inset 0 0 0 2px #7b7894, 0 3px 6px #000' }}
                >
                    <span className="rune text-xl">ᚠᚱ</span>
                    <span className="flex flex-col items-center rounded-md border-2 border-[#0c0a10] bg-gradient-to-b from-[#6b4a2a] to-[#3d2a17] px-3 py-0.5 leading-tight">
                        <span className="text-[10px] tracking-[.2em] text-[#d8c9a0]">{waveActive ? 'UNLEASH THE NIGHT ON' : 'UNLEASH THE NIGHT'}</span>
                        <span className={`${waveActive ? 'text-lg text-lime-300 drop-shadow-[0_0_6px_#84cc16]' : 'text-xl text-[#f1e6c6]'}`}>{waveActive ? 'PEACEBREAKERS' : `START WAVE ${level}`}</span>
                    </span>
                    <span className="rune text-xl">ᛟᚦ</span>
                    {!(gameOver || victory) && [8, 30, 55, 75].map((l, i) => <span key={i} className="mist-puff" style={{ left: `${l}%`, animationDelay: `${i * 0.9}s` }} />)}
                </button>
            </div>

            {/* ---------- floating build menu button ---------- */}
            {!gameOver && !victory && (
                <button
                    type="button"
                    aria-label="Build Menu"
                    onClick={() => { track('build_menu_button'); setMenuOpen(true); }}
                    className="stone pointer-events-auto absolute bottom-[92px] right-4 z-30 flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-lime-700 text-center leading-none shadow-[0_0_14px_#4ade8066] active:scale-95"
                >
                    <span className="text-2xl">⚒️</span>
                    <span className="text-[9px]">BUILD</span>
                </button>
            )}

            {/* ---------- build menu modal ---------- */}
            {menuOpen && (
                <div className="pointer-events-auto absolute inset-0 z-50 flex flex-col bg-black/80 px-4 pb-4 pt-safe-top">
                    <div className="flex items-center justify-between py-3">
                        <span className="text-2xl tracking-widest text-green-300">BUILD MENU</span>
                        <button type="button" className="stone rounded-full px-3 py-1 text-xl" onClick={() => { track('build_menu_closed'); setMenuOpen(false); }}>✕</button>
                    </div>
                    <div className="flex-1 overflow-y-auto pb-6">
                        <h3 className="stone mb-2 inline-block rounded-md px-4 text-lg tracking-widest">SUMMON</h3>
                        <div className="mb-4 grid grid-cols-2 gap-3">
                            {(Object.keys(TOWERS) as TowerKind[]).map((k) => {
                                const t = TOWERS[k];
                                const can = ecto >= t.cost;
                                return (
                                    <button key={k} type="button" onClick={() => pickTower(k)} className="parchment relative flex flex-col items-center rounded-lg p-2 text-[#2a1a0a] active:scale-95">
                                        <span className="flex h-14 w-full items-center justify-center rounded border border-black text-4xl" style={{ background: TOWER_BG[k] }}>{t.emoji}</span>
                                        <span className="mt-1 text-base leading-none">{t.name.toUpperCase()}</span>
                                        <span className="text-sm leading-none">{t.cost} Ecto</span>
                                        <StatLines kind={k} />
                                        {!can && <span className="absolute inset-0 rounded-lg bg-black/55" />}
                                    </button>
                                );
                            })}
                        </div>
                        <h3 className="stone mb-2 inline-block rounded-md px-4 text-lg tracking-widest">ALCHEMY</h3>
                        <div className="mb-4 grid grid-cols-2 gap-3">
                            {(Object.keys(CASTS) as CastKind[]).map((k) => {
                                const can = ecto >= CASTS[k].cost;
                                return (
                                    <button key={k} type="button" onClick={() => selectCast(k)} className="parchment relative flex flex-col items-center rounded-lg p-2 text-[#2a1a0a] active:scale-95">
                                        <span className="flex h-14 items-center justify-center"><Flask color={POTION_COLOR[k]} kind={k} /></span>
                                        <span className="mt-1 text-base leading-none">{CASTS[k].name.toUpperCase()}</span>
                                        <span className="text-sm leading-none">{CASTS[k].cost} Ecto</span>
                                        <span className="mt-1 text-center text-[11px] leading-tight opacity-80">{INFO[k].split('— ')[1]}</span>
                                        {!can && <span className="absolute inset-0 rounded-lg bg-black/55" />}
                                    </button>
                                );
                            })}
                        </div>
                        <h3 className="stone mb-2 inline-block rounded-md px-4 text-lg tracking-widest">TOOLS</h3>
                        <div className="grid grid-cols-2 gap-3">
                            <button type="button" onClick={pickRepair} className="parchment relative flex flex-col items-center rounded-lg p-2 text-[#2a1a0a] active:scale-95">
                                <span className="flex h-14 items-center justify-center text-4xl">🔨</span>
                                <span className="mt-1 text-base leading-none">REPAIR</span>
                                <span className="text-sm leading-none">{repairCost()} Ecto / tap</span>
                                <span className="mt-1 text-center text-[11px] leading-tight opacity-80">{INFO.repair.split('— ')[1]}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {gameOver && (
                <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(ellipse_at_center,#5a0a10ee,#1a0204f5)] px-6">
                    <p className="text-center text-6xl tracking-widest text-red-500 drop-shadow-[0_0_16px_#ef4444]">CRYPT BREACHED</p>
                    <p className="text-red-200">The Peacebreakers overran level {level}</p>
                    <p className="text-purple-300">💎 Soul Shards earned this run: {runShards}</p>
                    <button type="button" className="bone-btn w-full max-w-xs py-3 text-2xl tracking-widest" onClick={() => { track('defeat_retry_clicked', { level }); retryLevel(); }}>RETRY LEVEL {level}</button>
                    <button type="button" className="bone-btn w-full max-w-xs py-2 text-xl tracking-widest text-purple-200" onClick={() => { track('defeat_main_menu_clicked', { level }); store.patch({ phase: 'menu' }); }}>RETURN TO MAIN MENU</button>
                </div>
            )}
            {victory && (
                <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black/80">
                    <p className="text-5xl text-green-400 drop-shadow-[0_0_12px_#22c55e]">VICTORY 🎃</p>
                    <p className="px-6 text-center text-purple-200">The City Planner is defeated and the Crypt stands, with {health} integrity left.</p>
                    <p className="text-purple-300">💎 Soul Shards earned this run: {runShards}</p>
                    <button type="button" className="stone rounded-xl px-10 py-2 text-2xl" onClick={playAgain}>PLAY AGAIN</button>
                    <button type="button" className="underline opacity-70" onClick={() => store.patch({ phase: 'menu' })}>Main Menu</button>
                </div>
            )}
            {paused && (
                <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60">
                    <p className="text-3xl">Paused</p>
                </div>
            )}
        </div>
    );
}
