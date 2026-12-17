import React, { useState, useEffect } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View, Pressable, Modal, TextInput } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { format, addDays, parseISO } from 'date-fns';
import { useNavigation } from '@react-navigation/native';
import { Calendar } from 'react-native-calendars';
import { Button, Card, Section, StatCard } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, gradients, radius, shadow, space } from '@/theme';
import { useAuth } from '@/store/auth';
import { useDateStore } from '@/store/date';
import { taka, relative } from '@/utils/format';
import { MealType } from '@/types';

// Helper: filter & deduplicate meal types for a specific date
const getTypesForDate = (allTypes: MealType[] | undefined, dateStr: string): MealType[] => {
    if (!allTypes) return [];
    const seen = new Set<string>();

    const sorted = [...allTypes].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        const da = a.createdDate || a.createdAt?.substring(0, 10) || '';
        const db = b.createdDate || b.createdAt?.substring(0, 10) || '';
        return db.localeCompare(da);
    });

    return sorted.filter((t) => {
        const created = t.createdDate || (t.createdAt ? t.createdAt.substring(0, 10) : '');
        const deleted = t.deletedAt ? t.deletedAt.substring(0, 10) : null;

        if (created && created > dateStr) return false;
        if (deleted && dateStr >= deleted) return false;

        const key = t.name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);

        return true;
    });
};

