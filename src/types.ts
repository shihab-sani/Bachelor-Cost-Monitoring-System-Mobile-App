export type AccessLevel = 'FULL' | 'CUSTOM' | 'READ_ONLY';
export type Role = 'ADMIN' | 'USER';

export type Permission =
    | 'MEAL_EDIT'
    | 'BAZAR_EDIT'
    | 'UTILITY_EDIT'
    | 'MONTH_CLOSE'
    | 'EXPORT'
    | 'VIEW_USER_ACTIVITY';

export interface User {
    id: string;
    name: string;
    email: string;
    role: Role;
    accessLevel: AccessLevel;
    permissions: Permission[];
    active: boolean;
    mustChangePassword: boolean;
}

export interface Member {
    id: string;
    name: string;
    userId?: string;
    active: boolean;
    mealPreference: 'DEFAULT' | 'CUSTOM' | 'NONE';
    customMealCounts: Record<string, number>;
}

export interface BillingMonth {
    id: string;
    year: number;
    month: number;
    status: 'ACTIVE' | 'INACTIVE';
    closedAt?: string;
    houseRent?: number;
}

export interface MealType {
    id: string;
    name: string;
    active: boolean;
    sortOrder?: number;
    createdAt: string;
    createdDate?: string;
    deletedAt?: string | null;
}
export interface MealEntry {
    id: string;
    monthId: string;
    memberId: string;
    date: string;
    mealCounts: Record<string, number>; // e.g., { "type-1-uuid": 1, "type-2-uuid": 0 }
    version: number;
}

export interface BazarItem {
    id: string;
    monthId: string;
    memberId: string;
    date: string;
    itemName: string;
    price: number;
    version: number;
}

export type SplitType = 'EQUAL' | 'FIXED' | 'CUSTOM';

export interface UtilityItem {
    id: string;
    monthId: string;
    name: string;
    amount: number;
    splitType: SplitType;
    fixedPerPerson?: number;
}

export interface MemberSummary {
    memberId: string;
    memberName: string;
    meals: number;
    bazar: number;
    mealCost: number;
    remaining: number;
    utilityShare: number;
    houseRentShare?: number;
    payable: number;
}

export interface MonthSummary {
    monthId: string;
    totalMeals: number;
    totalBazar: number;
    totalUtility: number;
    perMealRate: number;
    totalHouseRent?: number;
    houseRentPerPerson?: number;
    utilityPerPerson?: number;
    members: MemberSummary[];
}

export interface AuditEntry {
    id: string;
    userId: string;
    userName: string;
    action: string;
    entityType: string;
    entityId: string;
    description: string;
    createdAt: string;
}

export interface Conversation {
    id: string;
    type: 'GROUP' | 'DIRECT';
    name: string;
    lastMessage?: string;
    lastMessageAt?: string;
    unreadCount: number;
}

export interface ChatMessage {
    id: string;
    conversationId: string;
    senderId: string;
    senderName: string;
    body: string;
    createdAt: string;
    system?: boolean;
}

export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}
