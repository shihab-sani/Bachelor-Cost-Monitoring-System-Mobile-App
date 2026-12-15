import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {Ionicons} from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {format} from 'date-fns';
import {api} from '@/api/endpoints';
import {colors, font, radius, space} from '@/theme';
import {Card, Empty} from '@/components/ui';
import {useAuth} from '@/store/auth';
import {MealType} from '@/types';
import {taka} from '@/utils/format';

const MealsScreen: React.FC = () => {
    const qc = useQueryClient();
    const navigation = useNavigation<any>();
    const { user } = useAuth();
    const isAdmin = user?.role === 'ADMIN';
    const flatListRef = useRef<FlatList>(null);

    const months = useQuery({ queryKey: ['months'], queryFn: api.months });
    const current = months.data?.[0];
    const members = useQuery({ queryKey: ['members'], queryFn: api.members });

    const mealTypes = useQuery({
        queryKey: ['mealTypes', true],
        queryFn: () => api.mealTypes(true)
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
    const [selected, setSelected] = useState<string | null>(null);

    const activeMember = isAdmin ? (selected ?? members.data?.[0]?.id) : myMember?.id;

    const memberMeals = useMemo(() => {
        const filtered = meals.data?.filter((m) => m.memberId === activeMember) ?? [];
        return [...filtered].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [meals.data, activeMember]);

    const totalForMember = memberMeals.reduce((acc, m) => {
        const counts = Object.values(m.mealCounts || {}) as number[];
        return acc + counts.reduce((a, b) => a + b, 0);
    }, 0);

    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const isInactive = current?.status === 'INACTIVE';

    // Summary calculations for active member
    const perMealRate = summary.data?.perMealRate ?? 0;
    const activeMemberSummary = summary.data?.members.find((m: any) => m.memberId === activeMember);
    const personalMealCost = activeMemberSummary?.mealCost ?? (totalForMember * perMealRate);

    // Helper to scroll FlatList to today's date
    const scrollToToday = useCallback((animated = true) => {
        if (memberMeals.length === 0) return;
        const todayIndex = memberMeals.findIndex(m => m.date === todayStr);
        if (todayIndex !== -1) {
            setTimeout(() => {
                flatListRef.current?.scrollToIndex({
                    index: todayIndex,
                    animated,
                    viewPosition: 0.15, // Positions today near the top below fixed cards
                });
            }, 200);
        }
    }, [memberMeals, todayStr]);

    // Scroll to today whenever screen gains focus (entering tab)
    useFocusEffect(
        useCallback(() => {
            scrollToToday(false);
        }, [scrollToToday])
    );

    // Scroll to today when tapping the Meals tab icon while already on it
    useEffect(() => {
        return navigation.addListener('tabPress', () => {
            scrollToToday(true);
        });
    }, [navigation, scrollToToday]);

    // Scroll to today when meals data first loads or member changes
    useEffect(() => {
        if (memberMeals.length > 0) {
            scrollToToday(false);
        }
    }, [memberMeals.length, activeMember]);

    const getTypesForDate = (allTypes: MealType[] | undefined, dateStr: string) => {
        if (!allTypes) return [];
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

    const bump = async (id: string, dateStr: string, typeId: string, amount: number) => {
        const isFuture = dateStr > todayStr;
        if (isFuture || isInactive) {
            return Alert.alert('Locked', 'You cannot edit future or inactive months.');
        }

        const row = meals.data?.find((r) => r.id === id);
        if (!row) return;

        await Haptics.selectionAsync();

        const nextCounts = { ...row.mealCounts };
        nextCounts[typeId] = Math.max(0, (nextCounts[typeId] || 0) + amount);

        qc.setQueryData(['meals', current!.id], (old: any[]) =>
            old.map((r) => (r.id === id ? { ...row, mealCounts: nextCounts } : r)),
        );

        try {
            await api.updateMeal({ id, monthId: current!.id, mealCounts: nextCounts, version: row.version });
            await qc.invalidateQueries({ queryKey: ['summary', current!.id] });
        } catch {
            await qc.invalidateQueries({ queryKey: ['meals', current!.id] });
            Alert.alert('Update failed', 'Try again');
        }
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            {/* FIXED HEADER SECTION */}
            <View style={styles.header}>
                <Text style={styles.title}>Meals</Text>

                {isAdmin && members.data && (
                    <View style={styles.chipRow}>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                            {members.data.map((m) => {
                                const active = m.id === activeMember;
                                return (
                                    <Pressable
                                        key={m.id}
                                        onPress={() => setSelected(m.id)}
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

                {/* FIXED STAT CARDS (Meal Rate, Personal Meals, Meal Cost) */}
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

            {/* SCROLLABLE DATE LIST */}
            <FlatList
                ref={flatListRef}
                data={memberMeals}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, paddingBottom: 100 }}
                ListEmptyComponent={<Empty icon="restaurant-outline" title="No meals recorded" />}
                onScrollToIndexFailed={(info) => {
                    setTimeout(() => {
                        flatListRef.current?.scrollToIndex({
                            index: info.index,
                            animated: true,
                            viewPosition: 0.15,
                        });
                    }, 400);
                }}
                renderItem={({ item }) => {
                    const d = new Date(item.date);
                    const isFuture = item.date > todayStr;
                    const locked = isFuture || isInactive;
                    const typesForThisDay = getTypesForDate(mealTypes.data, item.date);

                    return (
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
                                                    onPress={() => void bump(item.id, item.date, type.id, -1)}
                                                    disabled={locked}
                                                    style={[styles.counterBtn, locked && { opacity: 0.3 }]}
                                                >
                                                    <Ionicons name="remove" size={16} color={isActive && !locked ? '#fff' : colors.textMuted} />
                                                </Pressable>

                                                <Text style={[styles.countText, isActive && !locked && { color: '#fff' }]}>
                                                    {count}
                                                </Text>

                                                <Pressable
                                                    onPress={() => void bump(item.id, item.date, type.id, 1)}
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
                    );
                }}
            />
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
        marginBottom: space.md,
    },
    chipRow: {
        marginBottom: space.md,
    },
    memberChip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    memberChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },

    // FIXED STAT CARDS ROW
    statsRow: {
        flexDirection: 'row',
        gap: space.sm,
    },
    statCard: {
        flex: 1,
        backgroundColor: colors.card,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        padding: space.sm,
    },
    statIconBox: {
        width: 28,
        height: 28,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 6,
    },
    statLabel: {
        color: colors.textMuted,
        fontSize: 11,
        fontWeight: '600',
        marginBottom: 2,
    },
    statValue: {
        color: colors.text,
        fontSize: font.size.md,
        fontWeight: '800',
    },

    // DATE CARDS
    dayCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: space.md,
        padding: space.md,
        gap: 12,
    },
    dateColumn: {
        alignItems: 'center',
        justifyContent: 'center',
        width: 46,
        paddingTop: 6,
    },
    dateNumber: {
        color: colors.text,
        fontSize: 20,
        fontWeight: '800',
    },
    dateDay: {
        color: colors.textMuted,
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
    },
    mealsGrid: {
        flex: 1,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    mealBlock: {
        width: '48%',
        backgroundColor: colors.bg,
        borderRadius: radius.md,
        paddingVertical: 10,
        paddingHorizontal: 4,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    mealBlockActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    mealLabel: {
        color: colors.textMuted,
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 4,
    },
    counterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        paddingHorizontal: 6,
    },
    counterBtn: {
        padding: 6,
    },
    countText: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '800',
    },
});
