import { Plus, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { messages } from '../../i18n/pt-BR';
import { colors, contrastRatio, radius, space } from '../../theme';
import { useSession, type Session } from '../session/session';
import { HOME_HREF } from '../shell/routes';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmModal,
  DataList,
  EmptyState,
  ErrorState,
  Loading,
  PageHeader,
  Pagination,
  Select,
  Text,
  TextField,
  useToast,
  type TextVariant,
} from '../../ui';

const t = messages.design;
/** Pessoa fictícia para simular a navegação sem a API. */
const DEMO_USER = { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true };
const typography: TextVariant[] = [
  'display',
  'title',
  'heading',
  'body',
  'bodyStrong',
  'label',
  'caption',
];
const goals = [
  { label: 'Perder peso', value: 'lose' },
  { label: 'Manter', value: 'maintain' },
  { label: 'Ganhar massa', value: 'gain' },
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

/** Catálogo visual dos tokens e componentes base (03-design: validação visual rápida). */
export function DesignCatalog() {
  const toast = useToast();
  const router = useRouter();
  const { setSession } = useSession();
  const simulate = (session: Session) => {
    setSession(session);
    router.replace(HOME_HREF);
  };
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<(typeof goals)[number]['value'] | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [page, setPage] = useState(1);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <Section title={t.session}>
        <View style={styles.wrap}>
          <Button
            label={t.signedOut}
            variant="secondary"
            onPress={() => simulate({ status: 'signedOut' })}
          />
          <Button
            label={t.needsOnboarding}
            variant="secondary"
            onPress={() =>
              simulate({ status: 'signedIn', user: { ...DEMO_USER, onboardingStep: 'goal' } })
            }
          />
          <Button
            label={t.onboarded}
            variant="secondary"
            onPress={() =>
              simulate({ status: 'signedIn', user: { ...DEMO_USER, onboardingStep: 'done' } })
            }
          />
        </View>
      </Section>

      <Section title={t.colors}>
        <View style={styles.swatches}>
          {Object.entries(colors).map(([token, value]) => (
            <View key={token} style={styles.swatch}>
              <View style={[styles.swatchColor, { backgroundColor: value }]} />
              <Text variant="label">{token}</Text>
              <Text variant="caption">{value}</Text>
              {value.startsWith('#') && (
                <Text variant="caption">
                  {t.contrastOn(contrastRatio(value, colors.surface).toFixed(2))}
                </Text>
              )}
            </View>
          ))}
        </View>
      </Section>

      <Section title={t.typography}>
        {typography.map((variant) => (
          <Text key={variant} variant={variant}>
            {variant}: Comida, água e treino
          </Text>
        ))}
      </Section>

      <Section title={t.spacing}>
        {Object.entries(space).map(([token, value]) => (
          <View key={token} style={styles.spaceRow}>
            <Text variant="caption" style={styles.spaceLabel}>
              {token} ({value})
            </Text>
            <View style={[styles.spaceBar, { width: value * 3 }]} />
          </View>
        ))}
        <Text variant="caption">radius.md = {radius.md}</Text>
      </Section>

      <Section title={t.buttons}>
        <View style={styles.wrap}>
          <Button label="Primário" icon={Plus} onPress={() => toast.show('Primário')} />
          <Button label="Secundário" variant="secondary" onPress={() => {}} />
          <Button label="Fantasma" variant="ghost" onPress={() => {}} />
          <Button label="Perigo" variant="danger" icon={Trash2} onPress={() => {}} />
          <Button label="Desabilitado" disabled onPress={() => {}} />
          <Button label="Carregando" loading onPress={() => {}} />
        </View>
      </Section>

      <Section title={t.fields}>
        <TextField
          label="Nome"
          value={name}
          onChangeText={setName}
          helper="Como quer ser chamado?"
          required
        />
        <TextField label="E-mail" value="ana@" onChangeText={() => {}} error="E-mail inválido" />
        <Select label="Objetivo" value={goal} options={[...goals]} onChange={setGoal} />
        <Checkbox label="Aceito os Termos de Uso" checked={accepted} onChange={setAccepted} />
      </Section>

      <Section title={t.display}>
        <Card title="Água de hoje">
          <Text>1.250 ml de 2.800 ml</Text>
          <View style={styles.wrap}>
            <Badge label="Neutro" />
            <Badge label="Meta batida" tone="success" />
            <Badge label="Atenção" tone="warning" />
            <Badge label="Erro" tone="danger" />
            <Badge label="Info" tone="info" />
            <Badge label="Meu" tone="primary" />
          </View>
        </Card>
        <Pagination page={page} totalPages={4} onChange={setPage} />
      </Section>

      <Section title={t.feedback}>
        <Card>
          <Loading />
        </Card>
        <Card>
          <EmptyState
            title="Nenhuma refeição hoje"
            description="Que tal registrar seu café da manhã?"
            action={{
              label: 'Registrar',
              onPress: () => toast.show('Vamos lá!', { tone: 'info' }),
            }}
          />
        </Card>
        <Card>
          <ErrorState onRetry={() => toast.show('Tentando de novo…', { tone: 'info' })} />
        </Card>
        <Card title="Lista">
          <DataList
            data={['Arroz branco cozido', 'Feijão carioca cozido']}
            keyExtractor={(item) => item}
            renderItem={(item) => <Text>{item}</Text>}
          />
        </Card>
        <View style={styles.wrap}>
          <Button
            label="Mostrar erro"
            variant="secondary"
            onPress={() => toast.show('Não deu para salvar.', { tone: 'danger' })}
          />
          <Button
            label="Abrir confirmação"
            variant="secondary"
            onPress={() => setConfirmOpen(true)}
          />
        </View>
        <ConfirmModal
          visible={confirmOpen}
          title="Excluir alimento?"
          message="Registros antigos continuam com os valores de quando foram feitos."
          confirmLabel="Excluir"
          destructive
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            toast.show('Alimento excluído.');
          }}
        />
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: space.md,
    gap: space.lg,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
  section: { gap: space.sm },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { width: 150, gap: 2 },
  swatchColor: {
    height: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  spaceRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  spaceLabel: { width: 72 },
  spaceBar: { height: 12, borderRadius: radius.pill, backgroundColor: colors.primary },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' },
});
