import { Modal, StyleSheet, View } from 'react-native';
import { messages } from '../i18n/pt-BR';
import { colors, radius, shadow, space } from '../theme';
import { Button } from './Button';
import { Text } from './Text';

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Modal de confirmação para ações importantes ou destrutivas. */
export function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel = messages.common.confirm,
  cancelLabel = messages.common.cancel,
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal accessibilityRole="alert">
          <Text variant="heading">{title}</Text>
          <Text tone="muted">{message}</Text>
          <View style={styles.actions}>
            <Button label={cancelLabel} onPress={onCancel} variant="ghost" disabled={loading} />
            <Button
              label={confirmLabel}
              onPress={onConfirm}
              variant={destructive ? 'danger' : 'primary'}
              loading={loading}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.md,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: radius.md * 1.5,
    padding: space.md,
    gap: space.sm,
    width: '100%',
    maxWidth: 420,
    ...shadow.card,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: space.xs,
    marginTop: space.xs,
  },
});
