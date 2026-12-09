import axios, { AxiosInstance } from 'axios';
import { API_BASE_URL } from '@/config';
import * as SecureStore from 'expo-secure-store';
import { AuthTokens } from '@/types';

export const ACCESS_KEY = 'mm.access';
export const REFRESH_KEY = 'mm.refresh';

export const http: AxiosInstance = axios.create({
    baseURL: API_BASE_URL,
    timeout: 15000,
});

let onUnauthorized: (() => void) | null = null;
export function registerUnauthorizedHandler(fn: () => void) {
    onUnauthorized = fn;
}

http.interceptors.request.use(async (config) => {
    const token = await SecureStore.getItemAsync(ACCESS_KEY);
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

let refreshing: Promise<string | null> | null = null;

http.interceptors.response.use(
    (r) => r,
    async (err) => {
        const original = err.config;
        if (err.response?.status === 401 && !original._retry) {
            original._retry = true;
            try {
                if (!refreshing) refreshing = refreshToken();
                const newToken = await refreshing;
                refreshing = null;
                if (newToken) {
                    original.headers.Authorization = `Bearer ${newToken}`;
                    return http(original);
                }
            } catch {}
            await clearTokens();
            onUnauthorized?.();
        }
        return Promise.reject(err);
    }
);

async function refreshToken(): Promise<string | null> {
    const rt = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!rt) return null;
    try {
        const res = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken: rt });
        const tokens = res.data as AuthTokens;
        await SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken);
        await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken);
        return tokens.accessToken;
    } catch {
        return null;
    }
}

export async function saveTokens(tokens: AuthTokens) {
    await SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken);
    await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken);
}
export async function clearTokens() {
    await SecureStore.deleteItemAsync(ACCESS_KEY);
    await SecureStore.deleteItemAsync(REFRESH_KEY);
}
export async function hasTokens() {
    return !!(await SecureStore.getItemAsync(REFRESH_KEY));
}
