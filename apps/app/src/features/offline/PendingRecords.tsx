import { CloudUpload, TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import type { OutboxItem } from '../../lib/offline';
import { colors, space } from '../../theme';
import { Button, Card, Text, useToast } from '../../ui';
import { useSession } from '../session/session';
import { useOutbox } from './useOffline';

const t = messages.offline;

/**
 * Registros do dia feitos sem internet (H18): "aguardando envio" até a fila sincronizar;
 * se o servidor recusar, mostra o motivo e deixa corrigir ou descartar.
 */
export function PendingRecords({
  date,
  onFix,
}: {
  date: string;
  onFix: (item: OutboxItem) => void;
}) {
  const { client } = useSession();
  const toast = useToast();
  const items = useOutbox().filter((item) => item.date === date);
  if (items.length === 0) return null;

  const discard = async (item: OutboxItem) => {
    await client.outbox.remove(item.id);
    toast.show(t.discarded);
  };

  return (
    <Card title={t.pendingTitle}>
      {items.map((item) => (
        <View key={item.id} style={styles.item}>
          <View style={styles.row}>
            {item.status === 'error' ? (
              <TriangleAlert size={18} color={colors.danger} aria-hidden />
            ) : (
              <CloudUpload size={18} color={colors.textMuted} aria-hidden />
            )}
            <View style={styles.texts}>
              <Text variant="bodyStrong">{item.label}</Text>
              <Text variant="caption" tone={item.status === 'error' ? 'danger' : 'muted'}>
                {item.status === 'error' ? `${t.failed}: ${item.error}` : t.pending}
              </Text>
            </View>
          </View>
          {item.status === 'error' && (
            <View style={styles.actions}>
              <Button
                label={t.fix}
                accessibilityHint={item.label}
                variant="secondary"
                onPress={() => {
                  void client.outbox.remove(item.id);
                  onFix(item);
                }}
              />
              <Button
                label={t.discard}
                accessibilityHint={item.label}
                variant="ghost"
                onPress={() => void discard(item)}
              />
            </View>
          )}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  item: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  texts: { flex: 1, gap: space.xs / 2 },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
});
