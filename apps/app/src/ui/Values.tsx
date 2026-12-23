import { StyleSheet, View } from 'react-native';
import { Text } from './Text';

/**
 * Valores à direita de uma linha de lista (ex.: "150 kcal" sobre "50 g"): empilhados e sem
 * quebrar, para o nome à esquerda ficar com o resto do espaço.
 */
export function Values({ primary, secondary }: { primary: string; secondary?: string }) {
  return (
    <View style={styles.values}>
      <Text variant="label" nowrap>
        {primary}
      </Text>
      {secondary !== undefined && (
        <Text variant="caption" nowrap>
          {secondary}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  values: { alignItems: 'flex-end', flexShrink: 0 },
});
