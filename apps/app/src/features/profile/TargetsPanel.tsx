import { targetsInputSchema, type DailyTargets } from '@olympia/shared';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type Profile } from '../../lib/api';
import { colors, space } from '../../theme';
import { Badge, Button, ConfirmModal, Text, TextField } from '../../ui';
import { FormAlert } from '../auth/AuthLayout';
import { errorMessage, zodFieldErrors, type FieldErrors } from '../auth/form';
import { useSession } from '../session/session';
import { formatNumber, parseDecimal } from './format';

const t = messages.profile;
const FIELDS = ['kcal', 'proteinG', 'carbsG', 'fatG', 'waterMl'] as const;
const unit = (field: (typeof FIELDS)[number]) =>
  field === 'kcal' ? t.units.kcal : field === 'waterMl' ? t.units.ml : t.units.g;

type Texts = Record<(typeof FIELDS)[number], string>;
const toTexts = (targets: DailyTargets): Texts =>
  Object.fromEntries(FIELDS.map((field) => [field, String(targets[field])])) as Texts;

/**
 * Metas diárias (H06): mostra as metas com o aviso de estimativa, permite fixar
 * valores manuais (com confirmação abaixo da TMB) e voltar ao cálculo automático.
 */
export function TargetsPanel({
  profile,
  onSaved,
  primaryAction,
}: {
  profile: Profile;
  onSaved: (profile: Profile) => void | Promise<void>;
  /** Botão principal mostrado fora do modo de edição (ex.: "Usar essas metas"). */
  primaryAction?: ReactNode;
}) {
  const { client } = useSession();
  const [editing, setEditing] = useState(false);
  const [texts, setTexts] = useState<Texts | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const targets = profile.targets;

  if (!targets) return <Text tone="muted">{t.noTargets}</Text>;

  function startEditing() {
    setTexts(toTexts(targets!));
    setErrors({});
    setAlert(null);
    setEditing(true);
  }

  async function run(action: () => Promise<Profile>) {
    setSaving(true);
    setAlert(null);
    try {
      const saved = await action();
      setEditing(false);
      setConfirming(false);
      await onSaved(saved);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'below_bmr') {
        setConfirming(true);
      } else {
        if (error instanceof ApiError) setErrors(error.fieldErrors);
        setConfirming(false);
        setAlert(errorMessage(error));
      }
    } finally {
      setSaving(false);
    }
  }

  function save(confirmBelowBmr = false) {
    const values = Object.fromEntries(FIELDS.map((field) => [field, parseDecimal(texts![field])]));
    const parsed = targetsInputSchema.safeParse({ ...values, confirmBelowBmr });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    void run(() => client.setTargets(parsed.data));
  }

  return (
    <View style={styles.container}>
      <Badge
        label={profile.targetsMode === 'auto' ? t.modeAuto : t.modeManual}
        tone={profile.targetsMode === 'auto' ? 'info' : 'primary'}
      />
      {editing ? (
        FIELDS.map((field) => (
          <TextField
            key={field}
            label={`${t.targets[field]} (${unit(field)})`}
            value={texts![field]}
            onChangeText={(text) => setTexts({ ...texts!, [field]: text })}
            error={errors[field]}
            keyboardType="number-pad"
            inputMode="numeric"
          />
        ))
      ) : (
        <View style={styles.list} accessibilityRole="list">
          {FIELDS.map((field) => (
            <View
              key={field}
              style={styles.row}
              accessibilityLabel={`${t.targets[field]}: ${formatNumber(targets[field])} ${unit(field)} ${t.perDay}`}
            >
              <Text>{t.targets[field]}</Text>
              <Text variant="bodyStrong">
                {formatNumber(targets[field])} {unit(field)}
              </Text>
            </View>
          ))}
        </View>
      )}
      <Text variant="caption">{t.estimateNotice}</Text>
      {alert && <FormAlert tone="danger" message={alert} />}
      {editing ? (
        <>
          <Button label={t.saveTargets} onPress={() => save()} loading={saving} fullWidth />
          <Button
            label={t.cancelEdit}
            variant="ghost"
            onPress={() => setEditing(false)}
            fullWidth
          />
        </>
      ) : (
        <>
          {primaryAction}
          <Button label={t.editTargets} variant="secondary" onPress={startEditing} fullWidth />
          {profile.targetsMode === 'manual' && (
            <Button
              label={t.backToAuto}
              variant="ghost"
              onPress={() => void run(() => client.useAutoTargets())}
              loading={saving}
              fullWidth
            />
          )}
        </>
      )}
      <ConfirmModal
        visible={confirming}
        title={t.belowBmrTitle}
        message={t.belowBmrMessage(formatNumber(profile.bmr))}
        confirmLabel={t.belowBmrConfirm}
        loading={saving}
        onConfirm={() => save(true)}
        onCancel={() => setConfirming(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.sm },
  list: { gap: space.xs },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
