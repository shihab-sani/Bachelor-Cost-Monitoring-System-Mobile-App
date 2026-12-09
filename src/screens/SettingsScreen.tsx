import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Card } from '@/components/ui';
import { useAuth } from '@/store/auth';
import { colors, font, radius, space } from '@/theme';
import { USE_MOCK } from '@/config';

const SettingsScreen: React.FC = () => {
    const nav = useNavigation<any>();
    const { user, logout } = useAuth();

    const confirmLogout = () =>
        Alert.alert('Sign out?', '', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: logout },
        ]);

    const items: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress?: () => void; danger?: boolean }[] = [
        { icon: 'time-outline', label: 'Activity history', onPress: () => nav.navigate('History') },
        { icon: 'flash-outline', label: 'Utilities', onPress: () => nav.navigate('Utilities') },
        ...(user?.role === 'ADMIN' ? [{ icon: 'people-outline' as const, label: 'Manage users', onPress: () => nav.navigate('Users') }] : []),
        { icon: 'log-out-outline', label: 'Sign out', onPress: confirmLogout, danger: true },
    ];

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <ScrollView contentContainerStyle={{ padding: space.lg }}>
                <Text style={{ color: colors.text, fontSize: font.size.xxl, fontWeight: '800', marginBottom: space.lg }}>Profile</Text>

                <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Avatar name={user?.name ?? '?'} size={56} />
                    <View style={{ flex: 1, marginLeft: 14 }}>
                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: font.size.lg }}>{user?.name}</Text>
                        <Text style={{ color: colors.textMuted, fontSize: font.size.sm }}>{user?.email}</Text>
                        <View style={{ flexDirection: 'row', marginTop: 6, gap: 6 }}>
                            <Badge label={user?.role ?? ''} />
                            <Badge label={user?.accessLevel.replace('_', ' ') ?? ''} />
                        </View>
                    </View>
                </Card>

                <Text style={{ color: colors.textMuted, fontSize: font.size.xs, marginTop: space.lg, marginBottom: space.sm, paddingHorizontal: 4 }}>
                    {USE_MOCK ? 'DEMO MODE • Data is local' : 'LIVE • Connected to backend'}
                </Text>

                <Card style={{ padding: 0, marginTop: space.sm }}>
                    {items.map((it, i) => (
                        <Pressable key={it.label} onPress={it.onPress} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                            <View style={[styles.iconWrap, { backgroundColor: it.danger ? colors.dangerSoft : colors.primarySoft }]}>
                                <Ionicons name={it.icon} size={18} color={it.danger ? colors.danger : colors.primary} />
                            </View>
                            <Text style={{ flex: 1, color: it.danger ? colors.danger : colors.text, fontSize: font.size.md, fontWeight: '600' }}>{it.label}</Text>
                            <Ionicons name="chevron-forward" size={18} color={colors.textDim} />
                        </Pressable>
                    ))}
                </Card>

                <Text style={{ color: colors.textDim, fontSize: font.size.xs, textAlign: 'center', marginTop: space.xxl }}>
                    Mess Manager v1.0.0
                </Text>
            </ScrollView>
        </SafeAreaView>
    );
};

const Badge: React.FC<{ label: string }> = ({ label }) => (
    <View style={{ backgroundColor: colors.cardAlt, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
        <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '700' }}>{label}</Text>
    </View>
);

export default SettingsScreen;

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: 12 },
    iconWrap: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
