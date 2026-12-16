import { http } from './client';
import {
    AuditEntry, AuthTokens, BazarItem, BillingMonth, ChatMessage, Conversation,
    MealEntry, MealType, Member, MonthSummary, Permission, User, UtilityItem,
} from '@/types';

export const api = {
    async login(email: string, password: string): Promise<{ tokens: AuthTokens; user: User }> {
        const r = await http.post('/auth/login', { email, password });
        return r.data;
    },

    async me(): Promise<User> {
        return (await http.get('/users/me')).data;
    },

    async logout(): Promise<void> {
        await http.post('/auth/logout');
    },

    async changePassword(currentPassword: string, newPassword: string): Promise<void> {
        await http.post('/auth/change-password', { currentPassword, newPassword });
    },

    async members(): Promise<Member[]> {
        return (await http.get('/members')).data;
    },

    async updateMemberPreference(id: string, preference: string, customCounts: Record<string, number>): Promise<void> {
        await http.patch(`/members/${id}/preference`, {
            mealPreference: preference,
            customMealCounts: customCounts
        });
    },

    async months(): Promise<BillingMonth[]> {
        return (await http.get('/months')).data;
    },

    async createMonth(year: number, month: number): Promise<BillingMonth> {
        const r = await http.post('/months', { year, month });
        return r.data;
    },

    async mealTypes(includeInactive: boolean = false): Promise<MealType[]> {
        return (await http.get(`/meal-types?includeInactive=${includeInactive}`)).data;
    },

    async createMealType(name: string): Promise<MealType> {
        return (await http.post('/meal-types', { name })).data;
    },

    async deleteMealType(id: string): Promise<void> {
        await http.delete(`/meal-types/${id}`);
    },

    async meals(monthId: string): Promise<MealEntry[]> {
        return (await http.get(`/months/${monthId}/meals`)).data;
    },

    async updateMeal(entry: Pick<MealEntry, 'id' | 'monthId' | 'mealCounts' | 'version'>): Promise<MealEntry> {
        const r = await http.put(`/months/${entry.monthId}/meals`, entry);
        return r.data;
    },

    async bazar(monthId: string): Promise<BazarItem[]> {
        return (await http.get(`/months/${monthId}/bazar`)).data;
    },

    async addBazar(payload: Omit<BazarItem, 'id' | 'version'>): Promise<BazarItem> {
        return (await http.post(`/months/${payload.monthId}/bazar`, payload)).data;
    },

    async updateBazar(
        id: string,
        payload: { monthId: string; memberId: string; date: string; itemName: string; price: number }
    ): Promise<BazarItem> {
        return (await http.put(`/bazar/${id}`, payload)).data;
    },

    async deleteBazar(id: string): Promise<void> {
        await http.delete(`/bazar/${id}`);
    },

    async utilities(monthId: string): Promise<UtilityItem[]> {
        return (await http.get(`/months/${monthId}/utilities`)).data;
    },

    async updateHouseRent(monthId: string, houseRent: number): Promise<BillingMonth> {
        return (await http.put(`/months/${monthId}/house-rent`, { houseRent })).data;
    },

    async addUtility(payload: Omit<UtilityItem, 'id'>): Promise<UtilityItem> {
        return (await http.post(`/months/${payload.monthId}/utilities`, payload)).data;
    },

    async deleteUtility(id: string): Promise<void> {
        await http.delete(`/utilities/${id}`);
    },

    async summary(monthId: string): Promise<MonthSummary> {
        return (await http.get(`/months/${monthId}/summary`)).data;
    },

    async audit(): Promise<AuditEntry[]> {
        return (await http.get('/audit')).data;
    },

    async users(): Promise<User[]> {
        return (await http.get('/users')).data;
    },

    async createUser(payload: { name: string; email: string; password: string; accessLevel: string; permissions: Permission[] }): Promise<User> {
        return (await http.post('/users', payload)).data;
    },

    async updateUserAccess(id: string, accessLevel: string, permissions: Permission[]): Promise<void> {
        await http.put(`/users/${id}/access`, { accessLevel, permissions });
    },

    async deleteUser(id: string): Promise<void> {
        await http.delete(`/users/${id}`);
    },

    async conversations(): Promise<Conversation[]> {
        return (await http.get('/chat/conversations')).data;
    },

    async messages(conversationId: string): Promise<ChatMessage[]> {
        return (await http.get(`/chat/conversations/${conversationId}/messages`)).data;
    },

    async registerDeviceToken(token: string, platform: 'ios' | 'android'): Promise<void> {
        await http.post('/devices', { fcmToken: token, platform });
    },
};
