// Tokens do design system "Acolhedor" (.ohana/specs/03-design.md). Nunca use valores soltos nas telas.

export const colors = {
  /** Cor da marca: ícones, gráficos, superfícies grandes e texto ≥ 24 px (3,44:1 sobre branco). */
  primary: '#e16614',
  /** Botão primário (texto branco), links, texto em laranja e anel de foco (5,01:1). */
  primaryStrong: '#B8500C',
  /** Destaques decorativos. Não usar para texto (2,68:1). */
  secondary: '#e48807',
  bg: '#FFFBF5',
  surface: '#FFFFFF',
  text: '#1F2A24',
  textMuted: '#5E6B64',
  textOnPrimary: '#FFFFFF',
  border: '#EDE6DA',
  /** Fundo suave da marca (ilustrações de estado vazio, destaques). */
  primarySoft: '#FDEBDD',
  /** Fundo suave de erro. */
  dangerSoft: '#FDE7E7',
  /** Véu escuro atrás de modais. */
  overlay: 'rgba(31, 42, 36, 0.4)',
  success: '#15803D',
  warning: '#B45309',
  danger: '#DC2626',
  info: '#0369A1',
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
