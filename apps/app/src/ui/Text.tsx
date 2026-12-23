import { Text as RNText, StyleSheet, type TextProps as RNTextProps } from 'react-native';
import { colors, fonts, fontSizes } from '../theme';

export type TextVariant =
  'display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'caption';
export type TextTone =
  'default' | 'muted' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'inverse';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Valores curtos (kcal, kg, datas, selos): uma linha só, sem encolher no meio de uma linha. */
  nowrap?: boolean;
}

/**
 * Teto para a fonte ampliada nas configurações do celular: 1,4× ainda é acessível e não
 * quebra as telas. Quem precisar de mais usa a lupa do sistema.
 */
export const MAX_FONT_SCALE = 1.4;

const toneColor: Record<TextTone, string> = {
  default: colors.text,
  muted: colors.textMuted,
  primary: colors.primaryStrong,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
  inverse: colors.textOnPrimary,
};

/** Texto com a tipografia do design system. Títulos (display/title/heading) viram "header" para leitores de tela. */
export function Text({ variant = 'body', tone, nowrap = false, style, ...props }: TextProps) {
  const isHeading = variant === 'display' || variant === 'title' || variant === 'heading';
  const defaultTone: TextTone = variant === 'caption' ? 'muted' : 'default';
  return (
    <RNText
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      numberOfLines={nowrap ? 1 : undefined}
      style={[
        styles[variant],
        { color: toneColor[tone ?? defaultTone] },
        nowrap && styles.nowrap,
        style,
      ]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  nowrap: { flexShrink: 0 },
  display: { fontFamily: fonts.titleBold, fontSize: fontSizes.xxl, lineHeight: 40 },
  title: { fontFamily: fonts.title, fontSize: fontSizes.xl, lineHeight: 32 },
  heading: { fontFamily: fonts.title, fontSize: fontSizes.lg, lineHeight: 28 },
  body: { fontFamily: fonts.body, fontSize: fontSizes.md, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.bodySemiBold, fontSize: fontSizes.md, lineHeight: 24 },
  label: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.sm, lineHeight: 20 },
  caption: { fontFamily: fonts.body, fontSize: fontSizes.sm, lineHeight: 20 },
});