// --- DYNAMIC MEAL WIDGET ---
const MealWidget = ({ member, meals, isCurrentUser, isAdmin, onUpdate,
                        onUpdatePreference, isMonthActive, selectedDate, canEditMeals, mealTypes }: any) => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const isFuture = selectedDate > todayStr;
    const isPast = selectedDate < todayStr;

    const todayMeal = meals?.find((m: any) => m.memberId === member.id && m.date === selectedDate)
        || { id: `temp-${member.id}`, memberId: member.id, date: selectedDate, mealCounts: {}, version: 0 };

    const visibleTypes = getTypesForDate(mealTypes, selectedDate);

    const totalMeals = meals?.filter((m: any) => m.memberId === member.id && m.date <= todayStr)
        .reduce((sum: number, m: any) => {
            const dayTypes = getTypesForDate(mealTypes, m.date);
            const dayTotal = dayTypes.reduce(
                (acc, t) => acc + (m.mealCounts?.[t.id] || 0),
                0
            );
            return sum + dayTotal;
        }, 0) || 0;

    const pickVisibleCounts = (raw: Record<string, number> | undefined) => {
        const clean: Record<string, number> = {};
        visibleTypes.forEach((t: MealType) => {
            if (raw && raw[t.id] !== undefined) {
                clean[t.id] = raw[t.id];
            }
        });
        return clean;
    };

    const [pref, setPref] = useState<'DEFAULT' | 'CUSTOM' | 'NONE'>(member.mealPreference || 'NONE');
    const [counts, setCounts] = useState<Record<string, number>>(pickVisibleCounts(todayMeal.mealCounts));

    const canEdit = (isAdmin || isCurrentUser) && canEditMeals && isMonthActive && !isFuture;

    useEffect(() => {
        setPref(member.mealPreference || 'NONE');
    }, [member.id, member.mealPreference]);

    useEffect(() => {
        setCounts(pickVisibleCounts(todayMeal.mealCounts));
    }, [todayMeal.id, selectedDate, visibleTypes.length]);

    useEffect(() => {
        if (isPast || visibleTypes.length === 0) return;

        let initialCounts = pickVisibleCounts(todayMeal.mealCounts);
        let needsSave = false;

        if (pref === 'DEFAULT') {
            visibleTypes.forEach((t: MealType) => {
                if (initialCounts[t.id] === undefined) {
                    initialCounts[t.id] = 1;
                    needsSave = true;
                }
            });
        } else if (pref === 'CUSTOM') {
            const template: Record<string, number> = member.customMealCounts || {};
            visibleTypes.forEach((t: MealType) => {
                if (initialCounts[t.id] === undefined) {
                    const savedVal = template[t.id];
                    initialCounts[t.id] = savedVal !== undefined ? savedVal : 0;
                    if (savedVal !== undefined) needsSave = true;
                }
            });
        }

        setCounts(initialCounts);

        if (needsSave && canEdit) {
            void onUpdate({ ...todayMeal, mealCounts: initialCounts }, member.id);
        }
    }, [todayMeal.id, selectedDate, visibleTypes.length, pref, canEdit, member.customMealCounts]);

    const bump = async (typeId: string, amount: number) => {
        if (!canEdit) return;

        const nextCounts = pickVisibleCounts(counts);
        let currentDbCount = nextCounts[typeId];
        if (currentDbCount === undefined) {
            currentDbCount = pref === 'DEFAULT' ? 1 : 0;
        }
        nextCounts[typeId] = Math.max(0, currentDbCount + amount);

        const total = Object.values(nextCounts).reduce((a, b) => a + b, 0);
        if (pref === 'DEFAULT' && total === 0) return;

        setCounts(nextCounts);
        await onUpdate({ ...todayMeal, mealCounts: nextCounts }, member.id);

        if (pref === 'CUSTOM') {
            await onUpdatePreference(member.id, 'CUSTOM', nextCounts);
        }
    };

    const togglePreference = async (type: 'DEFAULT' | 'CUSTOM') => {
        if (!canEdit) return;

        const newPref: 'DEFAULT' | 'CUSTOM' | 'NONE' = pref === type ? 'NONE' : type;
        const nextCounts = pickVisibleCounts(counts);

        if (newPref === 'DEFAULT') {
            visibleTypes.forEach((t: MealType) => { nextCounts[t.id] = 1; });
        } else if (newPref === 'NONE') {
            visibleTypes.forEach((t: MealType) => { nextCounts[t.id] = 0; });
        }

        setPref(newPref);
        setCounts(nextCounts);
        await onUpdatePreference(member.id, newPref, newPref === 'CUSTOM' ? nextCounts : {});
        await onUpdate({ ...todayMeal, mealCounts: nextCounts }, member.id);
    };

    return (
        <Card style={{ marginBottom: space.md, backgroundColor: isCurrentUser ? colors.cardAlt : colors.card }}>
            {/* Only show member name header for other users (inside modal); hide for yourself */}
            {!isCurrentUser ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.md }}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                        <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 16 }}>{member.name.charAt(0)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontSize: font.size.md, fontWeight: '700' }}>{member.name}</Text>
                        <Text style={{ color: colors.textMuted, fontSize: font.size.xs }}>Total this month: {totalMeals} meals</Text>
                    </View>
                </View>
            ) : (
                <Text style={{ color: colors.textMuted, fontSize: font.size.xs, fontWeight: '600', marginBottom: space.sm }}>
                    Total this month: <Text style={{ color: colors.text, fontWeight: '800' }}>{totalMeals} meals</Text>
                </Text>
            )}

            {visibleTypes.length === 0 ? (
                <View style={{ padding: space.md, backgroundColor: colors.bg, borderRadius: radius.md, alignItems: 'center' }}>
                    <Ionicons name="restaurant-outline" size={22} color={colors.textDim} />
                    <Text style={{ color: colors.warning, fontWeight: '700', marginTop: 6 }}>No meal types configured</Text>
                    <Text style={{ color: colors.textMuted, fontSize: font.size.xs, marginTop: 2, textAlign: 'center' }}>
                        {isAdmin ? 'Tap "Add Meal Types" above to create meal options.' : 'Ask the admin to add meal types.'}
                    </Text>
                </View>
            ) : (
                <>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                        {visibleTypes.map((type: MealType) => {
                            const count = counts[type.id] || 0;
                            return (
                                <View key={type.id} style={[styles.counterBox, { minWidth: '45%', flex: 1 }]}>
                                    <Text style={styles.counterLabel}>{type.name}</Text>
                                    <View style={styles.counterRow}>
                                        <Pressable onPress={() => void bump(type.id, -1)} disabled={!canEdit} style={[styles.counterBtn, !canEdit && { opacity: 0.3 }]}>
                                            <Ionicons name="remove" size={16} color="#fff" />
                                        </Pressable>
                                        <Text style={styles.counterVal}>{count}</Text>
                                        <Pressable onPress={() => void bump(type.id, 1)} disabled={!canEdit} style={[styles.counterBtn, !canEdit && { opacity: 0.3 }]}>
                                            <Ionicons name="add" size={16} color="#fff" />
                                        </Pressable>
                                    </View>
                                </View>
                            );
                        })}
                    </View>

                    {isCurrentUser && (
                        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
                            <Pressable
                                style={[styles.prefBtn, pref === 'DEFAULT' && styles.prefBtnActive, !canEdit && { opacity: 0.45 }]}
                                onPress={() => void togglePreference('DEFAULT')}
                                disabled={!canEdit}
                            >
                                <Ionicons name={pref === 'DEFAULT' ? "checkmark-circle" : "ellipse-outline"} size={18} color={pref === 'DEFAULT' ? '#fff' : colors.textMuted} />
                                <Text style={[styles.prefBtnText, pref === 'DEFAULT' && styles.prefBtnTextActive]}>Default (All 1)</Text>
                            </Pressable>

                            <Pressable
                                style={[styles.prefBtn, pref === 'CUSTOM' && styles.prefBtnActive, !canEdit && { opacity: 0.45 }]}
                                onPress={() => void togglePreference('CUSTOM')}
                                disabled={!canEdit}
                            >
                                <Ionicons name={pref === 'CUSTOM' ? "checkmark-circle" : "ellipse-outline"} size={18} color={pref === 'CUSTOM' ? '#fff' : colors.textMuted} />
                                <Text style={[styles.prefBtnText, pref === 'CUSTOM' && styles.prefBtnTextActive]}>Custom (Save)</Text>
                            </Pressable>
                        </View>
                    )}
                </>
            )}
        </Card>
    );
};

