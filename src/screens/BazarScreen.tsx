import React, { useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Button, Card, Empty, Input } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, space } from '@/theme';
import { useAuth } from '@/store/auth';
import { taka, takaShort } from '@/utils/format';

const BazarScreen: React.FC = () => {
    const qc = useQueryClient();
    const { user } = useAuth();
    const months = useQuery({ queryKey: ['months'], queryFn: api.months });
    const current = months.data?.[0];
    const members = useQuery({ queryKey: ['members'], queryFn: api.members });
    const items = useQuery({
        queryKey: ['bazar', current?.id],
        queryFn: () => api.bazar(current!.id),
        enabled: !!current,
    });

    const [open, setOpen] = useState(false);
    const [itemName, setItemName] = useState('');
    const [price, setPrice] = useState('');
    const [memberId, setMemberId] = useState<string | undefined>();

    const me = members.data?.find((m) => m.name === user?.name?.split(' ')[0]) ?? members.data?.[0];
    const effectiveMember = memberId ?? me?.id;

    const total = items.data?.reduce((a, x) => a + x.price, 0) ?? 0;

    const submit = async () => {
        if (!itemName.trim() || !price || !effectiveMember || !current) {
            return Alert.alert('Missing info', 'Fill in item, price, and member.');
        }
        try {
            await api.addBazar({
                monthId: current.id,
                memberId: effectiveMember,
                itemName: itemName.trim(),
                price: Number(price),
                date: format(new Date(), 'yyyy-MM-dd'),
            });
            await qc.invalidateQueries({queryKey: ['bazar', current.id]});
            await qc.invalidateQueries({ queryKey: ['summary', current.id] });
            setOpen(false);
            setItemName(''); setPrice('');
        } catch (e: any) { Alert.alert('Failed', e.message); }
    };

    const remove = async (id: string) => {
        Alert.alert('Delete item?', '', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive',
                onPress: async () => {
                    await api.deleteBazar(id);
                    await qc.invalidateQueries({ queryKey: ['bazar', current?.id] });
                    await qc.invalidateQueries({ queryKey: ['summary', current?.id] });
                },
            },
        ]);
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={styles.header}>
                <Text style={styles.title}>Bazar</Text>
                <View style={styles.totalBox}>
                    <Ionicons name="cart-outline" size={16} color={colors.primary} />
                    <Text style={{ color: colors.textMuted, marginLeft: 6, fontSize: font.size.sm }}>
                        Total this month: <Text style={{ color: colors.text, fontWeight: '800' }}>{taka(total)}</Text>
                    </Text>
                </View>
            </View>

            <FlatList
                data={items.data}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: space.lg, paddingTop: space.md, paddingBottom: 120 }}
                ListEmptyComponent={<Empty icon="cart-outline" title="No bazar yet" subtitle="Tap the + button to add your first purchase." />}
                renderItem={({ item }) => {
                    const mem = members.data?.find((x) => x.id === item.memberId);
                    return (
                        <Card style={styles.item}>
                            <View style={{ flex: 1 }}>
                                <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.md }}>{item.itemName}</Text>
                                <Text style={{ color: colors.textDim, fontSize: font.size.xs, marginTop: 2 }}>
                                    {mem?.name ?? '—'} • {new Date(item.date).toLocaleDateString()}
                                </Text>
                            </View>
                            <Text style={{ color: colors.warning, fontWeight: '800', fontSize: font.size.md }}>{takaShort(item.price)}</Text>
                            <Pressable onPress={() => remove(item.id)} style={{ padding: 8, marginLeft: 4 }}>
                                <Ionicons name="trash-outline" size={16} color={colors.danger} />
                            </Pressable>
                        </Card>
                    );
                }}
            />

            <Pressable onPress={() => setOpen(true)} style={styles.fab}>
                <Ionicons name="add" size={28} color="#fff" />
            </Pressable>

            <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBg}>
                    <View style={styles.modalSheet}>
                        <View style={styles.handle} />
                        <Text style={{ color: colors.text, fontSize: font.size.xl, fontWeight: '800', marginBottom: space.lg }}>
                            New bazar item
                        </Text>
                        <Input label="Item" value={itemName} onChangeText={setItemName} placeholder="e.g. Rice 25kg" />
                        <Input label="Price (৳)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0.00" />
                        <Text style={{ color: colors.textMuted, fontSize: font.size.sm, fontWeight: '600', marginBottom: space.sm }}>Member</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.lg }}>
                            {members.data?.map((mm) => {
                                const active = mm.id === effectiveMember;
                                return (
                                    <Pressable
                                        key={mm.id}
                                        onPress={() => setMemberId(mm.id)}
                                        style={[styles.chip, active && styles.chipActive]}
                                    >
                                        <Text style={{ color: active ? '#fff' : colors.text, fontWeight: '600', fontSize: font.size.sm }}>{mm.name}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                        <Button label="Add purchase" onPress={submit} icon="checkmark" />
                        <Pressable onPress={() => setOpen(false)} style={{ alignItems: 'center', marginTop: space.md }}>
                            <Text style={{ color: colors.textMuted }}>Cancel</Text>
                        </Pressable>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
};

export default BazarScreen;

const styles = StyleSheet.create({
    header: { paddingHorizontal: space.lg, paddingTop: space.lg },
    title: { color: colors.text, fontSize: font.size.xxl, fontWeight: '800' },
    totalBox: { flexDirection: 'row', alignItems: 'center', marginTop: space.sm },
    item: { flexDirection: 'row', alignItems: 'center', marginBottom: space.sm },
    fab: { position: 'absolute', right: 20, bottom: 24, width: 60, height: 60, borderRadius: 30, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', shadowColor: colors.primary, shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    modalSheet: { backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.xxl, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.border },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: space.lg },
    chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
});
