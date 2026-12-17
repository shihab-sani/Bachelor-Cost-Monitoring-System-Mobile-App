import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View, LayoutChangeEvent } from 'react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { api } from '@/api/endpoints';
import { colors, font, radius, space } from '@/theme';
import { Button, Card, Empty } from '@/components/ui';
import { useAuth } from '@/store/auth';
import { MealType } from '@/types';
import { taka } from '@/utils/format';

const EMPTY_TYPES: MealType[] = [];

// TOP-LEVEL HELPER — prevents "undefined is not a function"
const getTypesForDate = (allTypes: MealType[] | undefined, dateStr: string): MealType[] => {
    if (!allTypes) return EMPTY_TYPES;
    const seen = new Set<string>();

    const sorted = [...allTypes].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        const da = a.createdDate || a.createdAt?.substring(0, 10) || '';
        const db = b.createdDate || b.createdAt?.substring(0, 10) || '';
        return db.localeCompare(da);
    });

    return sorted.filter((t) => {
        const created = t.createdDate || (t.createdAt ? t.createdAt.substring(0, 10) : '');
        const deleted = t.deletedAt ? t.deletedAt.substring(0, 10) : null;

        if (created && created > dateStr) return false;
        if (deleted && dateStr >= deleted) return false;

        const key = t.name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);

        return true;
    });
};

const MealDayRow = React.memo(({
                                   item,
                                   typesForThisDay,
                                   locked,
                                   onBump,
                                   onLayoutY,
                               }: {
    item: any;
    typesForThisDay: MealType[];
    locked: boolean;
    onBump: (id: string, dateStr: string, typeId: string, amount: number) => void;
    onLayoutY: (dateStr: string, y: number) => void;
}) => {
    const d = new Date(item.date);

    const handleLayout = (e: LayoutChangeEvent) => {
        onLayoutY(item.date, e.nativeEvent.layout.y);
    };

    return (
        <View onLayout={handleLayout}>
            <Card style={styles.dayCard}>
                <View style={styles.dateColumn}>
                    <Text style={[styles.dateNumber, locked && { color: colors.textMuted }]}>
                        {format(d, 'dd')}
                    </Text>
                    <Text style={styles.dateDay}>{format(d, 'EEE')}</Text>
                </View>

                <View style={styles.mealsGrid}>
                    {typesForThisDay.map((type: MealType) => {
                        const count = item.mealCounts?.[type.id] || 0;
                        const isActive = count > 0;
                        return (
                            <View key={type.id} style={[styles.mealBlock, isActive && !locked && styles.mealBlockActive]}>
                                <Text style={[styles.mealLabel, isActive && !locked && { color: 'rgba(255,255,255,0.8)' }]}>
                                    {type.name}
                                </Text>
                                <View style={styles.counterRow}>
                                    <Pressable
                                        onPress={() => onBump(item.id, item.date, type.id, -1)}
                                        disabled={locked}
                                        style={[styles.counterBtn, locked && { opacity: 0.3 }]}
                                    >
                                        <Ionicons name="remove" size={16} color={isActive && !locked ? '#fff' : colors.textMuted} />
                                    </Pressable>
                                    <Text style={[styles.countText, isActive && !locked && { color: '#fff' }]}>
                                        {count}
                                    </Text>
                                    <Pressable
                                        onPress={() => onBump(item.id, item.date, type.id, 1)}
                                        disabled={locked}
                                        style={[styles.counterBtn, locked && { opacity: 0.3 }]}
                                    >
                                        <Ionicons name="add" size={16} color={isActive && !locked ? '#fff' : colors.textMuted} />
                                    </Pressable>
                                </View>
                            </View>
                        );
                    })}
                </View>
            </Card>
        </View>
    );
});

