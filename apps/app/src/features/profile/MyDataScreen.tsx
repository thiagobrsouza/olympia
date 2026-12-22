import type { Goal } from '@olympia/shared';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type Profile } from '../../lib/api';
import { colors, space } from '../../theme';
import { Button, Card, ErrorState, Loading, PageHeader, useToast } from '../../ui';
import { FormAlert } from '../auth/AuthLayout';
import { errorMessage, type FieldErrors } from '../auth/form';
import { useSession } from '../session/session';
import { HOME_HREF } from '../shell/routes';
import { GoalPicker } from './GoalPicker';
import { ProfileFields, profileValues, validateProfile } from './ProfileFields';
import { TargetsPanel } from './TargetsPanel';
import { useProfile } from './useProfile';

const t = messages.profile;

/** Perfil > Meus dados e metas (H05, H06): editar dados, objetivo e metas. */
export function MyDataScreen() {
  const router = useRouter();
  const { state, reload, replace } = useProfile();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title={t.myData} subtitle={t.myDataSubtitle} onBack={back} />
        {state.status === 'loading' && <Loading />}
        {state.status === 'error' && <ErrorState message={t.loadError} onRetry={reload} />}
        {state.status === 'ready' && !state.profile && (
          // Sem dados ainda: a guarda manda para o onboarding a partir do Início.
          <Redirect href={HOME_HREF} />
        )}
        {state.status === 'ready' && state.profile && (
          <MyDataForm
            key={state.profile.lastCheckInDate}
            profile={state.profile}
            onSaved={replace}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function MyDataForm({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const { client } = useSession();
  const toast = useToast();
  const [values, setValues] = useState(profileValues(profile));
  const [goal, setGoal] = useState<Goal | null>(profile.goal);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setAlert(null);
    const result = validateProfile(values, { withWeight: false });
    if (result.errors) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      onSaved(await client.saveProfile({ ...result.data, ...(goal ? { goal } : {}) }));
      toast.show(t.dataSaved);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      setAlert(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card>
        <ProfileFields
          values={values}
          onChange={setValues}
          errors={errors}
          weightEditable={false}
        />
      </Card>
      <Card title={t.goal}>
        <GoalPicker value={goal} onChange={setGoal} />
      </Card>
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.saveData} onPress={save} loading={saving} fullWidth />
      <Card title={t.dailyTargets}>
        <TargetsPanel
          profile={profile}
          onSaved={(saved) => {
            onSaved(saved);
            toast.show(t.targetsSaved);
          }}
        />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    padding: space.md,
    gap: space.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
});
