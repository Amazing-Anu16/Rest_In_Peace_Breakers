/**
 * Loading screen shown while warmAssets() runs. Driven by store.loadProgress.
 */
import { useStore } from '../state/store.ts';
import { Logo, MenuBackdrop } from './Logo.tsx';

export default function LoadingScreen() {
    const progress = useStore((s) => s.loadProgress);
    const pct = Math.round(progress * 100);
    return (
        <div className="gothic relative flex h-full flex-col items-center justify-center gap-6 px-8">
            <MenuBackdrop />
            <Logo className="relative z-10 w-full max-w-[420px]" />
            <div
                className="relative z-10 h-4 w-full max-w-xs overflow-hidden rounded-full border-4 border-[#d8cfae] bg-[#130c1b]"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                <div className="h-full bg-gradient-to-r from-lime-400 via-teal-300 to-purple-700 transition-[width] duration-200 ease-out" style={{ width: `${pct}%` }} />
            </div>
            <p className="relative z-10 text-lg tracking-widest text-green-200/80">RAISING THE DEAD… {pct}%</p>
        </div>
    );
}
