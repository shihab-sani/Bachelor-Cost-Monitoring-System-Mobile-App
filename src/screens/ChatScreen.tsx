import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/api/endpoints';
import { colors, font, radius, space } from '@/theme';
import { useAuth } from '@/store/auth';
import { useChatSocket } from '@/hooks/useChatSocket';
import { ChatMessage } from '@/types';

const ChatScreen: React.FC = () => {
    const route = useRoute<any>();
    const nav = useNavigation<any>();
    const { conversationId, name } = route.params;
    const { user } = useAuth();
    const listRef = useRef<FlatList<ChatMessage>>(null);

    const history = useQuery({
        queryKey: ['messages', conversationId],
        queryFn: () => api.messages(conversationId),
    });

    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [text, setText] = useState('');

    useEffect(() => { if (history.data) setMessages(history.data); }, [history.data]);

    const socket = useChatSocket(conversationId, (msg) => {
        setMessages((prev) => [...prev, msg]);
    });

    useEffect(() => {
        setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }, [messages.length]);

    const send = () => {
        const trimmed = text.trim();
        if (!trimmed) return;
        setText('');
        socket.send(trimmed);
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={styles.header}>
                <Pressable onPress={() => nav.goBack()} style={styles.back}>
                    <Ionicons name="chevron-back" size={22} color={colors.text} />
                </Pressable>
                <View style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: font.size.md }}>{name}</Text>
                    <Text style={{ color: socket.connected ? colors.success : colors.textDim, fontSize: font.size.xs }}>
                        {socket.connected ? 'Online' : 'Connecting...'}
                    </Text>
                </View>
                <View style={styles.back} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
                keyboardVerticalOffset={0}
            >
                <FlatList
                    ref={listRef}
                    data={messages}
                    keyExtractor={(m) => m.id}
                    contentContainerStyle={{ padding: space.lg, gap: 8 }}
                    renderItem={({ item }) => {
                        const mine = item.senderName === user?.name?.split(' ')[0] || item.senderId === user?.id;
                        return (
                            <View style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
                                {!mine && <Text style={{ color: colors.textMuted, fontSize: font.size.xs, marginBottom: 2, marginLeft: 6 }}>{item.senderName}</Text>}
                                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
                                    <Text style={{ color: mine ? '#fff' : colors.text, fontSize: font.size.md }}>{item.body}</Text>
                                </View>
                            </View>
                        );
                    }}
                />
                <View style={styles.inputBar}>
                    <TextInput
                        value={text}
                        onChangeText={setText}
                        placeholder="Message..."
                        placeholderTextColor={colors.textDim}
                        style={styles.input}
                        multiline
                    />
                    <Pressable onPress={send} style={styles.send}>
                        <Ionicons name="arrow-up" size={20} color="#fff" />
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

export default ChatScreen;

const styles = StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', padding: space.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
    back: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
    bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
    bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
    bubbleOther: { backgroundColor: colors.cardAlt, borderBottomLeftRadius: 4 },
    inputBar: { flexDirection: 'row', alignItems: 'flex-end', padding: space.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
    input: { flex: 1, backgroundColor: colors.card, color: colors.text, borderRadius: radius.lg, paddingHorizontal: space.lg, paddingTop: 12, paddingBottom: 12, minHeight: 44, maxHeight: 120, marginRight: 8, borderWidth: 1, borderColor: colors.border },
    send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
