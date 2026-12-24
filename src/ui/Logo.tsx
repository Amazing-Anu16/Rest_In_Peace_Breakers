/** Title art for "Rest in PEACEBREAKERS": full logo, mini header logo and the haunted menu backdrop. */

const FONT = "'Pirata One', 'Cinzel', Georgia, serif";

function Wing() {
    return (
        <g>
            <path d="M0 18 C14 -4 40 0 62 14 C54 12 48 18 47 25 C41 17 33 17 27 25 C24 17 14 15 0 18Z" fill="url(#silverWing)" stroke="#2b2b33" strokeWidth="1.5" />
            <path d="M12 16 L26 24 M30 11 L40 22 M46 12 L48 24" stroke="#4a4a55" strokeWidth="1" />
        </g>
    );
}

export function Logo({ className = '' }: { className?: string }) {
    const spikes = Array.from({ length: 15 }, (_, i) => 22 + i * 22.5);
    return (
        <svg viewBox="0 0 360 262" className={`logo-glow ${className}`} role="img" aria-label="Rest in PEACEBREAKERS">
            <defs>
                <linearGradient id="ectoGrad" x1="0" y1="52" x2="0" y2="205" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#8dff3c" />
                    <stop offset="0.5" stopColor="#4fe6c8" />
                    <stop offset="1" stopColor="#4a1a8a" />
                </linearGradient>
                <linearGradient id="silverWing" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#f1f5f9" /><stop offset="1" stopColor="#6b7280" />
                </linearGradient>
            </defs>

            {/* REST IN with bat wings */}
            <g transform="translate(18,10)"><Wing /></g>
            <g transform="translate(342,10) scale(-1,1)"><Wing /></g>
            <text x="180" y="36" textAnchor="middle" fontFamily={FONT} fontSize="24" letterSpacing="7" fill="#e2e8f0" stroke="#1a1a22" strokeWidth="3" paintOrder="stroke">REST IN</text>

            {/* iron spikes behind the title */}
            {spikes.map((x, i) => (
                <polygon key={i} points={`${x - 5},64 ${x},${50 - (i % 3) * 4} ${x + 5},64`} fill="#6b3a1f" stroke="#1a0d05" strokeWidth="1.5" />
            ))}

            {/* PEACE / BREAKERS: dark outline, rusted iron outline, gradient fill */}
            {[
                { y: 122, size: 84, len: 326, text: 'PEACE' },
                { y: 192, size: 66, len: 340, text: 'BREAKERS' },
            ].map((l) => (
                <g key={l.text} fontFamily={FONT} fontSize={l.size} textAnchor="middle">
                    <text x="180" y={l.y} textLength={l.len} lengthAdjust="spacingAndGlyphs" fill="none" stroke="#120a05" strokeWidth="13" strokeLinejoin="round">{l.text}</text>
                    <text x="180" y={l.y} textLength={l.len} lengthAdjust="spacingAndGlyphs" fill="none" stroke="#8a4b22" strokeWidth="8" strokeLinejoin="round">{l.text}</text>
                    <text x="180" y={l.y} textLength={l.len} lengthAdjust="spacingAndGlyphs" fill="url(#ectoGrad)" stroke="#2a1608" strokeWidth="1.2">{l.text}</text>
                </g>
            ))}

            {/* tangled thorny vines */}
            <path d="M6 132 C40 108 60 150 96 128 S150 110 180 132 S250 150 282 126 S330 112 354 134" fill="none" stroke="#2f6b2a" strokeWidth="3.5" />
            <path d="M4 200 C50 214 70 184 110 202 S190 218 230 198 S320 186 356 204" fill="none" stroke="#2f6b2a" strokeWidth="3.5" />
            {[26, 62, 100, 140, 176, 214, 252, 290, 330].map((x, i) => (
                <g key={x}>
                    <polygon points={`${x},${i % 2 ? 140 : 122} ${x + 5},${i % 2 ? 150 : 112} ${x + 8},${i % 2 ? 140 : 122}`} fill="#1d4a1a" stroke="#0d2a0c" strokeWidth="1" />
                    <polygon points={`${x + 6},${i % 2 ? 210 : 196} ${x + 10},${i % 2 ? 220 : 186} ${x + 14},${i % 2 ? 210 : 196}`} fill="#1d4a1a" stroke="#0d2a0c" strokeWidth="1" />
                </g>
            ))}

            {/* shattered peace sign wrapped in chains */}
            <g transform="translate(180,232)">
                {/* chains */}
                {Array.from({ length: 9 }, (_, i) => (
                    <g key={i}>
                        <ellipse cx={-34 - i * 12} cy={i % 2 ? 2 : -2} rx="7" ry="3.6" fill="none" stroke="#9ca3af" strokeWidth="2" />
                        <ellipse cx={34 + i * 12} cy={i % 2 ? 2 : -2} rx="7" ry="3.6" fill="none" stroke="#9ca3af" strokeWidth="2" />
                    </g>
                ))}
                <circle r="25" fill="#0d0a14" stroke="#cbd5e1" strokeWidth="4" strokeDasharray="38 7 22 9 40 6" />
                <path d="M0 -25 L0 25 M0 0 L-18 18 M0 0 L18 18" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" strokeDasharray="14 5 20 6" />
                <path d="M-6 -22 L2 -10 L-5 -2 L4 10 L-2 24" fill="none" stroke="#4ade80" strokeWidth="2" />
                <path d="M-26 -6 L26 8" stroke="#6b7280" strokeWidth="3" />
                <path d="M-24 8 L26 -8" stroke="#6b7280" strokeWidth="3" />
                <polygon points="14,-18 22,-8 12,-10" fill="#cbd5e1" />
            </g>
        </svg>
    );
}

