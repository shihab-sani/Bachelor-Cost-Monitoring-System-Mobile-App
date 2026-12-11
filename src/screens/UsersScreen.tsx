import React, { useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Button, Card, Input, Pill } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, space } from '@/theme';
import { AccessLevel, Permission, User } from '@/types';

const PERMISSIONS: Permission[] = ['MEAL_EDIT', 'BAZAR_EDIT', 'UTILITY_EDIT', 'MONTH_CLOSE', 'EXPORT', 'VIEW_USER_ACTIVITY'];
const LEVELS: AccessLevel[] = ['FULL', 'CUSTOM', 'READ_ONLY'];

const UsersScreen: React.FC = () => {
    const nav = useNavigation();
    const qc = useQueryClient();
    const { data } = useQuery({ queryKey: ['users'], queryFn: api.users });

    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('changeme123');
    const [level, setLevel] = useState<AccessLevel>('FULL');
    const [perms, setPerms] = useState<Permission[]>([]);
    const [edit, setEdit] = useState<User | null>(null);

    const create = async () => {
        if (!name.trim() || !email.trim()) return Alert.alert('Missing info', 'Name and email required.');
        try {
            await api.createUser({ name: name.trim(), email: email.trim(), password, accessLevel: level, permissions: perms });
            await qc.invalidateQueries({queryKey: ['users']});
            setCreating(false);
            setName(''); setEmail(''); setPassword('changeme123'); setLevel('FULL'); setPerms([]);
        } catch (e: any) { Alert.alert('Failed', e.message); }
    };

    const saveAccess = async () => {
        if (!edit) return;
        await api.updateUserAccess(edit.id, edit.accessLevel, edit.permissions);
        await qc.invalidateQueries({ queryKey: ['users'] });
        setEdit(null);
    };

    const remove = (u: User) => {
        if (u.role === 'ADMIN') return;
        Alert.alert('Delete user?', `${u.name} will lose access.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: async () => {
                    await api.deleteUser(u.id);
                    await qc.invalidateQueries({ queryKey: ['users'] });
                } },
        ]);
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={styles.header}>
                <Ionicons onPress={() => nav.goBack()} name="chevron-back" size={22} color={colors.text} style={styles.backBtn} />
                <Text style={styles.title}>Users</Text>
                <Pressable onPress={() => setCreating(true)} style={styles.backBtn}>
                    <Ionicons name="add" size={22} color={colors.primary} />
                </Pressable>
            </View>

            <FlatList
                data={data}
                keyExtractor={(u) => u.id}
                contentContainerStyle={{ padding: space.lg }}
                renderItem={({ item }) => (
                    <Card style={styles.userCard}>
                        <Avatar name={item.name} size={44} color={item.role === 'ADMIN' ? colors.warning : colors.primary} />
                        <View style={{ flex: 1, marginLeft: 12 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.md }}>{item.name}</Text>
                                {item.role === 'ADMIN' && <Pill label="Admin" tone="warning" />}
                            </View>
                            <Text style={{ color: colors.textDim, fontSize: font.size.xs, marginTop: 2 }}>{item.email}</Text>
                            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                                <Pill label={item.accessLevel.replace('_', ' ')} tone="info" />
                                {item.permissions.length > 0 && <Pill label={`${item.permissions.length} custom`} />}
                            </View>
                        </View>
                        <Pressable onPress={() => setEdit(item)} style={{ padding: 8 }}>
                            <Ionicons name="ellipsis-vertical" size={18} color={colors.textMuted} />
                        </Pressable>
                    </Card>
                )}
            />

            {/* Create */}
            <Modal visible={creating} animationType="slide" transparent onRequestClose={() => setCreating(false)}>
                <View style={styles.modalBg}>
                    <ScrollView style={styles.modalSheet} contentContainerStyle={{ paddingBottom: space.xxl }}>
                        <View style={styles.handle} />
                        <Text style={styles.modalTitle}>New user</Text>
                        <Input label="Name" value={name} onChangeText={setName} placeholder="Full name" />
                        <Input label="Email" value={email} onChangeText={setEmail} placeholder="email@example.com" autoCapitalize="none" keyboardType="email-address" />
                        <Input label="Temporary password" value={password} onChangeText={setPassword} />
                        <LevelPicker value={level} onChange={setLevel} permissions={perms} onPermsChange={setPerms} />
                        <Button label="Create user" onPress={create} />
                        <Pressable onPress={() => setCreating(false)} style={{ alignItems: 'center', marginTop: space.md }}>
                            <Text style={{ color: colors.textMuted }}>Cancel</Text>
                        </Pressable>
                    </ScrollView>
                </View>
            </Modal>

            {/* Edit */}
            <Modal visible={!!edit} animationType="slide" transparent onRequestClose={() => setEdit(null)}>
                <View style={styles.modalBg}>
                    <ScrollView style={styles.modalSheet} contentContainerStyle={{ paddingBottom: space.xxl }}>
                        <View style={styles.handle} />
                        <Text style={styles.modalTitle}>Edit access</Text>
                        {edit && (
                            <>
                                <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.lg, marginBottom: space.lg }}>{edit.name}</Text>
                                <LevelPicker
                                    value={edit.accessLevel}
                                    onChange={(v) => setEdit({ ...edit, accessLevel: v })}
                                    permissions={edit.permissions}
                                    onPermsChange={(v) => setEdit({ ...edit, permissions: v })}
                                />
                                <Button label="Save access" onPress={saveAccess} />
                                {edit.role !== 'ADMIN' && (
                                    <Button label="Delete user" variant="danger" icon="trash-outline" onPress={() => { setEdit(null); remove(edit); }} style={{ marginTop: space.md }} />
                                )}
                                <Pressable onPress={() => setEdit(null)} style={{ alignItems: 'center', marginTop: space.md }}>
                                    <Text style={{ color: colors.textMuted }}>Cancel</Text>
                                </Pressable>
                            </>
                        )}
                    </ScrollView>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

const LevelPicker: React.FC<{
    value: AccessLevel;
    onChange: (v: AccessLevel) => void;
    permissions: Permission[];
    onPermsChange: (v: Permission[]) => void;
}> = ({ value, onChange, permissions, onPermsChange }) => (
    <>
        <Text style={{ color: colors.textMuted, fontSize: font.size.sm, fontWeight: '600', marginBottom: space.sm }}>Access level</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
            {LEVELS.map((l) => (
                <Pressable key={l} onPress={() => onChange(l)} style={[styles.chip, value === l && styles.chipActive]}>
                    <Text style={{ color: value === l ? '#fff' : colors.text, fontWeight: '600', fontSize: font.size.xs }}>{l.replace('_', ' ')}</Text>
                </Pressable>
            ))}
        </View>
        {value === 'CUSTOM' && (
            <View style={{ marginBottom: space.lg }}>
                <Text style={{ color: colors.textMuted, fontSize: font.size.sm, fontWeight: '600', marginBottom: space.sm }}>Permissions</Text>
                {PERMISSIONS.map((p) => (
                    <View key={p} style={styles.permRow}>
                        <Text style={{ color: colors.text, fontSize: font.size.sm }}>{p.replace(/_/g, ' ')}</Text>
                        <Switch
                            value={permissions.includes(p)}
                            onValueChange={(on) =>
                                onPermsChange(on ? [...permissions, p] : permissions.filter((x) => x !== p))
                            }
                            trackColor={{ false: colors.cardAlt, true: colors.primary }}
                            thumbColor="#fff"
                        />
                    </View>
                ))}
            </View>
        )}
    </>
);

export default UsersScreen;

const styles = StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', padding: space.lg },
    backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
    title: { flex: 1, color: colors.text, fontSize: font.size.xl, fontWeight: '800', textAlign: 'center' },
    userCard: { flexDirection: 'row', alignItems: 'center', marginBottom: space.sm },
    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    modalSheet: { backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.xxl, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.border, maxHeight: '90%' },
    modalTitle: { color: colors.text, fontSize: font.size.xl, fontWeight: '800', marginBottom: space.lg },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: space.lg },
    chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    permRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
});
