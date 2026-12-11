import React, { useState } from 'react';
import { Alert, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Button, Card, Empty, Input } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, space } from '@/theme';
import { taka } from '@/utils/format';
import { SplitType } from '@/types';

const splitLabel: Record<SplitType, string> = {
    EQUAL: 'Equal split',
    FIXED: 'Fixed per person',
    CUSTOM: 'Custom amount',
};

const UtilitiesScreen: React.FC = () => {
    const nav = useNavigation();
    const qc = useQueryClient();
    const months = useQuery({ queryKey: ['months'], queryFn: api.months });
    const current = months.data?.[0];
    const items = useQuery({
        queryKey: ['utilities', current?.id],
        queryFn: () => api.utilities(current!.id),
        enabled: !!current,
    });

    const [open, setOpen] = useState(false);
    const [name, setName] = useState('');
    const [amount, setAmount] = useState('');
    const [split, setSplit] = useState<SplitType>('EQUAL');

    const total = items.data?.reduce((a, x) => a + x.amount, 0) ?? 0;

    const submit = async () => {
        if (!name.trim() || !amount || !current) return Alert.alert('Missing info', 'Fill in name and amount.');
        await api.addUtility({
            monthId: current.id,
            name: name.trim(),
            amount: Number(amount),
            splitType: split,
            fixedPerPerson: split === 'FIXED' ? Number(amount) : undefined,
        });
        await qc.invalidateQueries({queryKey: ['utilities', current.id]});
        await qc.invalidateQueries({ queryKey: ['summary', current.id] });
        setOpen(false); setName(''); setAmount(''); setSplit('EQUAL');
    };

    const remove = async (id: string) => {
        Alert.alert('Delete?', '', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: async () => {
                    await api.deleteUtility(id);
                    await qc.invalidateQueries({ queryKey: ['utilities', current?.id] });
                    await qc.invalidateQueries({ queryKey: ['summary', current?.id] });
                } },
        ]);
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={styles.header}>
                <Pressable onPress={() => nav.goBack()} style={styles.back}>
                    <Ionicons name="chevron-back" size={22} color={colors.text} />
                </Pressable>
                <Text style={styles.title}>Utilities</Text>
                <Pressable onPress={() => setOpen(true)} style={styles.back}>
                    <Ionicons name="add" size={22} color={colors.primary} />
                </Pressable>
            </View>

            <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
                <Card>
                    <Text style={{ color: colors.textMuted, fontSize: font.size.sm }}>Total this month</Text>
                    <Text style={{ color: colors.text, fontSize: font.size.xxl, fontWeight: '800', marginTop: 4 }}>{taka(total)}</Text>
                </Card>
            </View>

            <FlatList
                data={items.data}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: space.lg, paddingTop: 0 }}
                ListEmptyComponent={<Empty icon="flash-outline" title="No utilities yet" subtitle="Add gas, waste, net, and other shared bills." />}
                renderItem={({ item }) => (
                    <Card style={styles.item}>
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.md }}>{item.name}</Text>
                            <Text style={{ color: colors.textDim, fontSize: font.size.xs, marginTop: 2 }}>{splitLabel[item.splitType]}</Text>
                        </View>
                        <Text style={{ color: colors.success, fontWeight: '800', fontSize: font.size.md }}>{taka(item.amount)}</Text>
                        <Pressable onPress={() => remove(item.id)} style={{ padding: 8 }}>
                            <Ionicons name="trash-outline" size={16} color={colors.danger} />
                        </Pressable>
                    </Card>
                )}
            />

            <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
                <View style={styles.modalBg}>
                    <View style={styles.modalSheet}>
                        <View style={styles.handle} />
                        <Text style={{ color: colors.text, fontSize: font.size.xl, fontWeight: '800', marginBottom: space.lg }}>New utility</Text>
                        <Input label="Name" value={name} onChangeText={setName} placeholder="e.g. Gas bill" />
                        <Input label="Amount (৳)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />
                        <Text style={{ color: colors.textMuted, fontSize: font.size.sm, fontWeight: '600', marginBottom: space.sm }}>Split rule</Text>
                        <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
                            {(['EQUAL', 'FIXED', 'CUSTOM'] as SplitType[]).map((s) => (
                                <Pressable key={s} onPress={() => setSplit(s)} style={[styles.chip, split === s && styles.chipActive]}>
                                    <Text style={{ color: split === s ? '#fff' : colors.text, fontWeight: '600', fontSize: font.size.sm }}>{splitLabel[s]}</Text>
                                </Pressable>
                            ))}
                        </View>
                        <Button label="Add utility" onPress={submit} />
                        <Pressable onPress={() => setOpen(false)} style={{ alignItems: 'center', marginTop: space.md }}>
                            <Text style={{ color: colors.textMuted }}>Cancel</Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

export default UtilitiesScreen;

const styles = StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', padding: space.lg },
    back: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
    title: { flex: 1, color: colors.text, fontSize: font.size.xl, fontWeight: '800', textAlign: 'center' },
    item: { flexDirection: 'row', alignItems: 'center', marginBottom: space.sm },
    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    modalSheet: { backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.xxl, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.border },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: space.lg },
    chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
});