/** Small header version: the same gradient, framed by gothic thorns. */
export function MiniLogo({ className = '' }: { className?: string }) {
    return (
        <svg viewBox="0 0 300 46" className={className} role="img" aria-label="Rest in PEACEBREAKERS">
            <defs>
                <linearGradient id="miniGrad" x1="0" y1="10" x2="0" y2="40" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#8dff3c" /><stop offset="0.5" stopColor="#4fe6c8" /><stop offset="1" stopColor="#5b21b6" />
                </linearGradient>
            </defs>
            {[0, 1].map((side) => (
                <g key={side} transform={side ? 'translate(300,0) scale(-1,1)' : undefined}>
                    <path d="M3 23 C14 6 22 40 34 23 S46 8 52 22" fill="none" stroke="#2f6b2a" strokeWidth="2.5" />
                    <polygon points="12,17 16,6 19,17" fill="#6b3a1f" stroke="#1a0d05" />
                    <polygon points="24,30 28,41 31,30" fill="#6b3a1f" stroke="#1a0d05" />
                    <polygon points="38,15 41,5 45,15" fill="#6b3a1f" stroke="#1a0d05" />
                </g>
            ))}
            <text x="150" y="31" textAnchor="middle" fontFamily={FONT} fontSize="23" textLength="226" lengthAdjust="spacingAndGlyphs" fill="none" stroke="#120a05" strokeWidth="5" strokeLinejoin="round">REST IN PEACEBREAKERS</text>
            <text x="150" y="31" textAnchor="middle" fontFamily={FONT} fontSize="23" textLength="226" lengthAdjust="spacingAndGlyphs" fill="url(#miniGrad)" stroke="#6b3a1f" strokeWidth="0.8">REST IN PEACEBREAKERS</text>
        </svg>
    );
}

const TOMBS: [number, number, number, number][] = [[20, 690, 46, 70], [86, 720, 38, 58], [300, 700, 50, 76], [356, 726, 36, 56], [190, 740, 40, 52]];
const LANTERNS: [number, number][] = [[70, 770], [250, 780], [332, 760], [150, 790]];

/** Haunted midnight backdrop: moon, dead trees, crooked tombstones, jack-o'-lanterns and drifting mist. */
export function MenuBackdrop() {
    return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-b from-[#07040f] via-[#150a28] to-[#0d1a14]">
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice">
                <circle cx="300" cy="120" r="70" fill="#c7f9cc" opacity="0.07" />
                <circle cx="300" cy="120" r="38" fill="#e6f7d9" opacity="0.85" />
                <circle cx="288" cy="112" r="8" fill="#b9d8a8" opacity="0.6" />
                {/* dead trees */}
                {[0, 1].map((side) => (
                    <g key={side} transform={side ? 'translate(400,0) scale(-1,1)' : undefined} fill="none" stroke="#05030a" strokeLinecap="round">
                        <path d="M30 800 C34 720 20 680 38 620 C46 580 30 540 44 500" strokeWidth="14" />
                        <path d="M38 620 C70 600 90 580 110 540 M40 560 C10 540 -6 520 -10 490 M44 500 C70 480 80 450 76 420 M60 590 C90 590 110 600 130 590" strokeWidth="6" />
                        <path d="M110 540 C120 520 130 515 140 500 M76 420 C90 405 92 390 100 380" strokeWidth="3" />
                    </g>
                ))}
                {/* tombstones */}
                {TOMBS.map(([x, y, w, h], i) => (
                    <g key={i} transform={`rotate(${(i % 2 ? 6 : -7)} ${x + w / 2} ${y + h})`}>
                        <path d={`M${x} ${y + h} V${y + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2} V${y + h}Z`} fill="#2b2a38" stroke="#0a0810" strokeWidth="3" />
                        <path d={`M${x + w / 2} ${y + 10} v18 M${x + w / 2 - 7} ${y + 17} h14`} stroke="#12101a" strokeWidth="3" />
                    </g>
                ))}
                {/* jack-o'-lanterns */}
                {LANTERNS.map(([x, y], i) => (
                    <g key={i} className="candle" style={{ animationDelay: `${i * 0.35}s` }}>
                        <circle cx={x} cy={y} r="30" fill="#ff8a1f" opacity="0.18" />
                        <ellipse cx={x} cy={y} rx="16" ry="13" fill="#e8691a" stroke="#4a1c05" strokeWidth="2" />
                        <polygon points={`${x - 8},${y - 3} ${x - 3},${y - 7} ${x - 2},${y}`} fill="#ffe066" />
                        <polygon points={`${x + 8},${y - 3} ${x + 3},${y - 7} ${x + 2},${y}`} fill="#ffe066" />
                        <path d={`M${x - 8} ${y + 5} l4 -3 l3 4 l3 -4 l4 3 l3 -3`} fill="none" stroke="#ffe066" strokeWidth="2" />
                    </g>
                ))}
            </svg>
            {[58, 72, 84].map((b, i) => <div key={i} className="mist-band" style={{ bottom: `${b - 52}%`, animationDelay: `-${i * 4}s` }} />)}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,.65))]" />
        </div>
    );
}
