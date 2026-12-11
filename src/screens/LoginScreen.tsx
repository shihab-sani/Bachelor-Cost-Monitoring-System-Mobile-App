import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Button, Input } from '@/components/ui';
import { colors, font, gradients, space } from '@/theme';
import { useAuth } from '@/store/auth';
import { DEMO_ADMIN, USE_MOCK } from '@/config';

const LoginScreen: React.FC = () => {
    const { login } = useAuth();
    const [email, setEmail] = useState(USE_MOCK ? DEMO_ADMIN.email : '');
    const [password, setPassword] = useState(USE_MOCK ? DEMO_ADMIN.password : '');
    const [loading, setLoading] = useState(false);

    const submit = async () => {
        if (!email.trim() || !password) return Alert.alert('Missing info', 'Enter your email and password.');
        setLoading(true);
        try {
            await login(email.trim(), password);
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (e: any) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            Alert.alert('Login failed', e?.response?.data?.message ?? e?.message ?? 'Try again');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe}>
            <LinearGradient colors={gradients.header} style={StyleSheet.absoluteFill} />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={styles.scroll}>
                    <View style={styles.logoWrap}>
                        <LinearGradient colors={gradients.primary} style={styles.logo}>
                            <Ionicons name="home" size={36} color="#fff" />
                        </LinearGradient>
                    </View>
                    <Text style={styles.title}>Welcome back</Text>
                    <Text style={styles.subtitle}>Sign in to manage your mess</Text>

                    <View style={{ marginTop: space.xxl }}>
                        <Input
                            label="Email"
                            icon="mail-outline"
                            value={email}
                            onChangeText={setEmail}
                            autoCapitalize="none"
                            keyboardType="email-address"
                            placeholder="you@example.com"
                        />
                        <Input
                            label="Password"
                            icon="lock-closed-outline"
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry
                            placeholder="••••••••"
                        />
                        <Button label="Sign in" onPress={submit} loading={loading} />
                        {USE_MOCK && (
                            <Text style={styles.hint}>
                                Demo mode • use admin@mess.app / admin123
                            </Text>
                        )}
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

export default LoginScreen;

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    scroll: { padding: space.xxl, paddingTop: space.xxl * 2 },
    logoWrap: { alignItems: 'center', marginBottom: space.xl },
    logo: { width: 84, height: 84, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
    title: { color: colors.text, fontSize: font.size.display, fontWeight: '800', textAlign: 'center' },
    subtitle: { color: colors.textMuted, fontSize: font.size.md, textAlign: 'center', marginTop: 6 },
    hint: { color: colors.textDim, textAlign: 'center', marginTop: space.xl, fontSize: font.size.sm },
});
