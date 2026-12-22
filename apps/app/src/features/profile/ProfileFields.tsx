import {
  ACTIVITY_LEVELS,
  BIOLOGICAL_SEXES,
  profileInputSchema,
  type ActivityLevel,
  type BiologicalSex,
  type ProfileInput,
} from '@olympia/shared';
import { messages } from '../../i18n/pt-BR';
import type { Profile } from '../../lib/api';
import { Select, Text, TextField } from '../../ui';
import { zodFieldErrors, type FieldErrors } from '../auth/form';
import {
  formatBrDate,
  formatNumber,
  maskBrDate,
  parseBrDate,
  parseDecimal,
  toFieldText,
} from './format';

const t = messages.profile;

export interface ProfileFormValues {
  sex: BiologicalSex | null;
  birthDate: string;
  heightCm: string;
  weightKg: string;
  activityLevel: ActivityLevel | null;
}

export const emptyProfileValues: ProfileFormValues = {
  sex: null,
  birthDate: '',
  heightCm: '',
  weightKg: '',
  activityLevel: null,
};

export const profileValues = (profile: Profile | null): ProfileFormValues =>
  profile
    ? {
        sex: profile.sex,
        birthDate: formatBrDate(profile.birthDate),
        heightCm: toFieldText(profile.heightCm),
        weightKg: toFieldText(profile.weightKg),
        activityLevel: profile.activityLevel,
      }
    : emptyProfileValues;

/** Valida no aparelho com as mesmas regras da API (faixas da H05). */
export function validateProfile(
  values: ProfileFormValues,
  { withWeight }: { withWeight: boolean },
): { data: ProfileInput; errors?: undefined } | { data?: undefined; errors: FieldErrors } {
  const birthDate = parseBrDate(values.birthDate);
  const weightKg = parseDecimal(values.weightKg);
  const parsed = profileInputSchema.safeParse({
    sex: values.sex ?? undefined,
    birthDate: birthDate ?? '',
    heightCm: parseDecimal(values.heightCm),
    activityLevel: values.activityLevel ?? undefined,
    ...(withWeight ? { weightKg } : {}),
  });
  const errors = parsed.success ? {} : zodFieldErrors(parsed.error);
  if (!birthDate) errors.birthDate = t.birthDateInvalid;
  if (withWeight && weightKg === undefined) errors.weightKg = 'Informe um número.';
  if (Object.keys(errors).length > 0 || !parsed.success) return { errors };
  return { data: parsed.data };
}

const sexOptions = BIOLOGICAL_SEXES.map((value) => ({ value, label: t.sexes[value] }));
export const activityOptions = ACTIVITY_LEVELS.map((value) => ({
  value,
  ...t.activityLevels[value],
}));

/** Campos de "Meus dados" (H05). O peso é editável só no onboarding; depois, via check-in. */
export function ProfileFields({
  values,
  onChange,
  errors,
  weightEditable,
}: {
  values: ProfileFormValues;
  onChange: (values: ProfileFormValues) => void;
  errors: FieldErrors;
  weightEditable: boolean;
}) {
  const set = <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) =>
    onChange({ ...values, [key]: value });
  const weight = parseDecimal(values.weightKg);
  return (
    <>
      <Select
        label={t.sex}
        value={values.sex}
        options={sexOptions}
        onChange={(value) => set('sex', value)}
        error={errors.sex}
      />
      <TextField
        label={t.birthDate}
        value={values.birthDate}
        onChangeText={(text) => set('birthDate', maskBrDate(text))}
        placeholder={t.birthDatePlaceholder}
        error={errors.birthDate}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={10}
      />
      <TextField
        label={t.heightCm}
        value={values.heightCm}
        onChangeText={(text) => set('heightCm', text)}
        error={errors.heightCm}
        keyboardType="number-pad"
        inputMode="numeric"
      />
      {weightEditable ? (
        <TextField
          label={t.weightKg}
          value={values.weightKg}
          onChangeText={(text) => set('weightKg', text)}
          error={errors.weightKg}
          keyboardType="decimal-pad"
          inputMode="decimal"
        />
      ) : (
        <>
          <Text variant="label">{t.weightKg}</Text>
          <Text>{weight === undefined || Number.isNaN(weight) ? '—' : formatNumber(weight)}</Text>
          <Text variant="caption">{t.weightByCheckIn}</Text>
        </>
      )}
      <Select
        label={t.activityLevel}
        value={values.activityLevel}
        options={activityOptions}
        onChange={(value) => set('activityLevel', value)}
        error={errors.activityLevel}
      />
    </>
  );
}