// --- MAIN DASHBOARD ---
const DashboardScreen: React.FC = () => {
    const nav = useNavigation<any>();
    const qc = useQueryClient();
    const { user } = useAuth();

    const isAdmin = user?.role === 'ADMIN';
    const isFull = user?.accessLevel === 'FULL';
    const canEditMeals = isAdmin || isFull || user?.permissions?.includes('MEAL_EDIT');

    const { selectedDate, selectedMonthId, setSelectedDate, setInitialMonth } = useDateStore();
    const [calendarVisible, setCalendarVisible] = useState(false);
    const [pickerVisible, setPickerVisible] = useState(false);
    const [selectedPickerYear, setSelectedPickerYear] = useState(parseISO(selectedDate).getFullYear());

    const [manageMealsVisible, setManageMealsVisible] = useState(false);
    const [newMealTypeName, setNewMealTypeName] = useState('');

    // Personal dues calculation mode
    const [duesWithMeals, setDuesWithMeals] = useState(true);

    const months = useQuery({ queryKey: ['months'], queryFn: api.months });
    const mealTypes = useQuery({
        queryKey: ['mealTypes', true],
        queryFn: () => api.mealTypes(true),
    });

    useEffect(() => {
        if (months.data && months.data.length > 0 && !selectedMonthId) {
            setInitialMonth(months.data[0].id);
        }
    }, [months.data, selectedMonthId]);

    const currentMonth = months.data?.find(m => m.id === selectedMonthId) || months.data?.[0];
    const isMonthActive = currentMonth?.status === 'ACTIVE';

    const activeMealTypes = mealTypes.data?.filter((t: MealType) => t.active) || [];
    const hasMealTypes = activeMealTypes.length > 0;

    // If no meal types exist, force without-meals calculation
    const effectiveDuesWithMeals = hasMealTypes ? duesWithMeals : false;

    const members = useQuery({ queryKey: ['members'], queryFn: api.members });
    const meals = useQuery({ queryKey: ['meals', currentMonth?.id], queryFn: () => api.meals(currentMonth!.id), enabled: !!currentMonth });
    const summary = useQuery({ queryKey: ['summary', currentMonth?.id], queryFn: () => api.summary(currentMonth!.id), enabled: !!currentMonth });
    const audit = useQuery({ queryKey: ['audit-home'], queryFn: api.audit, select: (d) => d.slice(0, 4) });

    const myMember = members.data?.find(m => m.userId === user?.id) || members.data?.[0];
    const otherMembers = members.data?.filter(m => m.id !== myMember?.id) || [];

    const mySummary = summary.data?.members.find((m: any) => m.memberId === myMember?.id);
    const rentShare = mySummary?.houseRentShare ?? summary.data?.houseRentPerPerson ?? 0;
    const utilShare = mySummary?.utilityShare ?? summary.data?.utilityPerPerson ?? 0;

    // Dues amount based on With Meals / Without Meals
    const myDues = effectiveDuesWithMeals
        ? (mySummary?.payable ?? 0)
        : (rentShare + utilShare);

    const duesDirection =
        myDues > 0 ? 'Owe' :
            myDues < 0 ? 'Receive' :
                'Settled';

    const myDuesLabel = hasMealTypes
        ? `Personal dues · ${duesDirection}`
        : `Personal dues · ${duesDirection}`;

    const [modalVisible, setModalVisible] = useState(false);

    const changeDate = (daysToAdd: number) => {
        const newDate = format(addDays(parseISO(selectedDate), daysToAdd), 'yyyy-MM-dd');
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        if (newDate > todayStr) return;

        const targetMonth = months.data?.find(m => m.year === parseInt(newDate.substring(0, 4)) && m.month === parseInt(newDate.substring(5, 7)));
        if (targetMonth) {
            setSelectedDate(newDate, targetMonth.id);
        } else {
            Alert.alert("No History", "There is no data available for this month.");
        }
    };

    const earliestMonth = months.data && months.data.length > 0 ? months.data[months.data.length - 1] : null;
    const minDateStr = earliestMonth ? `${earliestMonth.year}-${String(earliestMonth.month).padStart(2, '0')}-01` : format(new Date(), 'yyyy-MM-dd');
    const maxDateStr = format(new Date(), 'yyyy-MM-dd');

    const onDayPress = (day: any) => {
        const targetMonth = months.data?.find(m => m.year === parseInt(day.dateString.substring(0, 4)) && m.month === parseInt(day.dateString.substring(5, 7)));
        if (targetMonth) {
            setSelectedDate(day.dateString, targetMonth.id);
            setCalendarVisible(false);
        } else {
            Alert.alert("No Data", "No history available for this date.");
        }
    };

    const startYear = earliestMonth ? earliestMonth.year : new Date().getFullYear();
    const endYear = new Date().getFullYear();
    const years = [];
    for (let y = startYear; y <= endYear; y++) years.push(y);

    const monthsList = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const handleSelectMonth = (monthIndex: number) => {
        const targetMonth = months.data?.find(m => m.year === selectedPickerYear && m.month === monthIndex + 1);
        if (!targetMonth) return Alert.alert("No Data", "No history available for this month.");

        let finalDate;
        const now = new Date();
        if (selectedPickerYear === now.getFullYear() && monthIndex === now.getMonth()) {
            finalDate = format(now, 'yyyy-MM-dd');
        } else {
            finalDate = format(new Date(selectedPickerYear, monthIndex, 1), 'yyyy-MM-dd');
        }

        setSelectedDate(finalDate, targetMonth.id);
        setPickerVisible(false);
        setCalendarVisible(false);
    };

    const handleUpdateMeal = async (updated: any, memberId: string) => {
        const oldMeals = qc.getQueryData(['meals', currentMonth?.id]) as any[];
        if (oldMeals) {
            qc.setQueryData(['meals', currentMonth?.id], oldMeals.map((m: any) =>
                m.memberId === memberId && m.date === updated.date ? { ...m, mealCounts: updated.mealCounts } : m
            ));
        }
        if (updated.id && !updated.id.startsWith('temp')) {
            try {
                await api.updateMeal({ ...updated, monthId: currentMonth!.id });
                await qc.invalidateQueries({ queryKey: ['summary', currentMonth?.id] });
            } catch (e: any) {
                await qc.invalidateQueries({ queryKey: ['meals', currentMonth?.id] });
                Alert.alert("Error", e.response?.data?.message || "Failed to update meal");
            }
        } else {
            await qc.invalidateQueries({ queryKey: ['meals', currentMonth?.id] });
        }
    };

    const handleUpdatePreference = async (memberId: string, preference: string, customCounts: Record<string, number>) => {
        try {
            await api.updateMemberPreference(memberId, preference, customCounts);
            await qc.invalidateQueries({ queryKey: ['members'] });
            await qc.invalidateQueries({ queryKey: ['meals', currentMonth?.id] });
            await qc.invalidateQueries({ queryKey: ['summary', currentMonth?.id] });
        } catch {
            Alert.alert('Failed to update preference');
        }
    };

    const handleAddMealType = async () => {
        if (!newMealTypeName.trim()) return;
        await api.createMealType(newMealTypeName.trim());
        setNewMealTypeName('');
        await qc.invalidateQueries({ queryKey: ['mealTypes'] });
    };

    const handleDeleteMealType = (id: string) => {
        Alert.alert("Delete Meal Option?", "This will hide it from the app.", [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: async () => {
                    await api.deleteMealType(id);
                    await qc.invalidateQueries({ queryKey: ['mealTypes'] });
                }}
        ]);
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <ScrollView
                contentContainerStyle={{ padding: space.lg, paddingBottom: 100 }}
                refreshControl={<RefreshControl refreshing={summary.isFetching} onRefresh={() => void qc.invalidateQueries()} tintColor={colors.primary} />}
            >
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.lg }}>
                    <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.textMuted, fontSize: font.size.sm }}>Good evening</Text>
                        <Text style={{ color: colors.text, fontSize: font.size.xxl, fontWeight: '800' }}>{user?.name}</Text>
                    </View>
                </View>

                {/* YOUR MEALS HEADER + MODERN EDIT BUTTON */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.md }}>
                    <Text style={{ color: colors.text, fontSize: font.size.lg, fontWeight: '700' }}>
                        {selectedDate === format(new Date(), 'yyyy-MM-dd') ? "Your Meals (Today)" : `Meals on ${format(parseISO(selectedDate), 'dd MMM')}`}
                    </Text>

                    {isAdmin && (
                        <Pressable onPress={() => setManageMealsVisible(true)} style={styles.editMealBtn}>
                            <MaterialCommunityIcons name="square-edit-outline" size={17} color={colors.primary} />
                            <Text style={styles.editMealBtnText}>
                                {hasMealTypes ? 'Edit Meal Types' : 'Add Meal Types'}
                            </Text>
                        </Pressable>
                    )}
                </View>

                {myMember && meals.data && mealTypes.data ? (
                    <MealWidget
                        member={myMember}
                        meals={meals.data}
                        isCurrentUser={true}
                        isAdmin={isAdmin}
                        onUpdate={handleUpdateMeal}
                        onUpdatePreference={handleUpdatePreference}
                        isMonthActive={isMonthActive}
                        selectedDate={selectedDate}
                        canEditMeals={canEditMeals}
                        mealTypes={mealTypes.data}
                    />
                ) : null}

                {currentMonth && (
                    <LinearGradient colors={gradients.primary} style={styles.hero}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <Pressable onPress={() => changeDate(-1)} hitSlop={15}>
                                <Ionicons name="chevron-back" size={24} color="rgba(255,255,255,0.6)" />
                            </Pressable>

                            <Pressable onPress={() => setCalendarVisible(true)} style={{ alignItems: 'center', flex: 1 }}>
                                <Text style={{ color: '#fff', fontSize: font.size.xl, fontWeight: '800', marginBottom: 4 }}>
                                    {format(parseISO(selectedDate), 'EEEE, dd')}
                                </Text>
                                <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: font.size.xs, fontWeight: '600' }}>
                                    {format(parseISO(selectedDate), 'MMMM yyyy')}
                                </Text>
                            </Pressable>

                            <Pressable onPress={() => changeDate(1)} hitSlop={15}>
                                <Ionicons name="chevron-forward" size={24} color="rgba(255,255,255,0.6)" />
                            </Pressable>
                        </View>

                        <View style={{ flexDirection: 'row', marginTop: space.lg, alignItems: 'flex-end', justifyContent: 'space-between' }}>
                            <View>
                                {hasMealTypes ? (
                                    <>
                                        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: font.size.xs }}>Per meal rate</Text>
                                        <Text style={{ color: '#fff', fontSize: font.size.xxl, fontWeight: '800' }}>
                                            {summary.data ? taka(summary.data.perMealRate) : '—'}
                                        </Text>
                                    </>
                                ) : (
                                    <>
                                        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: font.size.xs }}>Meal System</Text>
                                        <Text style={{ color: '#fff', fontSize: font.size.lg, fontWeight: '800', marginTop: 4 }}>
                                            No Meals Set
                                        </Text>
                                    </>
                                )}
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
                                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isMonthActive ? colors.success : colors.warning, marginRight: 6 }} />
                                <Text style={{ color: '#fff', fontSize: font.size.xs, fontWeight: '700' }}>{isMonthActive ? 'Active' : 'Inactive'}</Text>
                            </View>
                        </View>
                    </LinearGradient>
                )}

                {canEditMeals && hasMealTypes && (
                    <Button label="Manage Other Users Meals" icon="people-outline" onPress={() => setModalVisible(true)} style={{ marginBottom: space.lg }} />
                )}

                {/* STATS CARDS */}
                {currentMonth && (
                    <View style={{ marginBottom: space.lg, gap: space.md }}>
                        {hasMealTypes ? (
                            <>
                                <View style={{ flexDirection: 'row', gap: space.md }}>
                                    <StatCard label="Total meals" value={`${summary.data?.totalMeals ?? 0}`} icon="restaurant-outline" tone={colors.info} />
                                    <StatCard label="Total bazar" value={summary.data ? taka(summary.data.totalBazar) : '—'} icon="cart-outline" tone={colors.warning} />
                                </View>
                                <View style={{ flexDirection: 'row', gap: space.md }}>
                                    <StatCard label="Total utilities" value={summary.data ? taka(summary.data.totalUtility) : '—'} icon="flash-outline" tone={colors.success} />

                                    {/* PERSONAL DUES CARD WITH MODERN SWITCH */}
                                    <Card style={{ flex: 1, padding: space.lg }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm }}>
                                            <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: (myDues > 0 ? colors.danger : colors.success) + '22', alignItems: 'center', justifyContent: 'center' }}>
                                                <Ionicons name="wallet-outline" size={16} color={myDues > 0 ? colors.danger : colors.success} />
                                            </View>

                                            {/* Modern compact switch */}
                                            <View style={styles.miniSeg}>
                                                <Pressable
                                                    onPress={() => setDuesWithMeals(true)}
                                                    style={[styles.miniSegBtn, effectiveDuesWithMeals && styles.miniSegBtnActive]}
                                                >
                                                    <Text style={[styles.miniSegText, effectiveDuesWithMeals && styles.miniSegTextActive]}>Meal</Text>
                                                </Pressable>
                                                <Pressable
                                                    onPress={() => setDuesWithMeals(false)}
                                                    style={[styles.miniSegBtn, !effectiveDuesWithMeals && styles.miniSegBtnActive]}
                                                >
                                                    <Text style={[styles.miniSegText, !effectiveDuesWithMeals && styles.miniSegTextActive]}>No</Text>
                                                </Pressable>
                                            </View>
                                        </View>

                                        <Text style={{ color: colors.textMuted, fontSize: font.size.xs, marginBottom: 4 }} numberOfLines={1}>
                                            {myDuesLabel}
                                        </Text>
                                        <Text style={{ color: colors.text, fontSize: font.size.lg, fontWeight: '700' }} numberOfLines={1}>
                                            {summary.data ? taka(Math.abs(myDues)) : '—'}
                                        </Text>
                                    </Card>
                                </View>
                            </>
                        ) : (
                            <>
                                <View style={{ flexDirection: 'row', gap: space.md }}>
                                    <StatCard label="Total utilities" value={summary.data ? taka(summary.data.totalUtility) : '—'} icon="flash-outline" tone={colors.success} />

                                    {/* No meal types -> switch hidden, just static dues card */}
                                    <Card style={{ flex: 1, padding: space.lg }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.sm }}>
                                            <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: (myDues > 0 ? colors.danger : colors.success) + '22', alignItems: 'center', justifyContent: 'center' }}>
                                                <Ionicons name="wallet-outline" size={16} color={myDues > 0 ? colors.danger : colors.success} />
                                            </View>
                                        </View>
                                        <Text style={{ color: colors.textMuted, fontSize: font.size.xs, marginBottom: 4 }} numberOfLines={1}>
                                            {myDuesLabel}
                                        </Text>
                                        <Text style={{ color: colors.text, fontSize: font.size.lg, fontWeight: '700' }} numberOfLines={1}>
                                            {summary.data ? taka(Math.abs(myDues)) : '—'}
                                        </Text>
                                    </Card>
                                </View>
                            </>
                        )}
                    </View>
                )}

                <Section title="Recent activity" action={<Pressable onPress={() => nav.navigate('History')}><Text style={{ color: colors.primary, fontWeight: '600', fontSize: font.size.sm }}>See all</Text></Pressable>} />
                <Card style={{ padding: 0 }}>
                    {audit.data?.map((a, i) => (
                        <View key={a.id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                            <View style={styles.actIcon}><Ionicons name={a.action === 'LOGIN' ? 'log-in-outline' : a.action === 'CREATE' ? 'add-outline' : 'pencil-outline'} size={16} color={colors.primary} /></View>
                            <View style={{ flex: 1 }}>
                                <Text style={{ color: colors.text, fontSize: font.size.sm, fontWeight: '600' }} numberOfLines={2}>{a.description}</Text>
                                <Text style={{ color: colors.textDim, fontSize: font.size.xs, marginTop: 2 }}>{relative(a.createdAt)}</Text>
                            </View>
                        </View>
                    ))}
                </Card>
            </ScrollView>

            {/* MANAGE MEAL TYPES MODAL */}
            <Modal visible={manageMealsVisible} animationType="slide" transparent onRequestClose={() => setManageMealsVisible(false)}>
                <View style={styles.modalBg}>
                    <View style={styles.modalSheet}>
                        <View style={styles.handle} />
                        <Text style={{ color: colors.text, fontSize: font.size.xl, fontWeight: '800', marginBottom: space.lg }}>Manage Meal Options</Text>

                        <View style={{ flexDirection: 'row', gap: 10, marginBottom: space.lg }}>
                            <TextInput
                                style={{ flex: 1, backgroundColor: colors.bg, color: colors.text, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}
                                placeholder="e.g. Breakfast, Snacks"
                                placeholderTextColor={colors.textDim}
                                value={newMealTypeName}
                                onChangeText={setNewMealTypeName}
                            />
                            <Button label="Add" onPress={() => void handleAddMealType()} style={{ width: 80 }} />
                        </View>

                        <ScrollView style={{ maxHeight: 300 }}>
                            {activeMealTypes.map((type: MealType) => (
                                <View key={type.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                                    <Text style={{ color: colors.text, fontSize: font.size.md, fontWeight: '600' }}>{type.name}</Text>
                                    <Pressable onPress={() => handleDeleteMealType(type.id)} hitSlop={10}>
                                        <Ionicons name="trash-outline" size={20} color={colors.danger} />
                                    </Pressable>
                                </View>
                            ))}
                        </ScrollView>

                        <Button label="Done" onPress={() => setManageMealsVisible(false)} style={{ marginTop: space.xl }} />
                    </View>
                </View>
            </Modal>

            {/* CALENDAR & OTHER MODALS */}
            <Modal visible={calendarVisible} transparent animationType="fade">
                <Pressable style={styles.modalBg} onPress={() => setCalendarVisible(false)}>
                    <View style={styles.calendarSheet}>
                        <Text style={{ color: colors.text, fontSize: font.size.lg, fontWeight: '800', marginBottom: 16 }}>Select Date</Text>
                        <Calendar
                            current={selectedDate} minDate={minDateStr} maxDate={maxDateStr} onDayPress={onDayPress}
                            renderHeader={(date) => (
                                <Pressable onPress={() => { setPickerVisible(true); setSelectedPickerYear(parseISO(selectedDate).getFullYear()); }} style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    <Text style={{ color: colors.text, fontSize: font.size.lg, fontWeight: '800' }}>{format(new Date(date), 'MMMM yyyy')}</Text>
                                    <Ionicons name="chevron-down" size={20} color={colors.text} style={{ marginLeft: 8 }} />
                                </Pressable>
                            )}
                            theme={{ backgroundColor: colors.card, calendarBackground: colors.card, textSectionTitleColor: colors.textMuted, selectedDayBackgroundColor: colors.primary, selectedDayTextColor: '#fff', todayTextColor: colors.primary, dayTextColor: colors.text, textDisabledColor: colors.textDim, arrowColor: colors.primary, monthTextColor: colors.text }}
                        />
                        <Button label="Close" variant="ghost" onPress={() => setCalendarVisible(false)} style={{ marginTop: 16 }} />
                    </View>
                </Pressable>
            </Modal>

            <Modal visible={pickerVisible} transparent animationType="fade">
                <Pressable style={styles.modalBg} onPress={() => setPickerVisible(false)}>
                    <View style={styles.pickerSheet}>
                        <Text style={{ color: colors.text, fontSize: font.size.lg, fontWeight: '800', marginBottom: 16 }}>Select Month & Year</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
                            {years.map(y => (
                                <Pressable key={y} onPress={() => setSelectedPickerYear(y)} style={[styles.yearBtn, selectedPickerYear === y && styles.yearBtnActive]}>
                                    <Text style={{ color: selectedPickerYear === y ? '#fff' : colors.text, fontWeight: '700' }}>{y}</Text>
                                </Pressable>
                            ))}
                        </ScrollView>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                            {monthsList.map((m, index) => {
                                const isFuture = selectedPickerYear === endYear && index > new Date().getMonth();
                                const isPast = earliestMonth && selectedPickerYear === earliestMonth.year && index < earliestMonth.month - 1;
                                const monthExists = months.data?.some(dbM => dbM.year === selectedPickerYear && dbM.month === index + 1);
                                const isDisabled = isFuture || isPast || !monthExists;
                                return (
                                    <Pressable key={m} onPress={() => handleSelectMonth(index)} disabled={isDisabled} style={[styles.monthBtn, isDisabled && { opacity: 0.3 }]}>
                                        <Text style={{ color: colors.text, fontWeight: '600' }}>{m}</Text>
                                    </Pressable>
                                )
                            })}
                        </View>
                        <Button label="Cancel" variant="ghost" onPress={() => setPickerVisible(false)} style={{ marginTop: 20 }} />
                    </View>
                </Pressable>
            </Modal>

            <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
                <View style={styles.modalBg}>
                    <View style={styles.modalSheet}>
                        <View style={styles.handle} />
                        <Text style={{ color: colors.text, fontSize: font.size.xl, fontWeight: '800', marginBottom: space.lg }}>Other Users Meals</Text>
                        <ScrollView style={{ maxHeight: 500 }}>
                            {otherMembers.map(m => (
                                <MealWidget
                                    key={m.id} member={m} meals={meals.data} isCurrentUser={false} isAdmin={isAdmin}
                                    onUpdate={handleUpdateMeal} onUpdatePreference={handleUpdatePreference}
                                    isMonthActive={isMonthActive} selectedDate={selectedDate}
                                    canEditMeals={canEditMeals} mealTypes={mealTypes.data || []}
                                />
                            ))}
                        </ScrollView>
                        <Button label="Close" onPress={() => setModalVisible(false)} style={{ marginTop: space.md }} />
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

export default DashboardScreen;

const styles = StyleSheet.create({
    hero: {
        borderRadius: radius.lg,
        padding: space.lg,
        ...shadow.glow,
        marginBottom: space.lg,
    },
    row: { flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: 12 },
    actIcon: {
        width: 32, height: 32, borderRadius: 10,
        backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center',
    },
    editMealBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 6,
    },
    editMealBtnText: {
        color: colors.primary,
        fontSize: font.size.xs,
        fontWeight: '700',
    },
    counterBox: { backgroundColor: colors.bg, borderRadius: radius.md, padding: space.sm, alignItems: 'center', marginBottom: space.sm },
    counterLabel: { color: colors.textMuted, fontSize: font.size.xs, fontWeight: '600', marginBottom: 6 },
    counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingHorizontal: space.sm },
    counterBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' },
    counterVal: { color: colors.text, fontSize: font.size.lg, fontWeight: '800' },

    prefBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        paddingHorizontal: 8,
        backgroundColor: colors.bg,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 6,
    },
    prefBtnActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    prefBtnText: {
        color: colors.textMuted,
        fontSize: font.size.xs,
        fontWeight: '700',
    },
    prefBtnTextActive: {
        color: '#fff',
    },

    // Compact switch inside Personal Dues card
    miniSeg: {
        flexDirection: 'row',
        backgroundColor: colors.bg,
        borderRadius: radius.pill,
        padding: 2,
        borderWidth: 1,
        borderColor: colors.border,
    },
    miniSegBtn: {
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: radius.pill,
    },
    miniSegBtnActive: {
        backgroundColor: colors.primary,
    },
    miniSegText: {
        color: colors.textDim,
        fontSize: 9,
        fontWeight: '700',
    },
    miniSegTextActive: {
        color: '#fff',
    },

    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
    calendarSheet: { width: '90%', backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
    modalSheet: { backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.xxl, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.border, position: 'absolute', bottom: 0, width: '100%' },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: space.lg },
    pickerSheet: { width: '90%', backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
    yearBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.bg, marginRight: 8 },
    yearBtnActive: { backgroundColor: colors.primary },
    monthBtn: { width: '30%', aspectRatio: 2, backgroundColor: colors.bg, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
});
