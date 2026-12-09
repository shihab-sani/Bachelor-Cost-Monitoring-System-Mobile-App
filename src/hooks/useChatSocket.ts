import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import * as SecureStore from 'expo-secure-store';
import { ACCESS_KEY } from '@/api/client';
import { WS_BASE_URL, USE_MOCK } from '@/config';
import { ChatMessage } from '@/types';
import { useAuth } from '@/store/auth';

export function useChatSocket(conversationId: string, onMessage: (m: ChatMessage) => void) {
    const [connected, setConnected] = useState(false);
    const clientRef = useRef<Client | null>(null);
    const { user } = useAuth();

    useEffect(() => {
        if (USE_MOCK) {
            setConnected(true);
            return;
        }
        let active = true;
        (async () => {
            const token = await SecureStore.getItemAsync(ACCESS_KEY);
            const client = new Client({
                brokerURL: `${WS_BASE_URL}?token=${token}`,
                reconnectDelay: 3000,
                forceBinaryWSFrames: true,
                appendMissingNULLonIncoming: true,
            });
            client.onConnect = () => {
                if (!active) return;
                setConnected(true);
                client.subscribe(`/topic/conv.${conversationId}`, (frame) => {
                    try { onMessage(JSON.parse(frame.body)); } catch {}
                });
            };
            client.onDisconnect = () => setConnected(false);
            client.activate();
            clientRef.current = client;
        })();
        return () => {
            active = false;
            clientRef.current?.deactivate();
        };
    }, [conversationId]);

    const send = (body: string) => {
        if (USE_MOCK) {
            // Local echo for demo mode
            onMessage({
                id: String(Date.now()),
                conversationId,
                senderId: user?.id ?? 'me',
                senderName: user?.name?.split(' ')[0] ?? 'Me',
                body,
                createdAt: new Date().toISOString(),
            });
            return;
        }
        if (clientRef.current?.connected) {
            clientRef.current.publish({
                destination: '/app/chat.send',
                body: JSON.stringify({ conversationId, body }),
            });
        }
    };

    return { connected, send };
}
