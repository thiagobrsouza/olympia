// Onboarding em 3 passos (H05, H06): meus dados → objetivo → minhas metas.
// Cada passo é salvo na API; quem sai no meio volta para o passo em que parou.
import type { Goal } from '@olympia/shared';
import { Redirect, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type Profile } from '../../lib/api';
import { Button, ErrorState, Loading } from '../../ui';
import { AuthLayout, FormAlert } from '../auth/AuthLayout';
import { errorMessage, type FieldErrors } from '../auth/form';
import { GoalPicker } from '../profile/GoalPicker';
import {
  ProfileFields,
  profileValues,
  validateProfile,
  type ProfileFormValues,
} from '../profile/ProfileFields';
import { TargetsPanel } from '../profile/TargetsPanel';
import { useProfile } from '../profile/useProfile';
import { useSession } from '../session/session';

const t = messages.onboarding;

/** Carrega o perfil e só mostra o passo quando ele estiver pronto. */
function WithProfile({ children }: { children: (profile: Profile | null) => ReactNode }) {
  const { state, reload } = useProfile();
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState onRetry={reload} />;
  return children(state.profile);
}

export function OnboardingProfileScreen() {
  return <WithProfile>{(profile) => <ProfileStep profile={profile} />}</WithProfile>;
}

function ProfileStep({ profile }: { profile: Profile | null }) {
  const router = useRouter();
  const { client } = useSession();
  const [values, setValues] = useState<ProfileFormValues>(profileValues(profile));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setAlert(null);
    const result = validateProfile(values, { withWeight: true });
    if (result.errors) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await client.saveProfile(result.data);
      router.push('/onboarding/goal');
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      setAlert(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthLayout title={t.profileTitle} subtitle={`${t.step(1, 3)} · ${t.profileSubtitle}`}>
      <ProfileFields values={values} onChange={setValues} errors={errors} weightEditable />
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.next} onPress={submit} loading={saving} fullWidth />
    </AuthLayout>
  );
}

export function OnboardingGoalScreen() {
  return (
    <WithProfile>
      {(profile) =>
        profile ? <GoalStep profile={profile} /> : <Redirect href="/onboarding/profile" />
      }
    </WithProfile>
  );
}

function GoalStep({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { client } = useSession();
  const [goal, setGoal] = useState<Goal | null>(profile.goal);
  const [error, setError] = useState<string | undefined>();
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!goal) {
      setError('Escolha um objetivo.');
      return;
    }
    setError(undefined);
    setAlert(null);
    setSaving(true);
    try {
      const { sex, birthDate, heightCm, activityLevel } = profile;
      await client.saveProfile({ sex, birthDate, heightCm, activityLevel, goal });
      router.push('/onboarding/targets');
    } catch (failure) {
      setAlert(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthLayout title={t.goalTitle} subtitle={`${t.step(2, 3)} · ${t.goalSubtitle}`}>
      <GoalPicker value={goal} onChange={setGoal} error={error} />
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.next} onPress={submit} loading={saving} fullWidth />
      <Button
        label={t.back}
        variant="ghost"
        onPress={() => router.navigate('/onboarding/profile')}
        fullWidth
      />
    </AuthLayout>
  );
}

export function OnboardingTargetsScreen() {
  return (
    <WithProfile>
      {(profile) =>
        !profile ? (
          <Redirect href="/onboarding/profile" />
        ) : !profile.goal ? (
          <Redirect href="/onboarding/goal" />
        ) : (
          <TargetsStep profile={profile} />
        )
      }
    </WithProfile>
  );
}

function TargetsStep({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { client, reloadUser } = useSession();
  const [finishing, setFinishing] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);

  // Concluído o onboarding, a sessão passa a "done" e a guarda leva ao Início.
  async function finish() {
    setAlert(null);
    setFinishing(true);
    try {
      await client.useAutoTargets();
      await reloadUser();
    } catch (error) {
      setAlert(errorMessage(error));
      setFinishing(false);
    }
  }

  return (
    <AuthLayout title={t.targetsTitle} subtitle={`${t.step(3, 3)} · ${t.targetsSubtitle}`}>
      <TargetsPanel
        profile={profile}
        onSaved={() => reloadUser()}
        primaryAction={
          <Button label={t.useTargets} onPress={finish} loading={finishing} fullWidth />
        }
      />
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button
        label={t.back}
        variant="ghost"
        onPress={() => router.navigate('/onboarding/goal')}
        fullWidth
      />
    </AuthLayout>
  );
}
