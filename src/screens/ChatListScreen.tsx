import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Card, Empty } from '@/components/ui';
import { api } from '@/api/endpoints';
import { colors, font, space } from '@/theme';
import { relative } from '@/utils/format';

const ChatListScreen: React.FC = () => {
    const nav = useNavigation<any>();
    const { data } = useQuery({ queryKey: ['conversations'], queryFn: api.conversations });

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={{ padding: space.lg }}>
                <Text style={styles.title}>Messages</Text>
            </View>
            <FlatList
                data={data}
                keyExtractor={(c) => c.id}
                contentContainerStyle={{ padding: space.lg, paddingTop: 0 }}
                ListEmptyComponent={<Empty icon="chatbubbles-outline" title="No conversations" />}
                renderItem={({ item }) => (
                    <Pressable onPress={() => nav.navigate('Chat', { conversationId: item.id, name: item.name })}>
                        <Card style={styles.item}>
                            <Avatar name={item.name} size={48} color={item.type === 'GROUP' ? colors.primary : colors.info} />
                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.md }}>{item.name}</Text>
                                <Text style={{ color: colors.textMuted, fontSize: font.size.sm, marginTop: 2 }} numberOfLines={1}>
                                    {item.lastMessage ?? 'Start a conversation'}
                                </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                                <Text style={{ color: colors.textDim, fontSize: font.size.xs }}>
                                    {item.lastMessageAt ? relative(item.lastMessageAt) : ''}
                                </Text>
                                {item.unreadCount > 0 && (
                                    <View style={styles.badge}>
                                        <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{item.unreadCount}</Text>
                                    </View>
                                )}
                            </View>
                        </Card>
                    </Pressable>
                )}
            />
        </SafeAreaView>
    );
};

export default ChatListScreen;

const styles = StyleSheet.create({
    title: { color: colors.text, fontSize: font.size.xxl, fontWeight: '800' },
    item: { flexDirection: 'row', alignItems: 'center', marginBottom: space.sm },
    badge: { marginTop: 6, minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
