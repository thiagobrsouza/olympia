import { CircleAlert, CircleCheck, Info } from 'lucide-react-native';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { messages } from '../i18n/pt-BR';
import { colors, radius, shadow, space } from '../theme';
import { Text } from './Text';

export type ToastTone = 'success' | 'danger' | 'info';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  duration: number;
}

interface ToastContextValue {
  show: (message: string, options?: { tone?: ToastTone; duration?: number }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const icons = { success: CircleCheck, danger: CircleAlert, info: Info } as const;
const toneColor: Record<ToastTone, string> = {
  success: colors.success,
  danger: colors.danger,
  info: colors.info,
};

let nextId = 1;

/** Provedor de avisos (toasts). Envolva o app uma vez, no layout raiz. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const show = useCallback<ToastContextValue['show']>((message, options) => {
    const item = {
      id: nextId++,
      message,
      tone: options?.tone ?? 'success',
      duration: options?.duration ?? 4000,
    };
    setItems((current) => [...current.slice(-2), item]);
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext value={value}>
      {children}
      <View style={styles.stack} pointerEvents="box-none">
        {items.map((item) => (
          <ToastView key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </View>
    </ToastContext>
  );
}

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(item.id), item.duration);
    return () => clearTimeout(timer);
  }, [item, onDismiss]);

  const Icon = icons[item.tone];
  return (
    <Pressable
      onPress={() => onDismiss(item.id)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityHint={messages.ui.dismissToast}
      style={[styles.toast, { borderLeftColor: toneColor[item.tone] }]}
    >
      <Icon size={22} color={toneColor[item.tone]} accessibilityElementsHidden />
      <Text style={styles.message}>{item.message}</Text>
    </Pressable>
  );
}

/** Mostra avisos rápidos: const toast = useToast(); toast.show('Salvo!'). */
export function useToast(): ToastContextValue {
  const context = use(ToastContext);
  if (!context) throw new Error('useToast precisa estar dentro de <ToastProvider>.');
  return context;
}

const styles = StyleSheet.create({
  stack: {
    position: 'absolute',
    left: space.sm,
    right: space.sm,
    bottom: space.lg,
    alignItems: 'center',
    gap: space.xs,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderLeftWidth: 6,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    ...shadow.card,
  },
  message: { flex: 1 },
});
