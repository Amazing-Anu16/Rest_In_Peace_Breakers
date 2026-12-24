/** Account Portal: log in or create an account before reaching the Main Menu. */
import { useState } from 'react';
import RundotGameAPI from '@series-inc/rundot-game-sdk/api';
import { store } from '../state/store.ts';
import { logIn, createAccount } from '../state/account.ts';
import { Logo, MenuBackdrop } from './Logo.tsx';

function track(name: string, props?: Record<string, unknown>) {
    try { void RundotGameAPI.analytics.recordCustomEvent(name, props); } catch { /* offline */ }
}

const inputCls = 'w-full rounded-lg border-4 border-[#d8cfae] bg-[#130c1b] px-3 py-2 text-xl text-[#e9f7d6] placeholder-[#7a6d8f] outline-none focus:shadow-[0_0_12px_#4ade80]';

export default function AccountPortal() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const run = async (kind: 'login' | 'create') => {
        if (busy) return;
        setBusy(true); setError('');
        const res = kind === 'login' ? await logIn(username, password) : await createAccount(username, password);
        setBusy(false);
        track(kind === 'login' ? 'account_login' : 'account_create', { ok: res.ok });
        if (res.ok) { setPassword(''); store.patch({ phase: 'menu' }); }
        else setError(res.error);
    };

    return (
        <div className="gothic relative flex h-full flex-col items-center justify-center gap-4 px-6">
            <MenuBackdrop />
            <Logo className="relative z-10 w-full max-w-[300px]" />
            <form className="relative z-10 flex w-full max-w-xs flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run('login'); }}>
                <input className={inputCls} placeholder="Username" autoComplete="username" value={username} maxLength={16} onChange={(e) => setUsername(e.target.value)} />
                <input className={inputCls} placeholder="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                {error && <p className="rounded-md bg-red-950/80 px-3 py-1 text-center text-base text-red-400">{error}</p>}
                <button type="submit" disabled={busy} className="bone-btn py-3 text-2xl tracking-widest disabled:opacity-60">{busy ? '…' : 'LOG IN'}</button>
                <button type="button" disabled={busy} onClick={() => void run('create')} className="bone-btn py-2 text-xl tracking-widest text-purple-200 disabled:opacity-60">CREATE ACCOUNT</button>
            </form>
        </div>
    );
}
