import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { api } from '@/api/endpoints';
import { colors, font, radius, space } from '@/theme';
import { Avatar, Card, Empty } from '@/components/ui';
import { useAuth } from '@/store/auth';

const MealsScreen: React.FC = () => {
    const qc = useQueryClient();
    const { user } = useAuth();
    const isAdmin = user?.role === 'ADMIN';

    const months = useQuery({ queryKey: ['months'], queryFn: api.months });
    const current = months.data?.[0];
    const members = useQuery({ queryKey: ['members'], queryFn: api.members });
    const mealTypes = useQuery({ queryKey: ['mealTypes'], queryFn: api.mealTypes });

    const meals = useQuery({
        queryKey: ['meals', current?.id],
        queryFn: () => api.meals(current!.id),
        enabled: !!current,
    });

    const myMember = members.data?.find(m => m.userId === user?.id) || members.data?.[0];
    const [selected, setSelected] = useState<string | null>(null);

    const activeMember = isAdmin ? (selected ?? members.data?.[0]?.id) : myMember?.id;

    // Sort meals by date chronologically (1, 2, 3...)
    const memberMeals = useMemo(() => {
        const filtered = meals.data?.filter((m) => m.memberId === activeMember) ?? [];
        return [...filtered].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [meals.data, activeMember]);

    const totalForMember = memberMeals.reduce((acc, m) => {
        const counts = Object.values(m.mealCounts || {}) as number[];
        return acc + counts.reduce((a, b) => a + b, 0);
    }, 0);

    const locked = current?.status === 'INACTIVE';
    const todayStr = format(new Date(), 'yyyy-MM-dd');

    const bump = async (id: string, dateStr: string, typeId: string, amount: number) => {
        // LOCK LOGIC: Block future dates and inactive months for non-admins
        const isFuture = dateStr > todayStr;
        const isInactive = current?.status === 'INACTIVE';
        if ((isFuture || isInactive) && !isAdmin) {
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
                                        {/* PERFECTLY ROUND AVATAR */}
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

                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md }}>
                    <Ionicons name="flame-outline" size={16} color={colors.primary} />
                    <Text style={{ color: colors.textMuted, marginLeft: 6, fontSize: font.size.sm }}>
                        Total for {members.data?.find((m) => m.id === activeMember)?.name || 'You'}:{' '}
                        <Text style={{ color: colors.text, fontWeight: '700' }}>{totalForMember} meals</Text>
                    </Text>
                </View>
            </View>

            <FlatList
                data={memberMeals}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: space.lg, paddingTop: space.md }}
                ListEmptyComponent={<Empty icon="restaurant-outline" title="No meals recorded" />}
                renderItem={({ item }) => {
                    const d = new Date(item.date);
                    const isFuture = item.date > todayStr;
                    const isInactive = current?.status === 'INACTIVE';
                    const locked = (isFuture || isInactive) && !isAdmin; // Admin bypasses all locks

                    return (
                        <Card style={styles.dayCard}>
                            {/* DATE COLUMN */}
                            <View style={styles.dateColumn}>
                                <Text style={[styles.dateNumber, locked && { color: colors.textMuted }]}>
                                    {format(d, 'dd')}
                                </Text>
                                <Text style={styles.dateDay}>{format(d, 'EEE')}</Text>
                            </View>

                            {/* DYNAMIC MEAL COLUMNS */}
                            <View style={styles.mealsGrid}>
                                {mealTypes.data?.map(type => {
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
        paddingTop: space.lg
    },

    title: {
        color: colors.text,
        fontSize: font.size.xxl, fontWeight: '800',
        marginBottom: space.lg
    },

    chipRow: {
        marginBottom: space.sm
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
        borderColor: colors.primary
    },

    // MODERN CARD STYLES
    dayCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: space.md,
        padding: space.md,
        gap: 12
    },

    dateColumn: {
        alignItems: 'center',
        justifyContent: 'center',
        width: 46,
        paddingTop: 6, // Aligns visually with the first row of meal blocks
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
        width: '48%', // Fits 2 blocks perfectly per row
        backgroundColor: colors.bg,
        borderRadius: radius.md,
        paddingVertical: 10,
        paddingHorizontal: 4,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },

    mealBlockActive: {
        backgroundColor: colors.primary, // Solid color selection instead of glow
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
        padding: 6, // Larger hit area for tapping
    },

    countText: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '800',
    },
});
