// Tokens do design system "Acolhedor" (.ohana/specs/03-design.md). Nunca use valores soltos nas telas.

// Paleta de 2026-12-24 (ADR-036): fundo #FAF6F5, principal #C93612, secundária #06B885.
export const colors = {
  /** Cor principal: botão primário (texto branco, 5,22:1), gráficos e destaques. */
  primary: '#C93612',
  /** Principal mais escura: links, texto e ícones em vermelho, anel de foco (6,55:1 no fundo). */
  primaryStrong: '#A62C0F',
  /** Verde da marca: superfícies grandes e decoração. Não usar para texto (2,56:1). */
  secondary: '#06B885',
  /** Verde escuro: botão secundário (texto branco, 4,88:1) e texto em verde (4,55:1 no fundo). */
  secondaryStrong: '#04815D',
  bg: '#FAF6F5',
  surface: '#FFFFFF',
  text: '#1F2A24',
  textMuted: '#5E6B64',
  textOnPrimary: '#FFFFFF',
  border: '#EDE3E0',
  /** Fundo suave da principal (ilustrações de estado vazio, trilhos de gráfico, destaques). */
  primarySoft: '#F8E3DC',
  /** Fundo suave do verde. */
  secondarySoft: '#DCF4EB',
  /** Fundo suave de erro. */
  dangerSoft: '#FDE7E7',
  /** Véu escuro atrás de modais. */
  overlay: 'rgba(31, 42, 36, 0.4)',
  success: '#15803D',
  warning: '#B45309',
  danger: '#DC2626',
  info: '#0369A1',
} as const;

/**
 * Cores dos gráficos do painel, alternando as duas principais e uma mescla (âmbar) para a
 * terceira série. Todas com 3:1 sobre branco (WCAG 1.4.11); os valores também vêm em texto.
 */
export const chartColors = {
  red: colors.primary,
  /** Mesmo verde da marca, um tom abaixo para atingir 3:1 (3,02:1). */
  green: '#06A97A',
  /** Mescla sugerida entre as duas (3,04:1). */
  blend: '#C38913',
} as const;

export const fonts = {
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
  title: 'Poppins_600SemiBold',
  titleBold: 'Poppins_700Bold',
} as const;

export const fontSizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

/** Escala de espaçamento (densidade espaçosa). */
export const space = {
  xs: 8,
  sm: 16,
  md: 24,
  lg: 32,
  xl: 48,
} as const;

export const radius = {
  md: 12,
  pill: 999,
} as const;

/** Sombra suave para cards e menus. */
export const shadow = {
  card: {
    shadowColor: '#1F2A24',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;

/** Alvo de toque mínimo (WCAG 2.2 / plataformas). */
export const minTouchTarget = 44;
