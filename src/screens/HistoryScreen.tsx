import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Card, Empty, Pill } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, space } from '@/theme';
import { relative } from '@/utils/format';

const HistoryScreen: React.FC = () => {
    const nav = useNavigation();
    const { data } = useQuery({ queryKey: ['audit'], queryFn: api.audit });

    const icon = (a: string) => a === 'LOGIN' ? 'log-in-outline' : a === 'CREATE' ? 'add-circle-outline' : a === 'DELETE' ? 'trash-outline' : 'pencil-outline';
    const tone = (a: string) => a === 'LOGIN' ? colors.info : a === 'CREATE' ? colors.success : a === 'DELETE' ? colors.danger : colors.warning;

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={styles.header}>
                <Ionicons onPress={() => nav.goBack()} name="chevron-back" size={22} color={colors.text} style={styles.backBtn} />
                <Text style={styles.title}>History</Text>
                <View style={{ width: 40 }} />
            </View>
            <FlatList
                data={data}
                keyExtractor={(a) => a.id}
                contentContainerStyle={{ padding: space.lg }}
                ListEmptyComponent={<Empty icon="time-outline" title="No activity yet" />}
                renderItem={({ item }) => (
                    <Card style={styles.item}>
                        <View style={[styles.iconWrap, { backgroundColor: tone(item.action) + '22' }]}>
                            <Ionicons name={icon(item.action) as any} size={18} color={tone(item.action)} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.text, fontSize: font.size.sm, fontWeight: '600' }}>{item.description}</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 8 }}>
                                <Pill label={item.action} tone={item.action === 'CREATE' ? 'success' : item.action === 'DELETE' ? 'danger' : 'info'} />
                                <Text style={{ color: colors.textDim, fontSize: font.size.xs }}>{relative(item.createdAt)}</Text>
                            </View>
                        </View>
                    </Card>
                )}
            />
        </SafeAreaView>
    );
};

export default HistoryScreen;

const styles = StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', padding: space.lg },
    backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.card, textAlign: 'center', lineHeight: 40, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
    title: { flex: 1, color: colors.text, fontSize: font.size.xl, fontWeight: '800', textAlign: 'center' },
    item: { flexDirection: 'row', alignItems: 'center', marginBottom: space.sm, gap: 12 },
    iconWrap: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
