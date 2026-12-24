/** Full-screen Soul Shard upgrade menu: three vertical skill trees joined by glowing vines. */
import RundotGameAPI from '@series-inc/rundot-game-sdk/api';
import { store } from '../state/store.ts';
import { meta, useMeta, UPGRADES, MAX_TIER, upgradeCost, type TreeId, type UpgradeDef } from '../state/meta.ts';
import { MenuBackdrop } from './Logo.tsx';
import { Crystal } from './MainMenu.tsx';
import { logOut } from '../state/account.ts';

function track(name: string, props?: Record<string, unknown>) {
    try { void RundotGameAPI.analytics.recordCustomEvent(name, props); } catch { /* offline */ }
}

const TREES: TreeId[] = ['Infrastructure', 'Summons', 'Alchemy'];

function Vine() {
    return (
        <div className="relative mx-auto h-9 w-3">
            <div className="absolute left-1/2 top-0 h-full w-1 -translate-x-1/2 rounded bg-gradient-to-b from-lime-400 to-emerald-700 shadow-[0_0_10px_#4ade80]" />
            <span className="absolute -left-2 top-1 text-sm">🍃</span>
            <span className="absolute -right-2 top-4 -scale-x-100 text-sm">🍃</span>
        </div>
    );
}

function Node({ def }: { def: UpgradeDef }) {
    const shards = useMeta((s) => s.shards);
    const tier = useMeta((s) => s.tiers[def.id] ?? 0);
    const maxed = tier >= MAX_TIER;
    const cost = maxed ? 0 : upgradeCost(tier);
    const can = !maxed && shards >= cost;
    return (
        <div className="parchment mx-auto w-full max-w-sm rounded-xl p-3 text-[#2a1a0a]">
            <div className="flex items-center gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-[#1d1429] text-3xl shadow-[0_0_10px_#4ade8088]">{def.icon}</span>
                <div className="min-w-0 flex-1 leading-tight">
                    <div className="text-xl">{def.title.toUpperCase()}</div>
                    <div className="text-sm">Tier {tier}/{MAX_TIER}</div>
                    <div className="text-[12px] opacity-80">Now: {def.now(tier)}</div>
                    {!maxed && <div className="text-[12px] text-emerald-900">Next: {def.now(tier + 1)}</div>}
                </div>
            </div>
            <div className="mt-2 flex items-center justify-between">
                <span className="flex items-center gap-1 text-base"><Crystal size={18} /> {maxed ? 'MAX' : cost}</span>
                <button
                    type="button"
                    disabled={!can}
                    onClick={() => {
                        if (meta.buy(def.id)) track('upgrade_purchased', { id: def.id, tier: tier + 1, cost });
                    }}
                    className={`rounded-lg border-2 border-black px-5 py-1 text-lg tracking-widest ${can ? 'bg-emerald-500 text-black active:scale-95' : 'bg-gray-500/60 text-gray-300'}`}
                >
                    {maxed ? 'MAXED' : 'UPGRADE'}
                </button>
            </div>
        </div>
    );
}

export default function UpgradesMenu() {
    const shards = useMeta((s) => s.shards);
    return (
        <div className="gothic absolute inset-0 z-10 overflow-y-auto">
            <MenuBackdrop />
            <div className="relative z-10 px-4 pb-10 pt-safe-top">
                <div className="sticky top-0 z-20 -mx-4 mb-3 flex items-center justify-between bg-[#0d0a14]/95 px-4 py-3 shadow-[0_2px_8px_#000]">
                    <button type="button" className="bone-btn px-4 py-1 text-xl" onClick={() => { track('upgrades_back'); store.patch({ phase: 'menu' }); }}>◀ BACK</button>
                    <span className="flex items-center gap-2 text-2xl text-purple-200"><Crystal size={26} /> {shards}
                        <button type="button" className="ml-1 rounded-md border-2 border-[#d8cfae]/70 bg-black/60 px-2 py-0.5 text-sm tracking-widest text-[#e8dcc0]" onClick={() => { track('upgrades_logout'); void logOut().then(() => store.patch({ phase: 'portal' })); }}>LOG OUT</button>
                    </span>
                </div>
                <h2 className="mb-4 text-center text-3xl tracking-widest text-green-300 drop-shadow-[0_0_8px_#22c55e]">UPGRADES</h2>
                {TREES.map((tree) => (
                    <section key={tree} className="mb-8">
                        <h3 className="stone mx-auto mb-2 w-fit rounded-md px-6 text-2xl tracking-widest text-[#e8dcc0]">{tree.toUpperCase()}</h3>
                        {UPGRADES.filter((u) => u.tree === tree).map((u, i) => (
                            <div key={u.id}>
                                {i > 0 && <Vine />}
                                <Node def={u} />
                            </div>
                        ))}
                    </section>
                ))}
            </div>
        </div>
    );
}
