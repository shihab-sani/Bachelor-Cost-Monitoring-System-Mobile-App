import React from 'react';
import {
    ActivityIndicator, Pressable, StyleSheet, Text, TextInput,
    TextInputProps, View, ViewStyle, TextStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, font, gradients, radius, shadow, space } from '@/theme';
import { initials } from '@/utils/format';

// ── Screen wrapper ─────────────────────────────────────
export const Screen: React.FC<{ children: React.ReactNode; style?: ViewStyle }> = ({ children, style }) => (
    <View style={[styles.screen, style]}>{children}</View>
);

// ── Card ───────────────────────────────────────────────
export const Card: React.FC<{ children: React.ReactNode; style?: ViewStyle }> = ({ children, style }) => (
    <View style={[styles.card, style]}>{children}</View>
);

// ── Button ─────────────────────────────────────────────
interface BtnProps {
    label: string;
    onPress: () => void;
    variant?: 'primary' | 'ghost' | 'danger' | 'success';
    icon?: keyof typeof Ionicons.glyphMap;
    loading?: boolean;
    disabled?: boolean;
    style?: ViewStyle;
    small?: boolean;
}
export const Button: React.FC<BtnProps> = ({
                                               label, onPress, variant = 'primary', icon, loading, disabled, style, small,
                                           }) => {
    const grad =
        variant === 'primary' ? gradients.primary :
            variant === 'success' ? gradients.success :
                variant === 'danger' ? gradients.danger : null;
    const content = (
        <View style={styles.btnInner}>
            {loading ? (
                <ActivityIndicator color="#fff" size="small" />
            ) : (
                <>
                    {icon && <Ionicons name={icon} size={small ? 16 : 18} color="#fff" style={{ marginRight: 8 }} />}
                    <Text style={[styles.btnLabel, small && { fontSize: font.size.sm }]}>{label}</Text>
                </>
            )}
        </View>
    );
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled || loading}
            style={({ pressed }) => [
                styles.btn,
                small && { height: 40, paddingHorizontal: space.lg, borderRadius: radius.md },
                variant === 'ghost' && styles.btnGhost,
                (disabled || loading) && { opacity: 0.5 },
                pressed && { transform: [{ scale: 0.97 }] },
                style,
            ]}
        >
            {grad ? <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
            {content}
        </Pressable>
    );
};

// ── Input ──────────────────────────────────────────────
interface InputProps extends TextInputProps { label?: string; icon?: keyof typeof Ionicons.glyphMap; }
export const Input: React.FC<InputProps> = ({ label, icon, style, ...rest }) => (
    <View style={{ marginBottom: space.lg }}>
        {label && <Text style={styles.label}>{label}</Text>}
        <View style={styles.inputWrap}>
            {icon && <Ionicons name={icon} size={18} color={colors.textMuted} style={{ marginRight: 10 }} />}
            <TextInput
                placeholderTextColor={colors.textDim}
                style={[styles.input, style]}
                {...rest}
            />
        </View>
    </View>
);

// ── Avatar ─────────────────────────────────────────────
export const Avatar: React.FC<{ name: string; size?: number; color?: string }> = ({
                                                                                      name, size = 40, color = colors.primary,
                                                                                  }) => (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color + '33' }]}>
        <Text style={{ color, fontSize: size * 0.38, fontWeight: '700' }}>{initials(name)}</Text>
    </View>
);

// ── Pill ───────────────────────────────────────────────
export const Pill: React.FC<{ label: string; tone?: 'neutral' | 'success' | 'danger' | 'warning' | 'info'; style?: ViewStyle }> = ({
                                                                                                                                       label, tone = 'neutral', style,
                                                                                                                                   }) => {
    const map: Record<string, { bg: string; fg: string }> = {
        neutral: { bg: colors.cardAlt, fg: colors.textMuted },
        success: { bg: colors.successSoft, fg: colors.success },
        danger: { bg: colors.dangerSoft, fg: colors.danger },
        warning: { bg: colors.warningSoft, fg: colors.warning },
        info: { bg: colors.infoSoft, fg: colors.info },
    };
    const { bg, fg } = map[tone];
    return (
        <View style={[styles.pill, { backgroundColor: bg }, style]}>
            <Text style={{ color: fg, fontSize: font.size.xs, fontWeight: '600' }}>{label}</Text>
        </View>
    );
};

// ── Stat card ──────────────────────────────────────────
export const StatCard: React.FC<{ label: string; value: string; icon: keyof typeof Ionicons.glyphMap; tone?: string }> = ({
                                                                                                                              label, value, icon, tone = colors.primary,
                                                                                                                          }) => (
    <Card style={{ flex: 1, padding: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.sm }}>
            <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: tone + '22', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={icon} size={16} color={tone} />
            </View>
        </View>
        <Text style={{ color: colors.textMuted, fontSize: font.size.xs, marginBottom: 4 }}>{label}</Text>
        <Text style={{ color: colors.text, fontSize: font.size.lg, fontWeight: '700' }} numberOfLines={1}>{value}</Text>
    </Card>
);

// ── Empty state ────────────────────────────────────────
export const Empty: React.FC<{ icon: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string }> = ({ icon, title, subtitle }) => (
    <View style={{ alignItems: 'center', padding: space.xxl }}>
        <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg }}>
            <Ionicons name={icon} size={32} color={colors.primary} />
        </View>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.lg, marginBottom: 4 }}>{title}</Text>
        {subtitle && <Text style={{ color: colors.textMuted, textAlign: 'center' }}>{subtitle}</Text>}
    </View>
);

// ── Section header ─────────────────────────────────────
export const Section: React.FC<{ title: string; action?: React.ReactNode }> = ({ title, action }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.md }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: font.size.lg }}>{title}</Text>
        {action}
    </View>
);

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    card: {
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: space.lg,
        ...shadow.card,
    },
    btn: {
        height: 52,
        borderRadius: radius.md,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space.xl,
    },
    btnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    btnGhost: { backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border },
    btnLabel: { color: '#fff', fontWeight: '700', fontSize: font.size.md },
    label: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: '600', marginBottom: space.sm },
    inputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.md,
        paddingHorizontal: space.lg,
        height: 52,
    },
    input: { flex: 1, color: colors.text, fontSize: font.size.md },
    avatar: { alignItems: 'center', justifyContent: 'center' },
    pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
});
