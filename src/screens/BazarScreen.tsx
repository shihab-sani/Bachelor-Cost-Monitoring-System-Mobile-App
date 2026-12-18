import React, { useMemo, useState, useEffect } from 'react';
import {
    Alert, SectionList, StyleSheet, Text, View, Pressable,
    Modal, ScrollView, Keyboard, useWindowDimensions, Platform
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { format, parseISO } from 'date-fns';
import { Button, Card, Empty, Input } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, radius, shadow, space } from '@/theme';
import { useAuth } from '@/store/auth';
import { BazarItem } from '@/types';
import { taka, takaShort } from '@/utils/format';

interface DraftItem {
    itemName: string;
    price: string;
}

const BazarScreen: React.FC = () => {
    const qc = useQueryClient();
    const { user } = useAuth();
    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();

    const isAdmin = user?.role === 'ADMIN';
    const isFull = user?.accessLevel === 'FULL';
    const canEditBazar = isAdmin || isFull || user?.permissions?.includes('BAZAR_EDIT');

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
    const locked = isInactive && !isAdmin;

    const members = useQuery({ queryKey: ['members'], queryFn: api.members });
    const items = useQuery({
        queryKey: ['bazar', current?.id],
        queryFn: () => api.bazar(current!.id),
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

    const memberItems = useMemo(() => {
        return (items.data ?? []).filter(i => i.memberId === activeMemberId);
    }, [items.data, activeMemberId]);

    const totalMemberBazar = memberItems.reduce((a, b) => a + b.price, 0);

    const memberSummary = summary.data?.members.find((m: any) => m.memberId === activeMemberId);
    const mealCost = memberSummary?.mealCost ?? 0;
    const balance = mealCost - totalMemberBazar;

    const duesTitle =
        balance > 0 ? 'Need to Pay' : balance < 0 ? 'Will Receive' : 'Settled';
    const duesColor =
        balance > 0 ? colors.danger : balance < 0 ? colors.success : colors.textMuted;
    const duesIconBg =
        balance > 0 ? colors.dangerSoft : balance < 0 ? colors.successSoft : colors.cardAlt;

    const sections = useMemo(() => {
        const map = new Map<string, BazarItem[]>();
        for (const item of memberItems) {
            if (!map.has(item.date)) map.set(item.date, []);
            map.get(item.date)!.push(item);
        }
        return Array.from(map.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([date, data]) => ({
                title: date,
                data: data.sort((a, b) => b.id.localeCompare(a.id)),
            }));
    }, [memberItems]);

    // --- ADD/EDIT MODAL STATE ---
    const [addOpen, setAddOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<BazarItem | null>(null);
    const [keyboardHeight, setKeyboardHeight] = useState(0);

    const [itemName, setItemName] = useState('');
    const [price, setPrice] = useState('');
    const [memberId, setMemberId] = useState<string | undefined>();
    const [drafts, setDrafts] = useState<DraftItem[]>([]);

    const effectiveMember = memberId ?? activeMemberId ?? myMember?.id;

    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

        const showSub = Keyboard.addListener(showEvent, (e) => {
            setKeyboardHeight(e.endCoordinates.height);
        });
        const hideSub = Keyboard.addListener(hideEvent, () => {
            setKeyboardHeight(0);
        });

        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);

    const openAddModal = () => {
        if (locked) return Alert.alert('Month Inactive', 'Only admin can edit inactive months.');
        setEditingItem(null);
        setItemName('');
        setPrice('');
        setMemberId(activeMemberId);
        setDrafts([]);
        setAddOpen(true);
    };

    const openEditModal = (item: BazarItem) => {
        if (locked) return Alert.alert('Month Inactive', 'Only admin can edit inactive months.');
        setEditingItem(item);
        setItemName(item.itemName);
        setPrice(String(item.price));
        setMemberId(item.memberId);
        setDrafts([]);
        setAddOpen(true);
    };

    const closeModal = () => {
        Keyboard.dismiss();
        setAddOpen(false);
    };

    const addDraftToList = () => {
        if (!itemName.trim() || !price || Number(price) <= 0) {
            return Alert.alert('Missing info', 'Enter a valid item name and price before adding another.');
        }
        setDrafts(prev => [...prev, { itemName: itemName.trim(), price }]);
        setItemName('');
        setPrice('');
    };

    const submit = async () => {
        if (!current || !effectiveMember) return;
        Keyboard.dismiss();

        const now = new Date();
        const isCurrentMonth = current.year === now.getFullYear() && current.month === now.getMonth() + 1;

        const entryDate = editingItem
            ? editingItem.date
            : isCurrentMonth
                ? format(now, 'yyyy-MM-dd')
                : format(new Date(current.year, current.month - 1, 1), 'yyyy-MM-dd');

        try {
            if (editingItem) {
                if (!itemName.trim() || !price || Number(price) <= 0) {
                    return Alert.alert('Missing info', 'Fill in item and price.');
                }
                await api.updateBazar(editingItem.id, {
                    monthId: current.id,
                    memberId: effectiveMember,
                    date: entryDate,
                    itemName: itemName.trim(),
                    price: Number(price),
                });
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } else {
                const toSave: DraftItem[] = [...drafts];
                if (itemName.trim() && price && Number(price) > 0) {
                    toSave.push({ itemName: itemName.trim(), price });
                }
                if (toSave.length === 0) {
                    return Alert.alert('Missing info', 'Add at least one item and price.');
                }

                for (const d of toSave) {
                    await api.addBazar({
                        monthId: current.id,
                        memberId: effectiveMember,
                        date: entryDate,
                        itemName: d.itemName,
                        price: Number(d.price),
                    });
                }
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }

            await qc.invalidateQueries({ queryKey: ['bazar', current.id] });
            await qc.invalidateQueries({ queryKey: ['summary', current.id] });
            setAddOpen(false);
        } catch (e: any) {
            Alert.alert('Failed', e?.response?.data?.message || e.message || 'Could not save bazar');
        }
    };

    const remove = (id: string) => {
        if (!canEditBazar || locked) return;
        Alert.alert('Delete item?', 'This action cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive',
                onPress: async () => {
                    try {
                        await api.deleteBazar(id);
                        await qc.invalidateQueries({ queryKey: ['bazar', current?.id] });
                        await qc.invalidateQueries({ queryKey: ['summary', current?.id] });
                    } catch (e: any) {
                        Alert.alert('Failed', e?.response?.data?.message || 'Delete failed');
                    }
                }
            },
        ]);
    };

    const activeMemberName = members.data?.find(m => m.id === activeMemberId)?.name || 'You';
    const sheetMaxHeight = Math.max(260, windowHeight - keyboardHeight - insets.top - 24);

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={styles.header}>
                {/* TITLE + MONTH FILTER BUTTON */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm }}>
                    <Text style={styles.title}>Bazar</Text>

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
                                        <View style={{
                                            width: 24, height: 24, borderRadius: 12,
                                            backgroundColor: active ? '#fff' : colors.primary,
                                            alignItems: 'center', justifyContent: 'center'
                                        }}>
                                            <Text style={{ color: active ? colors.primary : '#fff', fontWeight: '800', fontSize: 11 }}>
                                                {m.name.charAt(0).toUpperCase()}
                                            </Text>
                                        </View>
                                        <Text style={{ color: active ? '#fff' : colors.text, marginLeft: 6, fontWeight: '600', fontSize: font.size.xs }}>
                                            {m.name}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                    </View>
                )}

                {/* SUMMARY CARDS (Meal Cost removed; only Bazar + Need to Pay / Will Receive) */}
                <View style={styles.statsRow}>
                    <View style={styles.statCard}>
                        <View style={[styles.statIconBox, { backgroundColor: colors.warningSoft }]}>
                            <Ionicons name="cart-outline" size={15} color={colors.warning} />
                        </View>
                        <Text style={styles.statLabel} numberOfLines={1}>{activeMemberName} Bazar</Text>
                        <Text style={styles.statValue} numberOfLines={1}>{taka(totalMemberBazar)}</Text>
                    </View>

                    <View style={styles.statCard}>
                        <View style={[styles.statIconBox, { backgroundColor: duesIconBg }]}>
                            <Ionicons name="wallet-outline" size={15} color={duesColor} />
                        </View>
                        <Text style={styles.statLabel}>{duesTitle}</Text>
                        <Text style={[styles.statValue, { color: duesColor }]} numberOfLines={1}>
                            {taka(Math.abs(balance))}
                        </Text>
                    </View>
                </View>
            </View>

            <SectionList
                sections={sections}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, paddingBottom: 130 }}
                stickySectionHeadersEnabled={false}
                ListEmptyComponent={
                    <Empty
                        icon="cart-outline"
                        title="No bazar for this month"
                        subtitle={canEditBazar && !locked ? 'Tap + to add purchases.' : 'Nothing recorded.'}
                    />
                }
                renderSectionHeader={({ section: { title, data } }) => {
                    const d = parseISO(title);
                    const isToday = title === format(new Date(), 'yyyy-MM-dd');
                    const sectionTotal = data.reduce((a, b) => a + b.price, 0);
                    return (
                        <View style={styles.sectionHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <Ionicons name="calendar-outline" size={14} color={colors.primary} />
                                <Text style={styles.sectionDate}>
                                    {isToday ? 'Today, ' : ''}{format(d, 'dd MMM yyyy (EEE)')}
                                </Text>
                            </View>
                            <Text style={styles.sectionTotal}>{takaShort(sectionTotal)}</Text>
                        </View>
                    );
                }}
                renderItem={({ item }) => {
                    const mem = members.data?.find(x => x.id === item.memberId);
                    return (
                        <Card style={styles.itemCard}>
                            <View style={{ flex: 1 }}>
                                <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.md }}>
                                    {item.itemName}
                                </Text>
                                <Text style={{ color: colors.textDim, fontSize: font.size.xs, marginTop: 2 }}>
                                    {mem?.name ?? '—'} • {format(parseISO(item.date), 'dd/MM/yyyy')}
                                </Text>
                            </View>

                            <Text style={{ color: colors.warning, fontWeight: '800', fontSize: font.size.md, marginRight: 8 }}>
                                {takaShort(item.price)}
                            </Text>

                            {canEditBazar && !locked && (
                                <>
                                    <Pressable onPress={() => openEditModal(item)} hitSlop={8} style={styles.editIconBtn}>
                                        <MaterialCommunityIcons name="square-edit-outline" size={19} color={colors.primary} />
                                    </Pressable>
                                    <Pressable onPress={() => remove(item.id)} hitSlop={8} style={{ padding: 6 }}>
                                        <Ionicons name="trash-outline" size={17} color={colors.danger} />
                                    </Pressable>
                                </>
                            )}
                        </Card>
                    );
                }}
            />

            {canEditBazar && !locked && (
                <Pressable onPress={openAddModal} style={styles.fab}>
                    <Ionicons name="add" size={28} color="#fff" />
                </Pressable>
            )}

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

            {/* ADD / EDIT MODAL */}
            <Modal visible={addOpen} animationType="slide" transparent statusBarTranslucent onRequestClose={closeModal}>
                <View style={styles.modalRoot}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={closeModal} />
                    <View style={[styles.sheetWrapper, { marginBottom: keyboardHeight }]}>
                        <View style={[styles.modalSheet, { maxHeight: sheetMaxHeight }]}>
                            <View style={styles.handle} />
                            <View style={styles.modalHeaderRow}>
                                <Pressable onPress={closeModal} hitSlop={12} style={styles.closeBtn}>
                                    <Ionicons name="close" size={20} color={colors.text} />
                                </Pressable>
                                <Text style={styles.modalTitle}>
                                    {editingItem ? 'Edit bazar item' : 'New bazar items'}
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
                                <Input label="Item" value={itemName} onChangeText={setItemName} placeholder="e.g. Rice 25kg" />
                                <Input label="Price (৳)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0.00" />

                                <Text style={{ color: colors.textMuted, fontSize: font.size.sm, fontWeight: '600', marginBottom: space.sm }}>
                                    Member
                                </Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.lg }}>
                                    {members.data?.map((mm) => {
                                        const active = mm.id === effectiveMember;
                                        return (
                                            <Pressable
                                                key={mm.id}
                                                onPress={() => setMemberId(mm.id)}
                                                style={[styles.modalChip, active && styles.modalChipActive]}
                                            >
                                                <Text style={{ color: active ? '#fff' : colors.text, fontWeight: '600', fontSize: font.size.sm }}>
                                                    {mm.name}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>

                                {!editingItem && drafts.length > 0 && (
                                    <View style={{ marginBottom: space.md }}>
                                        <Text style={{ color: colors.textMuted, fontSize: font.size.xs, fontWeight: '700', marginBottom: 6 }}>
                                            READY TO SAVE ({drafts.length})
                                        </Text>
                                        {drafts.map((d, idx) => (
                                            <View key={idx} style={styles.draftRow}>
                                                <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }}>{d.itemName}</Text>
                                                <Text style={{ color: colors.warning, fontWeight: '700', marginRight: 8 }}>{takaShort(Number(d.price))}</Text>
                                                <Pressable onPress={() => setDrafts(prev => prev.filter((_, i) => i !== idx))}>
                                                    <Ionicons name="close-circle" size={18} color={colors.danger} />
                                                </Pressable>
                                            </View>
                                        ))}
                                    </View>
                                )}

                                {!editingItem && (
                                    <Button label="+ Add another item" variant="ghost" small onPress={addDraftToList} style={{ marginBottom: space.md }} />
                                )}

                                <Button
                                    label={editingItem ? 'Save changes' : drafts.length > 0 ? `Save ${drafts.length + (itemName.trim() && price ? 1 : 0)} items` : 'Add purchase'}
                                    onPress={() => void submit()}
                                    icon="checkmark"
                                />
                            </ScrollView>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

export default BazarScreen;

const styles = StyleSheet.create({
    header: {
        paddingHorizontal: space.lg,
        paddingTop: space.lg,
        paddingBottom: space.xs,
    },
    title: {
        color: colors.text,
        fontSize: font.size.xxl,
        fontWeight: '800',
    },
    monthPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 6,
    },
    monthPillText: {
        color: colors.primary,
        fontWeight: '700',
        fontSize: font.size.xs,
    },
    chipRow: { marginBottom: space.md },
    memberChip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    memberChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    statsRow: {
        flexDirection: 'row',
        gap: space.sm,
        marginBottom: space.sm,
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
        width: 26,
        height: 26,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 5,
    },
    statLabel: {
        color: colors.textMuted,
        fontSize: 10,
        fontWeight: '600',
        marginBottom: 2,
    },
    statValue: {
        color: colors.text,
        fontSize: font.size.sm,
        fontWeight: '800',
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.cardAlt,
        paddingHorizontal: space.md,
        paddingVertical: 8,
        borderRadius: radius.md,
        marginBottom: space.sm,
        marginTop: space.sm,
        borderWidth: 1,
        borderColor: colors.border,
    },
    sectionDate: {
        color: colors.text,
        fontSize: font.size.xs,
        fontWeight: '700',
        marginLeft: 6,
    },
    sectionTotal: {
        color: colors.warning,
        fontSize: font.size.xs,
        fontWeight: '800',
    },
    itemCard: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: space.sm,
        paddingVertical: space.md,
        paddingHorizontal: space.md,
    },
    editIconBtn: { padding: 6 },
    fab: {
        position: 'absolute',
        right: 20,
        bottom: 24,
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        ...shadow.glow,
    },
    modalRoot: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.65)',
        justifyContent: 'flex-end',
    },
    sheetWrapper: { width: '100%' },
    modalSheet: {
        backgroundColor: colors.card,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingHorizontal: space.xl,
        paddingTop: space.sm,
        paddingBottom: space.xs,
        borderTopWidth: 1,
        borderColor: colors.border,
        flexShrink: 1,
    },
    modalHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: space.sm,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        marginRight: space.md,
    },
    modalTitle: {
        color: colors.text,
        fontSize: font.size.xl,
        fontWeight: '800',
        flex: 1,
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.border,
        alignSelf: 'center',
        marginBottom: space.sm,
    },
    modalChip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: colors.cardAlt,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    draftRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.bg,
        borderRadius: radius.md,
        paddingHorizontal: space.md,
        paddingVertical: 10,
        marginBottom: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    pickerBg: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.65)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    pickerSheet: {
        width: '88%',
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        padding: space.lg,
        borderWidth: 1,
        borderColor: colors.border,
    },
    pickerTitle: {
        color: colors.text,
        fontSize: font.size.lg,
        fontWeight: '800',
        marginBottom: space.md,
    },
    monthOption: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: space.md,
        borderRadius: radius.md,
        marginBottom: 6,
    },
    monthOptionActive: {
        backgroundColor: colors.primarySoft,
        borderWidth: 1,
        borderColor: colors.primary,
    },
    monthOptionText: {
        color: colors.text,
        fontSize: font.size.sm,
        fontWeight: '600',
    },
});
