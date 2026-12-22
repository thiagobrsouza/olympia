import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { messages } from '../../i18n/pt-BR';
import { colors, fonts } from '../../theme';
import { formatBrDate, formatNumber } from '../profile/format';

const HEIGHT = 180;
const PAD = { top: 16, right: 16, bottom: 28, left: 44 };

export interface WeightPoint {
  date: string;
  weightKg: number;
}

/** Linha de evolução do peso (H16), em SVG puro (ADR-014). Pontos do mais antigo ao mais recente. */
export function WeightChart({ points }: { points: WeightPoint[] }) {
  const [width, setWidth] = useState(0);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const weights = points.map((point) => point.weightKg);
  // Folga de 1 kg para a linha não encostar nas bordas.
  const min = Math.floor(Math.min(...weights) - 1);
  const max = Math.ceil(Math.max(...weights) + 1);
  const times = points.map((point) => Date.parse(`${point.date}T00:00:00Z`));
  const start = times[0]!;
  const span = times[times.length - 1]! - start;
  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  // Tudo no mesmo dia: espaça os pontos por igual em vez de empilhá-los.
  const x = (index: number) =>
    PAD.left + (span > 0 ? (times[index]! - start) / span : index / (points.length - 1)) * plotW;
  const y = (kg: number) => PAD.top + ((max - kg) / (max - min)) * plotH;
  const coords = points.map((point, index) => [x(index), y(point.weightKg)] as const);
  const shortDate = (date: string) => formatBrDate(date).slice(0, 5);

  return (
    <View
      style={styles.container}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={messages.checkIn.chartLabel(
        formatNumber(first.weightKg),
        formatBrDate(first.date),
        formatNumber(last.weightKg),
        formatBrDate(last.date),
      )}
    >
      {width > 0 && (
        <Svg width={width} height={HEIGHT}>
          {[max, (max + min) / 2, min].map((kg) => (
            <Line
              key={kg}
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(kg)}
              y2={y(kg)}
              stroke={colors.border}
              strokeWidth={1}
            />
          ))}
          {[max, min].map((kg) => (
            <SvgText
              key={`label-${kg}`}
              x={PAD.left - 8}
              y={y(kg) + 4}
              fontSize={12}
              fontFamily={fonts.body}
              fill={colors.textMuted}
              textAnchor="end"
            >
              {`${formatNumber(kg)} kg`}
            </SvgText>
          ))}
          <SvgText
            x={PAD.left}
            y={HEIGHT - 8}
            fontSize={12}
            fontFamily={fonts.body}
            fill={colors.textMuted}
          >
            {shortDate(first.date)}
          </SvgText>
          <SvgText
            x={width - PAD.right}
            y={HEIGHT - 8}
            fontSize={12}
            fontFamily={fonts.body}
            fill={colors.textMuted}
            textAnchor="end"
          >
            {shortDate(last.date)}
          </SvgText>
          <Polyline
            points={coords.map(([px, py]) => `${px},${py}`).join(' ')}
            fill="none"
            stroke={colors.primary}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {coords.map(([px, py], index) => (
            <Circle key={points[index]!.date + index} cx={px} cy={py} r={4} fill={colors.primary} />
          ))}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: HEIGHT, alignSelf: 'stretch' },
});
