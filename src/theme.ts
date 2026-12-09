export const colors = {
    bg: '#0B0F1A',
    card: '#131A2B',
    cardAlt: '#1A2236',
    elevated: '#1E2742',
    border: '#222B44',
    borderSoft: '#1A2236',

    text: '#F1F5F9',
    textMuted: '#94A3B8',
    textDim: '#64748B',

    primary: '#7C5CFF',
    primaryDark: '#5B3FE0',
    primarySoft: 'rgba(124,92,255,0.15)',

    success: '#22D3A6',
    successSoft: 'rgba(34,211,166,0.15)',
    danger: '#FF6B7A',
    dangerSoft: 'rgba(255,107,122,0.15)',
    warning: '#F5B547',
    warningSoft: 'rgba(245,181,71,0.16)',
    info: '#5AC8FA',
    infoSoft: 'rgba(90,200,250,0.15)',

    white: '#FFFFFF',
    black: '#000000',
};

export const gradients = {
    primary: ['#7C5CFF', '#4A28C9'] as const,
    success: ['#22D3A6', '#0B8C6B'] as const,
    danger: ['#FF6B7A', '#B93B47'] as const,
    card: ['#1A2236', '#101524'] as const,
    header: ['#151D33', '#0B0F1A'] as const,
};

export const radius = {
    xs: 8,
    sm: 12,
    md: 16,
    lg: 20,
    xl: 28,
    pill: 999,
};

export const space = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 28,
};

export const font = {
    size: { xs: 11, sm: 13, md: 15, lg: 17, xl: 20, xxl: 26, display: 32 },
    weight: {
        regular: '400' as const,
        medium: '500' as const,
        semibold: '600' as const,
        bold: '700' as const,
        heavy: '800' as const,
    },
};

export const shadow = {
    card: {
        shadowColor: '#000',
        shadowOpacity: 0.35,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
    },
    glow: {
        shadowColor: '#7C5CFF',
        shadowOpacity: 0.5,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 0 },
        elevation: 10,
    },
};