const MealsScreen: React.FC = () => {
    const qc = useQueryClient();
    const navigation = useNavigation<any>();
    const { user } = useAuth();
    const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

    const isAdmin = user?.role === 'ADMIN';
    const isFull = user?.accessLevel === 'FULL';
    const canEditMeals = isAdmin || isFull || user?.permissions?.includes('MEAL_EDIT');

    const months = useQuery({ queryKey: ['months'], queryFn: api.months });

    // --- MONTH FILTER STATE ---
    const [selectedMonthId, setSelectedMonthId] = useState<string | null>(null);
    const [monthPickerOpen, setMonthPickerOpen] = useState(false);

    useEffect(() => {
        if (months.data && months.data.length > 0 && !selectedMonthId) {
            setSelectedMonthId(months.data[0].id);
        }
    }, [months.data, selectedMonthId]);

    const current = months.data?.find(m => m.id === selectedMonthId) || months.data?.[0];
    const isInactive = current?.status === 'INACTIVE';

    const members = useQuery({ queryKey: ['members'], queryFn: api.members });
    const mealTypes = useQuery({
        queryKey: ['mealTypes', true],
        queryFn: () => api.mealTypes(true),
    });

    const meals = useQuery({
        queryKey: ['meals', current?.id],
        queryFn: () => api.meals(current!.id),
        enabled: !!current,
    });

    const summary = useQuery({
        queryKey: ['summary', current?.id],
        queryFn: () => api.summary(current!.id),
        enabled: !!current,
    });

    const myMember = members.data?.find(m => m.userId === user?.id) || members.data?.[0];
    const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

    const activeMemberId = isAdmin
        ? (selectedMemberId ?? members.data?.[0]?.id)
        : myMember?.id;

    const memberMeals = useMemo(() => {
        const filtered = meals.data?.filter((m) => m.memberId === activeMemberId) ?? [];
        return [...filtered].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [meals.data, activeMemberId]);

    const todayStr = format(new Date(), 'yyyy-MM-dd');

    // Types by date map
    const typesByDate = useMemo(() => {
        const map = new Map<string, MealType[]>();
        if (!mealTypes.data || !current) return map;
        const daysInMonth = new Date(current.year, current.month, 0).getDate();
        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = format(new Date(current.year, current.month - 1, d), 'yyyy-MM-dd');
            map.set(dateStr, getTypesForDate(mealTypes.data, dateStr));
        }
        return map;
    }, [mealTypes.data, current?.year, current?.month]);

    const totalForMember = useMemo(() => {
        return memberMeals
            .filter(m => m.date <= todayStr)
            .reduce((acc, m) => {
                const dayTypes = typesByDate.get(m.date) || EMPTY_TYPES;
                return acc + dayTypes.reduce((s, t) => s + (m.mealCounts?.[t.id] || 0), 0);
            }, 0);
    }, [memberMeals, typesByDate, todayStr]);

    const now = new Date();
    const isCurrentCalendarMonth = current
        ? current.year === now.getFullYear() && current.month === now.getMonth() + 1
        : false;

    const perMealRate = summary.data?.perMealRate ?? 0;
    const activeMemberSummary = summary.data?.members.find((m: any) => m.memberId === activeMemberId);
    const personalMealCost = activeMemberSummary?.mealCost ?? (totalForMember * perMealRate);

    // --- SMOOTH SCROLL LOGIC ---
    const rowOffsetsRef = useRef<Record<string, number>>({});
    const pendingScrollRef = useRef(true);
    const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const scrollToTargetDate = useCallback((animated = false) => {
        if (memberMeals.length === 0) return;

        if (!isCurrentCalendarMonth) {
            scrollRef.current?.scrollTo({ y: 0, animated });
            pendingScrollRef.current = false;
            return;
        }

        const y = rowOffsetsRef.current[todayStr];
        if (y === undefined) return; // wait for layout

        scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated });
        pendingScrollRef.current = false;
    }, [memberMeals.length, isCurrentCalendarMonth, todayStr]);

    const handleRowLayout = useCallback((dateStr: string, y: number) => {
        rowOffsetsRef.current[dateStr] = y;

        if (pendingScrollRef.current && dateStr === todayStr && isCurrentCalendarMonth) {
            if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
            scrollTimerRef.current = setTimeout(() => {
                scrollToTargetDate(false);
            }, 50);
        }
    }, [todayStr, isCurrentCalendarMonth, scrollToTargetDate]);

    // Reset offsets & request scroll when month or member changes
    useEffect(() => {
        rowOffsetsRef.current = {};
        pendingScrollRef.current = true;
    }, [selectedMonthId, activeMemberId]);

    // Scroll smoothly on entering the tab
    useFocusEffect(
        useCallback(() => {
            pendingScrollRef.current = true;
            if (rowOffsetsRef.current[todayStr] !== undefined || !isCurrentCalendarMonth) {
                const t = setTimeout(() => scrollToTargetDate(false), 60);
                return () => clearTimeout(t);
            }
            return () => {};
        }, [scrollToTargetDate, todayStr, isCurrentCalendarMonth])
    );

    // Smooth scroll when tapping Meals tab again
    useEffect(() => {
        return navigation.addListener('tabPress', () => {
            scrollToTargetDate(true);
        });
    }, [navigation, scrollToTargetDate]);

    useEffect(() => {
        return () => {
            if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
        };
    }, []);

    // Stable bump
    const bump = useCallback(async (id: string, dateStr: string, typeId: string, amount: number) => {
        const isFuture = dateStr > todayStr;
        const lockedForUser = isInactive && !isAdmin;

        if (isFuture || lockedForUser || !canEditMeals) {
            return Alert.alert('Locked', 'You cannot edit this meal entry.');
        }

        const monthId = current?.id;
        if (!monthId) return;

        const allMeals = qc.getQueryData<any[]>(['meals', monthId]);
        const row = allMeals?.find(r => r.id === id);
        if (!row) return;

        await Haptics.selectionAsync();

        const nextCounts = { ...row.mealCounts };
        nextCounts[typeId] = Math.max(0, (nextCounts[typeId] || 0) + amount);

        qc.setQueryData(['meals', monthId], (old: any[] | undefined) =>
            old ? old.map(r => (r.id === id ? { ...row, mealCounts: nextCounts } : r)) : old
        );

        try {
            const saved = await api.updateMeal({ id, monthId, mealCounts: nextCounts, version: row.version });
            qc.setQueryData(['meals', monthId], (old: any[] | undefined) =>
                old ? old.map(r => (r.id === id ? saved : r)) : old
            );
            await qc.invalidateQueries({ queryKey: ['summary', monthId] });
        } catch {
            await qc.invalidateQueries({ queryKey: ['meals', monthId] });
            Alert.alert('Update failed', 'Try again');
        }
    }, [todayStr, isInactive, isAdmin, canEditMeals, current?.id, qc]);

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={styles.header}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.md }}>
                    <Text style={styles.title}>Meals</Text>

                    <Pressable onPress={() => setMonthPickerOpen(true)} style={styles.monthPill}>
                        <Ionicons name="calendar-outline" size={15} color={colors.primary} />
                        <Text style={styles.monthPillText}>
                            {current ? `${format(new Date(current.year, current.month - 1, 1), 'MMM yyyy')}` : 'Month'}
                        </Text>
                        <Ionicons name="chevron-down" size={15} color={colors.primary} />
                    </Pressable>
                </View>

                {isAdmin && members.data && (
                    <View style={styles.chipRow}>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                            {members.data.map((m) => {
                                const active = m.id === activeMemberId;
                                return (
                                    <Pressable
                                        key={m.id}
                                        onPress={() => setSelectedMemberId(m.id)}
                                        style={[styles.memberChip, active && styles.memberChipActive]}
                                    >
                                        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: active ? '#fff' : colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                                            <Text style={{ color: active ? colors.primary : '#fff', fontWeight: '800', fontSize: 12 }}>
                                                {m.name.charAt(0).toUpperCase()}
                                            </Text>
                                        </View>
                                        <Text style={{ color: active ? '#fff' : colors.text, marginLeft: 8, fontWeight: '600', fontSize: font.size.sm }}>
                                            {m.name}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                    </View>
                )}

                {/* FIXED STAT CARDS */}
                <View style={styles.statsRow}>
                    <View style={styles.statCard}>
                        <View style={[styles.statIconBox, { backgroundColor: colors.primarySoft }]}>
                            <Ionicons name="pricetag-outline" size={15} color={colors.primary} />
                        </View>
                        <Text style={styles.statLabel}>Meal Rate</Text>
                        <Text style={styles.statValue} numberOfLines={1}>{taka(perMealRate)}</Text>
                    </View>

                    <View style={styles.statCard}>
                        <View style={[styles.statIconBox, { backgroundColor: colors.infoSoft }]}>
                            <Ionicons name="restaurant-outline" size={15} color={colors.info} />
                        </View>
                        <Text style={styles.statLabel}>Your Meals</Text>
                        <Text style={styles.statValue}>{totalForMember}</Text>
                    </View>

                    <View style={styles.statCard}>
                        <View style={[styles.statIconBox, { backgroundColor: colors.successSoft }]}>
                            <Ionicons name="wallet-outline" size={15} color={colors.success} />
                        </View>
                        <Text style={styles.statLabel}>Meal Cost</Text>
                        <Text style={styles.statValue} numberOfLines={1}>{taka(personalMealCost)}</Text>
                    </View>
                </View>
            </View>

            <ScrollView
                ref={scrollRef}
                contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, paddingBottom: 100 }}
                showsVerticalScrollIndicator={false}
            >
                {memberMeals.length === 0 ? (
                    <Empty icon="restaurant-outline" title="No meals recorded for this month" />
                ) : (
                    memberMeals.map((item) => {
                        const isFuture = item.date > todayStr;
                        const locked = isFuture || (isInactive && !isAdmin) || !canEditMeals;
                        return (
                            <MealDayRow
                                key={item.id}
                                item={item}
                                typesForThisDay={typesByDate.get(item.date) || EMPTY_TYPES}
                                locked={locked}
                                onBump={bump}
                                onLayoutY={handleRowLayout}
                            />
                        );
                    })
                )}
            </ScrollView>

            {/* MONTH FILTER MODAL */}
            <Modal visible={monthPickerOpen} transparent animationType="fade" onRequestClose={() => setMonthPickerOpen(false)}>
                <Pressable style={styles.pickerBg} onPress={() => setMonthPickerOpen(false)}>
                    <View style={styles.pickerSheet}>
                        <Text style={styles.pickerTitle}>Select Month</Text>
                        <ScrollView style={{ maxHeight: 320 }}>
                            {months.data?.map(m => {
                                const active = m.id === current?.id;
                                return (
                                    <Pressable
                                        key={m.id}
                                        onPress={() => {
                                            setSelectedMonthId(m.id);
                                            setMonthPickerOpen(false);
                                        }}
                                        style={[styles.monthOption, active && styles.monthOptionActive]}
                                    >
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            <Text style={[styles.monthOptionText, active && { color: colors.primary, fontWeight: '800' }]}>
                                                {format(new Date(m.year, m.month - 1, 1), 'MMMM yyyy')}
                                            </Text>
                                            <View style={{
                                                width: 7, height: 7, borderRadius: 4,
                                                backgroundColor: m.status === 'ACTIVE' ? colors.success : colors.warning,
                                                marginLeft: 8
                                            }} />
                                            <Text style={{ color: colors.textMuted, fontSize: 10, marginLeft: 4 }}>
                                                {m.status}
                                            </Text>
                                        </View>
                                        {active && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                        <Button label="Close" variant="ghost" onPress={() => setMonthPickerOpen(false)} style={{ marginTop: space.md }} />
                    </View>
                </Pressable>
            </Modal>
        </SafeAreaView>
    );
};

export default MealsScreen;

const styles = StyleSheet.create({
    header: {
        paddingHorizontal: space.lg,
        paddingTop: space.lg,
        paddingBottom: space.sm,
        backgroundColor: colors.bg,
    },
    title: {
        color: colors.text,
        fontSize: font.size.xxl,
        fontWeight: '800',
    },
    monthPill: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 7,
        borderRadius: 999, borderWidth: 1, borderColor: colors.border, gap: 6,
    },
    monthPillText: { color: colors.primary, fontWeight: '700', fontSize: font.size.xs },
    chipRow: { marginBottom: space.md },
    memberChip: {
        flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6,
        borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    },
    memberChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    statsRow: { flexDirection: 'row', gap: space.sm },
    statCard: {
        flex: 1, backgroundColor: colors.card, borderRadius: radius.md,
        borderWidth: 1, borderColor: colors.border, padding: space.sm,
    },
    statIconBox: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    statLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600', marginBottom: 2 },
    statValue: { color: colors.text, fontSize: font.size.md, fontWeight: '800' },
    dayCard: {
        flexDirection: 'row', alignItems: 'flex-start', marginBottom: space.md,
        padding: space.md, gap: 12,
    },
    dateColumn: { alignItems: 'center', justifyContent: 'center', width: 46, paddingTop: 6 },
    dateNumber: { color: colors.text, fontSize: 20, fontWeight: '800' },
    dateDay: { color: colors.textMuted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
    mealsGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    mealBlock: {
        width: '48%', backgroundColor: colors.bg, borderRadius: radius.md, paddingVertical: 10,
        paddingHorizontal: 4, alignItems: 'center', borderWidth: 1, borderColor: colors.border,
    },
    mealBlockActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    mealLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 },
    counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingHorizontal: 6 },
    counterBtn: { padding: 6 },
    countText: { color: colors.text, fontSize: 16, fontWeight: '800' },
    pickerBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center' },
    pickerSheet: {
        width: '88%', backgroundColor: colors.card, borderRadius: radius.lg,
        padding: space.lg, borderWidth: 1, borderColor: colors.border,
    },
    pickerTitle: { color: colors.text, fontSize: font.size.lg, fontWeight: '800', marginBottom: space.md },
    monthOption: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingVertical: 12, paddingHorizontal: space.md, borderRadius: radius.md, marginBottom: 6,
    },
    monthOptionActive: { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary },
    monthOptionText: { color: colors.text, fontSize: font.size.sm, fontWeight: '600' },
});
