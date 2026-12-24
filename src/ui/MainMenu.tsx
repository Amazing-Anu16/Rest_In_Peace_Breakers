/** Title screen for "Rest in PEACEBREAKERS". */
import RundotGameAPI from '@series-inc/rundot-game-sdk/api';
import { store } from '../state/store.ts';
import { useMeta } from '../state/meta.ts';
import { logOut } from '../state/account.ts';
import { Logo, MenuBackdrop } from './Logo.tsx';

function track(name: string) {
    try { void RundotGameAPI.analytics.recordCustomEvent(name); } catch { /* offline */ }
}

/** Glowing purple Soul Shard crystal. */
export function Crystal({ size = 28 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={{ filter: 'drop-shadow(0 0 6px #c084fc)' }} aria-hidden>
            <polygon points="12,1 20,9 12,23 4,9" fill="#a855f7" stroke="#e9d5ff" strokeWidth="1.2" />
            <polygon points="12,1 20,9 12,11 4,9" fill="#d8b4fe" />
            <polygon points="12,11 20,9 12,23" fill="#7e22ce" />
        </svg>
    );
}

export default function MainMenu() {
    const shards = useMeta((s) => s.shards);
    const highest = useMeta((s) => s.highestLevel);
    return (
        <div className="gothic relative flex h-full flex-col items-center justify-center gap-6 px-6">
            <MenuBackdrop />
            <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-1">
                <button type="button" className="rounded-md border-2 border-[#d8cfae]/70 bg-black/60 px-2 py-0.5 text-sm tracking-widest text-[#e8dcc0]" onClick={() => { track('menu_logout'); void logOut().then(() => store.patch({ phase: 'portal' })); }}>LOG OUT</button>
            <div className="flex flex-col items-end rounded-xl bg-black/50 px-3 py-1 leading-tight">
                <span className="flex items-center gap-2 text-2xl text-purple-200"><Crystal /> {shards}</span>
                <span className="text-[11px] tracking-widest text-purple-300/80">SOUL SHARDS</span>
                <span className="text-[11px] text-green-200/80">Deepest level: {highest}/25</span>
            </div>
            </div>
            <Logo className="relative z-10 w-full max-w-[420px]" />
            <div className="relative z-10 flex w-full max-w-xs flex-col gap-4">
                <button type="button" className="bone-btn py-4 text-3xl tracking-widest" onClick={() => { track('menu_tap_to_start'); store.patch({ phase: 'playing' }); }}>
                    <span className="absolute -left-3 -top-3 text-xl">🦴</span><span className="absolute -right-3 -top-3 text-xl">🦴</span>
                    TAP TO START
                    <span className="absolute -bottom-3 -left-3 text-xl">🦴</span><span className="absolute -bottom-3 -right-3 text-xl">🦴</span>
                </button>
                <button type="button" className="bone-btn py-3 text-2xl tracking-widest text-purple-200" onClick={() => { track('menu_upgrades_clicked'); store.patch({ phase: 'upgrades' }); }}>
                    <span className="absolute -left-3 -top-3 text-xl">🦴</span><span className="absolute -right-3 -top-3 text-xl">🦴</span>
                    UPGRADES
                    <span className="absolute -bottom-3 -left-3 text-xl">🦴</span><span className="absolute -bottom-3 -right-3 text-xl">🦴</span>
                </button>
            </div>
        </div>
    );
}
