import React, { useMemo, useState, useEffect } from 'react';
import {
    Alert, ScrollView, StyleSheet, Text, View, Pressable,
    Modal, Keyboard, useWindowDimensions, Platform
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { format } from 'date-fns';
import { Card, Empty, Pill, Button, Input } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, gradients, radius, shadow, space } from '@/theme';
import { useAuth } from '@/store/auth';
import { taka } from '@/utils/format';
import { MealType, SplitType, UtilityItem } from '@/types';

interface DraftUtility {
    name: string;
    amount: string;
    splitType: SplitType;
}

const SummaryScreen: React.FC = () => {
    const qc = useQueryClient();
    const { user } = useAuth();
    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();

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

    const mealTypes = useQuery({
        queryKey: ['mealTypes', true],
        queryFn: () => api.mealTypes(true),
    });

    const hasMealTypes = (mealTypes.data?.filter((t: MealType) => t.active)?.length ?? 0) > 0;

    // --- CALCULATION MODE ---
    const [withMeals, setWithMeals] = useState(true);
    const effectiveWithMeals = hasMealTypes ? withMeals : false;

    // --- EDIT MODALS ---
    const [rentModalOpen, setRentModalOpen] = useState(false);
    const [rentInput, setRentInput] = useState('');

    const [utilityModalOpen, setUtilityModalOpen] = useState(false);
    const [utilityName, setUtilityName] = useState('');
    const [utilityAmount, setUtilityAmount] = useState('');
    const [utilitySplit, setUtilitySplit] = useState<SplitType>('EQUAL');
    const [editingUtility, setEditingUtility] = useState<UtilityItem | null>(null);
    const [utilityDrafts, setUtilityDrafts] = useState<DraftUtility[]>([]);
    const [keyboardHeight, setKeyboardHeight] = useState(0);

    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

        const showSub = Keyboard.addListener(showEvent, (e) => setKeyboardHeight(e.endCoordinates.height));
        const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));

        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);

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
        setUtilityDrafts([]);
        setUtilityModalOpen(true);
    };

    const openEditUtility = (u: UtilityItem) => {
        if (!canEditUtility) return Alert.alert('Permission denied', 'You cannot edit utilities.');
        setEditingUtility(u);
        setUtilityName(u.name);
        setUtilityAmount(String(u.amount));
        setUtilitySplit(u.splitType);
        setUtilityDrafts([]);
        setUtilityModalOpen(true);
    };

    const closeUtilityModal = () => {
        Keyboard.dismiss();
        setUtilityModalOpen(false);
    };

    const addUtilityDraft = () => {
        if (!utilityName.trim() || !utilityAmount || Number(utilityAmount) <= 0) {
            return Alert.alert('Missing info', 'Enter utility name and amount before adding another.');
        }
        setUtilityDrafts(prev => [...prev, { name: utilityName.trim(), amount: utilityAmount, splitType: utilitySplit }]);
        setUtilityName('');
        setUtilityAmount('');
        setUtilitySplit('EQUAL');
    };

    const saveUtility = async () => {
        if (!current) return;
        Keyboard.dismiss();

        try {
            if (editingUtility) {
                if (!utilityName.trim() || !utilityAmount || Number(utilityAmount) <= 0) {
                    return Alert.alert('Missing info', 'Enter utility name and amount.');
                }
                await api.deleteUtility(editingUtility.id);
                await api.addUtility({
                    monthId: current.id,
                    name: utilityName.trim(),
                    amount: Number(utilityAmount),
                    splitType: utilitySplit,
                    fixedPerPerson: utilitySplit === 'FIXED' ? Number(utilityAmount) : undefined,
                });
            } else {
                const toSave: DraftUtility[] = [...utilityDrafts];
                if (utilityName.trim() && utilityAmount && Number(utilityAmount) > 0) {
                    toSave.push({ name: utilityName.trim(), amount: utilityAmount, splitType: utilitySplit });
                }
                if (toSave.length === 0) {
                    return Alert.alert('Missing info', 'Add at least one utility.');
                }
                for (const d of toSave) {
                    await api.addUtility({
                        monthId: current.id,
                        name: d.name,
                        amount: Number(d.amount),
                        splitType: d.splitType,
                        fixedPerPerson: d.splitType === 'FIXED' ? Number(d.amount) : undefined,
                    });
                }
            }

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

    // Member rows calculation
    const memberRows = useMemo(() => {
        const list = summary.data?.members ?? [];
        return list.map(m => {
            const rentShare = m.houseRentShare ?? houseRentPerPerson;
            const utilShare = m.utilityShare ?? utilityPerPerson;

            const payableWithMeals = rentShare + utilShare + m.mealCost - m.bazar;
            const payableWithoutMeals = rentShare + utilShare;
            const finalPayable = effectiveWithMeals ? payableWithMeals : payableWithoutMeals;

            const bazarBalance = m.mealCost - m.bazar;

            return {
                ...m,
                rentShare,
                utilShare,
                finalPayable,
                bazarBalance,
            };
        });
    }, [summary.data, effectiveWithMeals, houseRentPerPerson, utilityPerPerson]);

    const sheetMaxHeight = Math.max(260, windowHeight - keyboardHeight - insets.top - 24);

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <ScrollView
                contentContainerStyle={{ padding: space.lg, paddingBottom: 100 }}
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
                    <LinearGradient colors={gradients.primary} style={[styles.rentCard, !hasMealTypes && { flex: 1 }]}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: font.size.xs, fontWeight: '700' }}>
                                HOUSE RENT
                            </Text>
                            {canEditUtility && (
                                <Pressable onPress={openRentModal} hitSlop={10} style={styles.heroEditBtn}>
                                    <MaterialCommunityIcons name="square-edit-outline" size={18} color="#fff" />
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

                    {hasMealTypes && (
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
                    )}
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
                                            <Pressable onPress={() => openEditUtility(u)} hitSlop={8} style={styles.iconBtn}>
                                                <MaterialCommunityIcons name="square-edit-outline" size={18} color={colors.primary} />
                                            </Pressable>
                                            <Pressable onPress={() => deleteUtility(u.id)} hitSlop={8} style={styles.iconBtn}>
                                                <Ionicons name="trash-outline" size={16} color={colors.danger} />
                                            </Pressable>
                                        </>
                                    )}
                                </View>
                            ))}
                        </View>
                    )}
                </Card>

                {/* 3. TOGGLE: WITH MEALS / WITHOUT MEALS — ONLY IF MEAL TYPES EXIST */}
                {hasMealTypes && (
                    <View style={styles.toggleContainer}>
                        <Pressable
                            onPress={() => setWithMeals(true)}
                            style={[styles.toggleBtn, effectiveWithMeals && styles.toggleBtnActive]}
                        >
                            <Ionicons name="restaurant-outline" size={16} color={effectiveWithMeals ? '#fff' : colors.textMuted} />
                            <Text style={[styles.toggleText, effectiveWithMeals && { color: '#fff' }]}>
                                With Meals
                            </Text>
                        </Pressable>

                        <Pressable
                            onPress={() => setWithMeals(false)}
                            style={[styles.toggleBtn, !effectiveWithMeals && styles.toggleBtnActive]}
                        >
                            <Ionicons name="home-outline" size={16} color={!effectiveWithMeals ? '#fff' : colors.textMuted} />
                            <Text style={[styles.toggleText, !effectiveWithMeals && { color: '#fff' }]}>
                                Without Meals
                            </Text>
                        </Pressable>
                    </View>
                )}

                {/* 4. MEMBER CARDS */}
                {memberRows.length === 0 ? (
                    <Empty icon="people-outline" title="No members found" />
                ) : (
                    memberRows.map((item) => {
                        const owes = item.finalPayable > 0;
                        const bazarTitle =
                            item.bazarBalance > 0 ? 'Bazar: Need to Pay' :
                                item.bazarBalance < 0 ? 'Bazar: Will Receive' : 'Bazar: Settled';
                        const bazarColor =
                            item.bazarBalance > 0 ? colors.danger :
                                item.bazarBalance < 0 ? colors.success : colors.textMuted;

                        return (
                            <Card key={item.memberId} style={{ marginBottom: space.md }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: font.size.md }}>
                                            {item.memberName}
                                        </Text>
                                        {hasMealTypes && (
                                            <Text style={{ color: colors.textDim, fontSize: font.size.xs, marginTop: 2 }}>
                                                {item.meals} meals • bazar {taka(item.bazar)}
                                            </Text>
                                        )}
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
                                    {hasMealTypes && <Cell label="Meal cost" value={taka(item.mealCost)} />}
                                    {hasMealTypes && <Cell label="Bazar paid" value={taka(item.bazar)} />}
                                    <Cell label="Utilities" value={taka(item.utilShare)} />
                                    <Cell label="House rent" value={taka(item.rentShare)} />
                                </View>

                                {/* WITHOUT MEALS: Show Bazar settlement only if meal system exists */}
                                {hasMealTypes && !effectiveWithMeals && (
                                    <View style={styles.withoutMealsBox}>
                                        <Text style={{ color: colors.textMuted, fontSize: 11, marginBottom: 6 }}>
                                            Without Meals mode: Main dues = Rent + Utilities ({taka(item.rentShare)} + {taka(item.utilShare)}). Meals & bazar settled separately below.
                                        </Text>
                                        <View style={styles.bazarSettleRow}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                <Ionicons name="cart-outline" size={15} color={bazarColor} />
                                                <Text style={{ color: bazarColor, fontWeight: '700', fontSize: font.size.sm }}>
                                                    {bazarTitle}
                                                </Text>
                                            </View>
                                            <Text style={{ color: bazarColor, fontWeight: '800', fontSize: font.size.md }}>
                                                {taka(Math.abs(item.bazarBalance))}
                                            </Text>
                                        </View>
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

            {/* UTILITY ADD/EDIT MULTI-ITEM MODAL */}
            <Modal visible={utilityModalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={closeUtilityModal}>
                <View style={styles.modalRoot}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={closeUtilityModal} />
                    <View style={[styles.sheetWrapper, { marginBottom: keyboardHeight }]}>
                        <View style={[styles.modalSheet, { maxHeight: sheetMaxHeight }]}>
                            <View style={styles.handle} />
                            <View style={styles.modalHeader}>
                                <Pressable onPress={closeUtilityModal} style={styles.closeBtn}>
                                    <Ionicons name="close" size={20} color={colors.text} />
                                </Pressable>
                                <Text style={styles.modalTitle}>
                                    {editingUtility ? 'Edit Utility' : 'New Utilities'}
                                </Text>
                            </View>

                            <ScrollView
                                style={{ flexShrink: 1 }}
                                contentContainerStyle={{ paddingBottom: space.md }}
                                showsVerticalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                                keyboardDismissMode="on-drag"
                                bounces={false}
                            >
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

                                {!editingUtility && utilityDrafts.length > 0 && (
                                    <View style={{ marginBottom: space.md }}>
                                        <Text style={{ color: colors.textMuted, fontSize: font.size.xs, fontWeight: '700', marginBottom: 6 }}>
                                            READY TO SAVE ({utilityDrafts.length})
                                        </Text>
                                        {utilityDrafts.map((d, idx) => (
                                            <View key={idx} style={styles.draftRow}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={{ color: colors.text, fontWeight: '600' }}>{d.name}</Text>
                                                    <Text style={{ color: colors.textDim, fontSize: 10 }}>
                                                        {d.splitType === 'EQUAL' ? 'Equal split' : 'Fixed per person'}
                                                    </Text>
                                                </View>
                                                <Text style={{ color: colors.success, fontWeight: '700', marginRight: 8 }}>
                                                    {taka(Number(d.amount))}
                                                </Text>
                                                <Pressable onPress={() => setUtilityDrafts(prev => prev.filter((_, i) => i !== idx))}>
                                                    <Ionicons name="close-circle" size={18} color={colors.danger} />
                                                </Pressable>
                                            </View>
                                        ))}
                                    </View>
                                )}

                                {!editingUtility && (
                                    <Button
                                        label="+ Add another utility"
                                        variant="ghost"
                                        small
                                        onPress={addUtilityDraft}
                                        style={{ marginBottom: space.md }}
                                    />
                                )}

                                <Button
                                    label={
                                        editingUtility
                                            ? 'Save Changes'
                                            : utilityDrafts.length > 0
                                                ? `Save ${utilityDrafts.length + (utilityName.trim() && utilityAmount ? 1 : 0)} utilities`
                                                : 'Add Utility'
                                    }
                                    icon="checkmark"
                                    onPress={() => void saveUtility()}
                                />
                            </ScrollView>
                        </View>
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
    heroEditBtn: {
        width: 28, height: 28, borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center', justifyContent: 'center',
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
    iconBtn: { padding: 4, marginLeft: 2 },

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

    divider: { height: 1, backgroundColor: colors.border, marginVertical: space.md },

    withoutMealsBox: {
        marginTop: space.sm,
        backgroundColor: colors.bg,
        padding: space.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.borderSoft,
    },
    bazarSettleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.cardAlt,
        paddingHorizontal: space.sm,
        paddingVertical: 8,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: colors.border,
    },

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

    modalRoot: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
    sheetWrapper: { width: '100%' },
    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    modalSheet: {
        backgroundColor: colors.card,
        borderTopLeftRadius: 28, borderTopRightRadius: 28,
        paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.xs,
        borderTopWidth: 1, borderColor: colors.border,
        flexShrink: 1,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: space.sm },
    modalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: space.md },
    closeBtn: {
        width: 34, height: 34, borderRadius: 17, backgroundColor: colors.bg,
        alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, marginRight: space.md,
    },
    modalTitle: { color: colors.text, fontSize: font.size.xl, fontWeight: '800', flex: 1 },

    splitChip: {
        paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
        backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border,
    },
    splitChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    draftRow: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg,
        borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 10,
        marginBottom: 6, borderWidth: 1, borderColor: colors.border,
    },
});
