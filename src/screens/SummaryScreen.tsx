import React, { useMemo, useState, useEffect } from 'react';
import {
    Alert, ScrollView, StyleSheet, Text, View, Pressable,
    Modal, RefreshControl
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { format } from 'date-fns';
import { Card, Empty, Pill, Button, Input } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, gradients, radius, shadow, space } from '@/theme';
import { useAuth } from '@/store/auth';
import { taka } from '@/utils/format';
import { SplitType, UtilityItem } from '@/types';

const SummaryScreen: React.FC = () => {
    const qc = useQueryClient();
    const { user } = useAuth();

    const isAdmin = user?.role === 'ADMIN';
    const isFull = user?.accessLevel === 'FULL';
    const canEditUtility = isAdmin || isFull || user?.permissions?.includes('UTILITY_EDIT');

    const months = useQuery({ queryKey: ['months'], queryFn: api.months });

    // --- MONTH FILTER ---
    const [selectedMonthId, setSelectedMonthId] = useState<string | null>(null);
    const [monthPickerOpen, setMonthPickerOpen] = useState(false);

    useEffect(() => {
        if (months.data && months.data.length > 0 && !selectedMonthId) {
            setSelectedMonthId(months.data[0].id);
        }
    }, [months.data, selectedMonthId]);

    const current = months.data?.find(m => m.id === selectedMonthId) || months.data?.[0];

    // --- DATA QUERIES ---
    const summary = useQuery({
        queryKey: ['summary', current?.id],
        queryFn: () => api.summary(current!.id),
        enabled: !!current,
    });

    const utilities = useQuery({
        queryKey: ['utilities', current?.id],
        queryFn: () => api.utilities(current!.id),
        enabled: !!current,
    });

    const members = useQuery({ queryKey: ['members'], queryFn: api.members });

    // --- CALCULATION MODE ---
    const [withMeals, setWithMeals] = useState(true);

    // --- FILTER TABS ---
    const [filterMode, setFilterMode] = useState<'all' | 'pays' | 'receives'>('all');

    // --- EDIT MODALS ---
    const [rentModalOpen, setRentModalOpen] = useState(false);
    const [rentInput, setRentInput] = useState('');

    const [utilityModalOpen, setUtilityModalOpen] = useState(false);
    const [utilityName, setUtilityName] = useState('');
    const [utilityAmount, setUtilityAmount] = useState('');
    const [utilitySplit, setUtilitySplit] = useState<SplitType>('EQUAL');
    const [editingUtility, setEditingUtility] = useState<UtilityItem | null>(null);

    const openRentModal = () => {
        if (!canEditUtility) return Alert.alert('Permission denied', 'You cannot edit house rent.');
        setRentInput(String(current?.houseRent ?? summary.data?.totalHouseRent ?? 0));
        setRentModalOpen(true);
    };

    const saveRent = async () => {
        if (!current) return;
        const val = Number(rentInput);
        if (isNaN(val) || val < 0) return Alert.alert('Invalid amount', 'Enter a valid rent amount.');
        try {
            await api.updateHouseRent(current.id, val);
            await qc.invalidateQueries({ queryKey: ['summary', current.id] });
            await qc.invalidateQueries({ queryKey: ['months'] });
            setRentModalOpen(false);
        } catch (e: any) {
            Alert.alert('Failed', e?.response?.data?.message || 'Could not update house rent');
        }
    };

    const openAddUtility = () => {
        if (!canEditUtility) return Alert.alert('Permission denied', 'You cannot edit utilities.');
        setEditingUtility(null);
        setUtilityName('');
        setUtilityAmount('');
        setUtilitySplit('EQUAL');
        setUtilityModalOpen(true);
    };

    const openEditUtility = (u: UtilityItem) => {
        if (!canEditUtility) return Alert.alert('Permission denied', 'You cannot edit utilities.');
        setEditingUtility(u);
        setUtilityName(u.name);
        setUtilityAmount(String(u.amount));
        setUtilitySplit(u.splitType);
        setUtilityModalOpen(true);
    };

    const saveUtility = async () => {
        if (!current) return;
        if (!utilityName.trim() || !utilityAmount || Number(utilityAmount) <= 0) {
            return Alert.alert('Missing info', 'Enter utility name and amount.');
        }
        try {
            if (editingUtility) {
                // Replace existing: delete then add (uses existing endpoints safely)
                await api.deleteUtility(editingUtility.id);
            }
            await api.addUtility({
                monthId: current.id,
                name: utilityName.trim(),
                amount: Number(utilityAmount),
                splitType: utilitySplit,
                fixedPerPerson: utilitySplit === 'FIXED' ? Number(utilityAmount) : undefined,
            });
            await qc.invalidateQueries({ queryKey: ['utilities', current.id] });
            await qc.invalidateQueries({ queryKey: ['summary', current.id] });
            setUtilityModalOpen(false);
        } catch (e: any) {
            Alert.alert('Failed', e?.response?.data?.message || 'Could not save utility');
        }
    };

    const deleteUtility = (id: string) => {
        if (!canEditUtility) return;
        Alert.alert('Delete utility?', '', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    await api.deleteUtility(id);
                    await qc.invalidateQueries({ queryKey: ['utilities', current?.id] });
                    await qc.invalidateQueries({ queryKey: ['summary', current?.id] });
                }
            }
        ]);
    };

    // --- SUMMARY VALUES ---
    const totalMeals = summary.data?.totalMeals ?? 0;
    const totalBazar = summary.data?.totalBazar ?? 0;
    const totalUtility = summary.data?.totalUtility ?? 0;
    const perMealRate = summary.data?.perMealRate ?? 0;
    const totalHouseRent = summary.data?.totalHouseRent ?? current?.houseRent ?? 0;
    const houseRentPerPerson = summary.data?.houseRentPerPerson ?? 0;
    const utilityPerPerson = summary.data?.utilityPerPerson ?? 0;

    const activeMembers = members.data?.filter(m => m.active) ?? [];
    const memberCount = activeMembers.length || 1;

    // Individual dues calculation based on With Meals / Without Meals
    const memberRows = useMemo(() => {
        const list = summary.data?.members ?? [];
        return list.map(m => {
            const rentShare = m.houseRentShare ?? houseRentPerPerson;
            const utilShare = m.utilityShare ?? utilityPerPerson;

            // With Meals: rent + utility + mealCost - bazar
            // Without Meals: rent + utility - (0 bazar offset if settled separately) => rent + utility
            const payableWithMeals = rentShare + utilShare + m.mealCost - m.bazar;
            const payableWithoutMeals = rentShare + utilShare;

            const finalPayable = withMeals ? payableWithMeals : payableWithoutMeals;

            return {
                ...m,
                rentShare,
                utilShare,
                finalPayable,
            };
        });
    }, [summary.data, withMeals, houseRentPerPerson, utilityPerPerson]);

    const filteredRows = memberRows.filter(r =>
        filterMode === 'all' ? true : filterMode === 'pays' ? r.finalPayable > 0 : r.finalPayable < 0
    );

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <ScrollView
                contentContainerStyle={{ padding: space.lg, paddingBottom: 100 }}
                refreshControl={
                    <RefreshControl
                        refreshing={summary.isFetching}
                        onRefresh={() => void qc.invalidateQueries()}
                        tintColor={colors.primary}
                    />
                }
            >
                {/* HEADER + MONTH FILTER */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.md }}>
                    <View>
                        <Text style={styles.title}>Summary</Text>
                        {current && (
                            <Text style={{ color: colors.textMuted, fontSize: font.size.sm, marginTop: 2 }}>
                                {format(new Date(current.year, current.month - 1, 1), 'MMMM yyyy')}
                            </Text>
                        )}
                    </View>

                    <Pressable onPress={() => setMonthPickerOpen(true)} style={styles.monthPill}>
                        <Ionicons name="calendar-outline" size={15} color={colors.primary} />
                        <Text style={styles.monthPillText}>
                            {current ? format(new Date(current.year, current.month - 1, 1), 'MMM yyyy') : 'Month'}
                        </Text>
                        <Ionicons name="chevron-down" size={15} color={colors.primary} />
                    </Pressable>
                </View>

                {/* 1. HOUSE RENT + MEALS HERO ROW */}
                <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
                    <LinearGradient colors={gradients.primary} style={styles.rentCard}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: font.size.xs, fontWeight: '700' }}>
                                HOUSE RENT
                            </Text>
                            {canEditUtility && (
                                <Pressable onPress={openRentModal} hitSlop={10}>
                                    <Ionicons name="pencil" size={16} color="#fff" />
                                </Pressable>
                            )}
                        </View>
                        <Text style={{ color: '#fff', fontSize: font.size.xxl, fontWeight: '800', marginTop: 4 }}>
                            {taka(totalHouseRent)}
                        </Text>
                        <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: font.size.xs, marginTop: 6 }}>
                            Per person: {taka(houseRentPerPerson)} ({memberCount} members)
                        </Text>
                    </LinearGradient>

                    <View style={{ flex: 1, gap: space.sm }}>
                        <Card style={{ padding: space.md }}>
                            <Text style={{ color: colors.textMuted, fontSize: font.size.xs }}>Total meals</Text>
                            <Text style={{ color: colors.text, fontSize: font.size.xl, fontWeight: '800' }}>
                                {totalMeals}
                            </Text>
                            <Text style={{ color: colors.primary, fontSize: font.size.xs, fontWeight: '700', marginTop: 2 }}>
                                Rate: {taka(perMealRate)}
                            </Text>
                        </Card>
                        <Card style={{ padding: space.md }}>
                            <Text style={{ color: colors.textMuted, fontSize: font.size.xs }}>Total bazar</Text>
                            <Text style={{ color: colors.warning, fontSize: font.size.xl, fontWeight: '800' }}>
                                {taka(totalBazar)}
                            </Text>
                        </Card>
                    </View>
                </View>

                {/* 2. UTILITIES CARD */}
                <Card style={{ marginBottom: space.md }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View>
                            <Text style={{ color: colors.textMuted, fontSize: font.size.xs, fontWeight: '700' }}>
                                UTILITIES
                            </Text>
                            <Text style={{ color: colors.success, fontSize: font.size.xxl, fontWeight: '800', marginTop: 2 }}>
                                {taka(totalUtility)}
                            </Text>
                            <Text style={{ color: colors.textMuted, fontSize: font.size.xs, marginTop: 2 }}>
                                Per person: {taka(utilityPerPerson)}
                            </Text>
                        </View>

                        {canEditUtility && (
                            <Pressable onPress={openAddUtility} style={styles.addSmallBtn}>
                                <Ionicons name="add" size={18} color={colors.primary} />
                                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: font.size.xs, marginLeft: 4 }}>
                                    Add / Edit
                                </Text>
                            </Pressable>
                        )}
                    </View>

                    {/* Utility Items List */}
                    {utilities.data && utilities.data.length > 0 && (
                        <View style={{ marginTop: space.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm }}>
                            {utilities.data.map(u => (
                                <View key={u.id} style={styles.utilityRow}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={{ color: colors.text, fontWeight: '600', fontSize: font.size.sm }}>
                                            {u.name}
                                        </Text>
                                        <Text style={{ color: colors.textDim, fontSize: 10 }}>
                                            {u.splitType === 'EQUAL' ? 'Equal split' : u.splitType === 'FIXED' ? 'Fixed per person' : 'Custom split'}
                                        </Text>
                                    </View>
                                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.sm, marginRight: 8 }}>
                                        {taka(u.amount)}
                                    </Text>
                                    {canEditUtility && (
                                        <>
                                            <Pressable onPress={() => openEditUtility(u)} hitSlop={8} style={{ padding: 4 }}>
                                                <Ionicons name="pencil-outline" size={15} color={colors.primary} />
                                            </Pressable>
                                            <Pressable onPress={() => deleteUtility(u.id)} hitSlop={8} style={{ padding: 4 }}>
                                                <Ionicons name="trash-outline" size={15} color={colors.danger} />
                                            </Pressable>
                                        </>
                                    )}
                                </View>
                            ))}
                        </View>
                    )}
                </Card>

                {/* 3. TOGGLE: WITH MEALS / WITHOUT MEALS */}
                <View style={styles.toggleContainer}>
                    <Pressable
                        onPress={() => setWithMeals(true)}
                        style={[styles.toggleBtn, withMeals && styles.toggleBtnActive]}
                    >
                        <Ionicons name="restaurant-outline" size={16} color={withMeals ? '#fff' : colors.textMuted} />
                        <Text style={[styles.toggleText, withMeals && { color: '#fff' }]}>
                            With Meals
                        </Text>
                    </Pressable>

                    <Pressable
                        onPress={() => setWithMeals(false)}
                        style={[styles.toggleBtn, !withMeals && styles.toggleBtnActive]}
                    >
                        <Ionicons name="home-outline" size={16} color={!withMeals ? '#fff' : colors.textMuted} />
                        <Text style={[styles.toggleText, !withMeals && { color: '#fff' }]}>
                            Without Meals
                        </Text>
                    </Pressable>
                </View>

                {/* 4. FILTER TABS */}
                <View style={styles.segment}>
                    {(['all', 'pays', 'receives'] as const).map((s) => (
                        <Pressable
                            key={s}
                            onPress={() => setFilterMode(s)}
                            style={[styles.segItem, filterMode === s && styles.segActive]}
                        >
                            <Text style={{ color: filterMode === s ? '#fff' : colors.textMuted, fontWeight: '700', fontSize: font.size.sm }}>
                                {s === 'all' ? 'All' : s === 'pays' ? 'Pays' : 'Receives'}
                            </Text>
                        </Pressable>
                    ))}
                </View>

                {/* 5. MEMBER CARDS */}
                {filteredRows.length === 0 ? (
                    <Empty icon="people-outline" title="No members match this filter" />
                ) : (
                    filteredRows.map((item) => {
                        const owes = item.finalPayable > 0;
                        return (
                            <Card key={item.memberId} style={{ marginBottom: space.md }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: font.size.md }}>
                                            {item.memberName}
                                        </Text>
                                        <Text style={{ color: colors.textDim, fontSize: font.size.xs, marginTop: 2 }}>
                                            {item.meals} meals • bazar {taka(item.bazar)}
                                        </Text>
                                    </View>
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <Pill label={owes ? 'Pays' : 'Receives'} tone={owes ? 'danger' : 'success'} />
                                        <Text style={{ color: owes ? colors.danger : colors.success, fontWeight: '800', fontSize: font.size.lg, marginTop: 6 }}>
                                            {taka(Math.abs(item.finalPayable))}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.divider} />

                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 }}>
                                    <Cell label="Meal cost" value={taka(item.mealCost)} />
                                    <Cell label="Bazar paid" value={taka(item.bazar)} />
                                    <Cell label="Utilities" value={taka(item.utilShare)} />
                                    <Cell label="House rent" value={taka(item.rentShare)} />
                                </View>

                                {!withMeals && (
                                    <View style={{ marginTop: space.sm, backgroundColor: colors.bg, padding: space.sm, borderRadius: radius.md }}>
                                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                                            Without Meals mode: Dues = Rent + Utilities ({taka(item.rentShare)} + {taka(item.utilShare)}). Meals & bazar settled separately.
                                        </Text>
                                    </View>
                                )}
                            </Card>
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

            {/* HOUSE RENT EDIT MODAL */}
            <Modal visible={rentModalOpen} transparent animationType="slide" onRequestClose={() => setRentModalOpen(false)}>
                <View style={styles.modalBg}>
                    <View style={styles.modalSheet}>
                        <View style={styles.handle} />
                        <View style={styles.modalHeader}>
                            <Pressable onPress={() => setRentModalOpen(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={20} color={colors.text} />
                            </Pressable>
                            <Text style={styles.modalTitle}>House Rent</Text>
                        </View>

                        <Input
                            label="Monthly House Rent (৳)"
                            value={rentInput}
                            onChangeText={setRentInput}
                            keyboardType="decimal-pad"
                            placeholder="0.00"
                        />

                        <Button label="Save House Rent" icon="checkmark" onPress={() => void saveRent()} />
                    </View>
                </View>
            </Modal>

            {/* UTILITY ADD/EDIT MODAL */}
            <Modal visible={utilityModalOpen} transparent animationType="slide" onRequestClose={() => setUtilityModalOpen(false)}>
                <View style={styles.modalBg}>
                    <View style={styles.modalSheet}>
                        <View style={styles.handle} />
                        <View style={styles.modalHeader}>
                            <Pressable onPress={() => setUtilityModalOpen(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={20} color={colors.text} />
                            </Pressable>
                            <Text style={styles.modalTitle}>
                                {editingUtility ? 'Edit Utility' : 'Add Utility'}
                            </Text>
                        </View>

                        <Input label="Name (e.g. Current Bill, WiFi, Service Charge)" value={utilityName} onChangeText={setUtilityName} placeholder="Utility name" />
                        <Input label="Amount (৳)" value={utilityAmount} onChangeText={setUtilityAmount} keyboardType="decimal-pad" placeholder="0.00" />

                        <Text style={{ color: colors.textMuted, fontSize: font.size.sm, fontWeight: '600', marginBottom: space.sm }}>
                            Split Rule
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
                            {(['EQUAL', 'FIXED'] as SplitType[]).map((s) => (
                                <Pressable
                                    key={s}
                                    onPress={() => setUtilitySplit(s)}
                                    style={[styles.splitChip, utilitySplit === s && styles.splitChipActive]}
                                >
                                    <Text style={{ color: utilitySplit === s ? '#fff' : colors.text, fontWeight: '600', fontSize: font.size.sm }}>
                                        {s === 'EQUAL' ? 'Equal Split' : 'Fixed Per Person'}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>

                        <Button
                            label={editingUtility ? 'Save Changes' : 'Add Utility'}
                            icon="checkmark"
                            onPress={() => void saveUtility()}
                        />
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

const Cell: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <View style={{ width: '50%' }}>
        <Text style={{ color: colors.textDim, fontSize: font.size.xs }}>{label}</Text>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.sm, marginTop: 2 }}>{value}</Text>
    </View>
);

export default SummaryScreen;

const styles = StyleSheet.create({
    title: { color: colors.text, fontSize: font.size.xxl, fontWeight: '800' },
    monthPill: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 7,
        borderRadius: 999, borderWidth: 1, borderColor: colors.border, gap: 6,
    },
    monthPillText: { color: colors.primary, fontWeight: '700', fontSize: font.size.xs },

    rentCard: {
        flex: 1.1,
        borderRadius: radius.lg,
        padding: space.lg,
        justifyContent: 'space-between',
        ...shadow.glow,
    },

    addSmallBtn: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.primarySoft,
        paddingHorizontal: 10, paddingVertical: 6,
        borderRadius: radius.pill,
        borderWidth: 1, borderColor: colors.primary + '44',
    },
    utilityRow: {
        flexDirection: 'row', alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: 1, borderBottomColor: colors.borderSoft,
    },

    toggleContainer: {
        flexDirection: 'row',
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        padding: 4,
        marginBottom: space.md,
        borderWidth: 1,
        borderColor: colors.border,
    },
    toggleBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: radius.md,
        gap: 6,
    },
    toggleBtnActive: { backgroundColor: colors.primary },
    toggleText: { color: colors.textMuted, fontWeight: '700', fontSize: font.size.sm },

    segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, padding: 4, marginBottom: space.md },
    segItem: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: radius.sm },
    segActive: { backgroundColor: colors.primary },

    divider: { height: 1, backgroundColor: colors.border, marginVertical: space.md },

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

    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    modalSheet: {
        backgroundColor: colors.card,
        borderTopLeftRadius: 28, borderTopRightRadius: 28,
        padding: space.xl, paddingTop: space.sm,
        borderTopWidth: 1, borderColor: colors.border,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: space.md },
    modalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: space.lg },
    closeBtn: {
        width: 34, height: 34, borderRadius: 17, backgroundColor: colors.bg,
        alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, marginRight: space.md,
    },
    modalTitle: { color: colors.text, fontSize: font.size.xl, fontWeight: '800' },

    splitChip: {
        paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
        backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border,
    },
    splitChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
});
