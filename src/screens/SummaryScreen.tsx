import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Card, Empty, Pill } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, gradients, radius, space } from '@/theme';
import { taka, monthName } from '@/utils/format';

const SummaryScreen: React.FC = () => {
    const qc = useQueryClient();
    const months = useQuery({ queryKey: ['months'], queryFn: api.months });
    const current = months.data?.[0];
    const summary = useQuery({
        queryKey: ['summary', current?.id],
        queryFn: () => api.summary(current!.id),
        enabled: !!current,
    });

    const [mode, setMode] = useState<'all' | 'pays' | 'receives'>('all');
    const list = (summary.data?.members ?? []).filter((m) =>
        mode === 'all' ? true : mode === 'pays' ? m.payable > 0 : m.payable < 0,
    );

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={{ padding: space.lg }}>
                <Text style={styles.title}>Summary</Text>
                {current && (
                    <Text style={{ color: colors.textMuted, fontSize: font.size.sm, marginTop: 4 }}>
                        {monthName(current.year, current.month)}
                    </Text>
                )}

                <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
                    <LinearGradient colors={gradients.primary} style={styles.hero}>
                        <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: font.size.xs, fontWeight: '600' }}>PER MEAL</Text>
                        <Text style={{ color: '#fff', fontSize: font.size.xxl, fontWeight: '800', marginTop: 2 }}>
                            {summary.data ? taka(summary.data.perMealRate) : '—'}
                        </Text>
                    </LinearGradient>
                    <View style={{ flex: 1, justifyContent: 'space-between' }}>
                        <Card style={{ padding: space.md }}>
                            <Text style={{ color: colors.textMuted, fontSize: font.size.xs }}>Total meals</Text>
                            <Text style={{ color: colors.text, fontWeight: '800', fontSize: font.size.lg }}>{summary.data?.totalMeals ?? 0}</Text>
                        </Card>
                        <Card style={{ padding: space.md, marginTop: space.sm }}>
                            <Text style={{ color: colors.textMuted, fontSize: font.size.xs }}>Total bazar</Text>
                            <Text style={{ color: colors.text, fontWeight: '800', fontSize: font.size.lg }}>{summary.data ? taka(summary.data.totalBazar) : '—'}</Text>
                        </Card>
                    </View>
                </View>

                <View style={styles.segment}>
                    {(['all', 'pays', 'receives'] as const).map((s) => (
                        <Pressable key={s} onPress={() => setMode(s)} style={[styles.segItem, mode === s && styles.segActive]}>
                            <Text style={{ color: mode === s ? '#fff' : colors.textMuted, fontWeight: '700', fontSize: font.size.sm }}>
                                {s === 'all' ? 'All' : s === 'pays' ? 'Pays' : 'Receives'}
                            </Text>
                        </Pressable>
                    ))}
                </View>
            </View>

            <FlatList
                data={list}
                keyExtractor={(item) => item.memberId}
                contentContainerStyle={{ padding: space.lg, paddingTop: 0, paddingBottom: 80 }}
                refreshControl={<RefreshControl refreshing={summary.isFetching} onRefresh={() => qc.invalidateQueries()} tintColor={colors.primary} />}
                ListEmptyComponent={<Empty icon="people-outline" title="Nothing here" />}
                renderItem={({ item }) => {
                    const owes = item.payable > 0;
                    return (
                        <Card style={{ marginBottom: space.md }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                <View style={{ flex: 1 }}>
                                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: font.size.md }}>{item.memberName}</Text>
                                    <Text style={{ color: colors.textDim, fontSize: font.size.xs, marginTop: 2 }}>
                                        {item.meals} meals • bazar {taka(item.bazar)}
                                    </Text>
                                </View>
                                <View style={{ alignItems: 'flex-end' }}>
                                    <Pill label={owes ? 'Pays' : 'Receives'} tone={owes ? 'danger' : 'success'} />
                                    <Text style={{ color: owes ? colors.danger : colors.success, fontWeight: '800', fontSize: font.size.lg, marginTop: 6 }}>
                                        {taka(Math.abs(item.payable))}
                                    </Text>
                                </View>
                            </View>
                            <View style={styles.divider} />
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                <Cell label="Meal cost" value={taka(item.mealCost)} />
                                <Cell label="Remaining" value={taka(item.remaining)} />
                                <Cell label="Utility" value={taka(item.utilityShare)} />
                            </View>
                        </Card>
                    );
                }}
            />
        </SafeAreaView>
    );
};

const Cell: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <View style={{ flex: 1 }}>
        <Text style={{ color: colors.textDim, fontSize: font.size.xs }}>{label}</Text>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.sm, marginTop: 2 }}>{value}</Text>
    </View>
);

export default SummaryScreen;

const styles = StyleSheet.create({
    title: { color: colors.text, fontSize: font.size.xxl, fontWeight: '800' },
    hero: { flex: 1, borderRadius: radius.lg, padding: space.lg, justifyContent: 'center' },
    segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, padding: 4, marginTop: space.lg },
    segItem: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: radius.sm },
    segActive: { backgroundColor: colors.primary },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: space.md },
});
