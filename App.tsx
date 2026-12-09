import 'react-native-gesture-handler';
import 'react-native-url-polyfill/auto';
import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import RootNavigator from './src/navigation';
import { useAuth } from '@/store/auth';
import { View, ActivityIndicator } from 'react-native';
import { colors } from '@/theme';
import { registerUnauthorizedHandler } from '@/api/client';
import { setupNotifications } from '@/utils/notifications';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

const qc = new QueryClient({
    defaultOptions: {
        queries: { retry: 1, staleTime: 20_000, refetchOnWindowFocus: false },
    },
});

const BootGate: React.FC = () => {
    const { booting, boot, setUser } = useAuth();
    useEffect(() => { boot(); }, []);
    useEffect(() => { registerUnauthorizedHandler(() => setUser(null)); }, []);
    useEffect(() => { setupNotifications(); }, []);

    if (booting) {
        return (
            <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }
    return <RootNavigator />;
};

export default function App() {
    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <QueryClientProvider client={qc}>
                <SafeAreaProvider>
                    <StatusBar style="light" />
                    <BootGate />
                </SafeAreaProvider>
            </QueryClientProvider>
        </GestureHandlerRootView>
    );
}
