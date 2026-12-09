import { addDays, format, startOfMonth } from 'date-fns';
import {
    AuditEntry, BazarItem, BillingMonth, ChatMessage, Conversation,
    MealEntry, Member, MemberSummary, MonthSummary, User, UtilityItem,
} from '@/types';

const now = new Date();
const y = now.getFullYear();
const m = now.getMonth() + 1;

export const mockUser: User = {
    id: 'u1',
    name: 'Karim Ahmed',
    email: 'admin@mess.app',
    role: 'ADMIN',
    accessLevel: 'FULL',
    permissions: [],
    active: true,
    mustChangePassword: false,
};

export const mockMembers: Member[] = [
    { id: 'm1', name: 'Nasim', active: true },
    { id: 'm2', name: 'Karim', active: true, userId: 'u1' },
    { id: 'm3', name: 'Siam', active: true },
    { id: 'm4', name: 'Nahid', active: true },
    { id: 'm5', name: 'Ahnaf', active: true },
    { id: 'm6', name: 'Bua', active: true },
];

export const mockMonth: BillingMonth = {
    id: 'mo1', year: y, month: m, status: 'OPEN',
};

// deterministic pseudo-random
const seed = (n: number) => (Math.sin(n) + 1) / 2;
const daysInMonth = new Date(y, m, 0).getDate();

export const mockMeals: MealEntry[] = [];
let idx = 0;
for (const member of mockMembers) {
    for (let d = 1; d <= daysInMonth; d++) {
        const dt = format(new Date(y, m - 1, d), 'yyyy-MM-dd');
        const lunch = seed(++idx * member.id.length * d) > 0.35 ? 1 : 0;
        const dinner = seed(++idx * member.id.length * d) > 0.35 ? 1 : 0;
        mockMeals.push({
            id: `me-${member.id}-${d}`, monthId: 'mo1', memberId: member.id,
            date: dt, lunch, dinner, version: 0,
        });
    }
}

export const mockBazar: BazarItem[] = [
    { id: 'b1', monthId: 'mo1', memberId: 'm1', date: format(new Date(y, m-1, 3), 'yyyy-MM-dd'), itemName: 'Rice 25kg', price: 1900, version: 0 },
    { id: 'b2', monthId: 'mo1', memberId: 'm2', date: format(new Date(y, m-1, 6), 'yyyy-MM-dd'), itemName: 'Chicken', price: 380, version: 0 },
    { id: 'b3', monthId: 'mo1', memberId: 'm3', date: format(new Date(y, m-1, 9), 'yyyy-MM-dd'), itemName: 'Vegetables', price: 220, version: 0 },
    { id: 'b4', monthId: 'mo1', memberId: 'm4', date: format(new Date(y, m-1, 12), 'yyyy-MM-dd'), itemName: 'Oil + spices', price: 94, version: 0 },
];

export const mockUtilities: UtilityItem[] = [
    { id: 'ut1', monthId: 'mo1', name: 'Gas', amount: 800, splitType: 'EQUAL' },
    { id: 'ut2', monthId: 'mo1', name: 'Waste', amount: 150, splitType: 'EQUAL' },
    { id: 'ut3', monthId: 'mo1', name: 'Net', amount: 700, splitType: 'EQUAL' },
    { id: 'ut4', monthId: 'mo1', name: 'Jharu', amount: 70, splitType: 'EQUAL' },
    { id: 'ut5', monthId: 'mo1', name: 'Sakni', amount: 50, splitType: 'EQUAL' },
    { id: 'ut6', monthId: 'mo1', name: 'Bua', amount: 700, splitType: 'FIXED', fixedPerPerson: 700 },
];

export function mockSummary(): MonthSummary {
    const totalMeals = mockMeals.reduce((a, x) => a + x.lunch + x.dinner, 0);
    const totalBazar = mockBazar.reduce((a, x) => a + x.price, 0);
    const totalUtility = mockUtilities.reduce((a, x) => a + x.amount, 0);
    const perMealRate = totalMeals ? totalBazar / totalMeals : 0;

    const activeMembers = mockMembers.filter((mm) => mm.active);
    const utilityPerHead = totalUtility / activeMembers.length;

    const members: MemberSummary[] = mockMembers.map((mm) => {
        const meals = mockMeals
            .filter((x) => x.memberId === mm.id)
            .reduce((a, x) => a + x.lunch + x.dinner, 0);
        const bazar = mockBazar.filter((x) => x.memberId === mm.id).reduce((a, x) => a + x.price, 0);
        const mealCost = +(meals * perMealRate).toFixed(2);
        const remaining = +(bazar - mealCost).toFixed(2);
        const utilityShare = +utilityPerHead.toFixed(2);
        const payable = +(utilityShare - remaining).toFixed(2);
        return {
            memberId: mm.id, memberName: mm.name, meals, bazar, mealCost,
            remaining, utilityShare, payable,
        };
    });

    return {
        monthId: 'mo1',
        totalMeals, totalBazar, totalUtility,
        perMealRate: +perMealRate.toFixed(2),
        members,
    };
}

export const mockAudit: AuditEntry[] = [
    { id: 'a1', userId: 'u1', userName: 'Karim', action: 'UPDATE', entityType: 'MealEntry', entityId: 'me-m1-3', description: "Nasim's dinner on 3rd changed 0 → 1", createdAt: new Date(Date.now() - 3600_000).toISOString() },
    { id: 'a2', userId: 'u1', userName: 'Nahid', action: 'CREATE', entityType: 'BazarItem', entityId: 'b4', description: 'Nahid added bazar Oil + spices ৳94', createdAt: new Date(Date.now() - 7200_000).toISOString() },
    { id: 'a3', userId: 'u1', userName: 'Karim', action: 'LOGIN', entityType: 'User', entityId: 'u1', description: 'Signed in from iPhone 15 Pro', createdAt: new Date(Date.now() - 12000_000).toISOString() },
];

export const mockConversations: Conversation[] = [
    { id: 'c1', type: 'GROUP', name: 'Green Villa', lastMessage: 'Dinner is ready 🍛', lastMessageAt: new Date().toISOString(), unreadCount: 2 },
    { id: 'c2', type: 'DIRECT', name: 'Nasim', lastMessage: 'I paid the gas bill', lastMessageAt: new Date(Date.now() - 3600_000).toISOString(), unreadCount: 0 },
];

export const mockMessages: ChatMessage[] = [
    { id: 'msg1', conversationId: 'c1', senderId: 'u2', senderName: 'Nasim', body: 'Added rice today', createdAt: new Date(Date.now() - 7200_000).toISOString() },
    { id: 'msg2', conversationId: 'c1', senderId: 'u1', senderName: 'Karim', body: 'Nice, thanks!', createdAt: new Date(Date.now() - 3600_000).toISOString() },
    { id: 'msg3', conversationId: 'c1', senderId: 'u3', senderName: 'Siam', body: 'Dinner is ready 🍛', createdAt: new Date().toISOString() },
];

export const mockUsers: User[] = [
    mockUser,
    { id: 'u2', name: 'Nasim', email: 'nasim@mess.app', role: 'USER', accessLevel: 'FULL', permissions: [], active: true, mustChangePassword: false },
    { id: 'u3', name: 'Siam', email: 'siam@mess.app', role: 'USER', accessLevel: 'CUSTOM', permissions: ['MEAL_EDIT'], active: true, mustChangePassword: false },
    { id: 'u4', name: 'Nahid', email: 'nahid@mess.app', role: 'USER', accessLevel: 'READ_ONLY', permissions: [], active: true, mustChangePassword: false },
];
