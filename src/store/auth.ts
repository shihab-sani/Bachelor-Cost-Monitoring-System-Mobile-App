import { create } from 'zustand';
import { api } from '@/api/endpoints';
import { clearTokens, hasTokens, saveTokens } from '@/api/client';
import { User } from '@/types';

interface AuthState {
    user: User | null;
    booting: boolean;
    boot: () => Promise<void>;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    setUser: (u: User | null) => void;
}

export const useAuth = create<AuthState>((set) => ({
    user: null,
    booting: true,
    async boot() {
        try {
            const has = await hasTokens();
            if (has) {
                const me = await api.me();
                set({ user: me });
            }
        } catch {}
        set({ booting: false });
    },
    async login(email, password) {
        const { tokens, user } = await api.login(email, password);
        await saveTokens(tokens);
        set({ user });
    },
    async logout() {
        try { await api.logout(); } catch {}
        await clearTokens();
        set({ user: null });
    },
    setUser: (u) => set({ user: u }),
}));
