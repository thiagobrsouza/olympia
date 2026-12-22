import { TERMS_VERSION } from '@olympia/shared';
import type { Href } from 'expo-router';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, apiClient, type ApiClient, type Me, type OnboardingStep } from '../../lib/api';
import { HOME_HREF } from '../shell/routes';

export type { OnboardingStep };

export interface SessionUser {
  name: string;
  email: string;
  emailVerified: boolean;
  /** Passo do onboarding em que a pessoa parou; "done" libera as abas. */
  onboardingStep: OnboardingStep;
  /** Falta aceitar os termos vigentes (primeiro acesso pelo Google, ADR-017). */
  needsConsent?: boolean;
}

export type Session =
  { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: SessionUser };

/** Áreas do app, uma por grupo de rotas: (auth), aceites, onboarding e (tabs). */
export type Area = 'auth' | 'consent' | 'onboarding' | 'app';

/**
 * Guarda de rota: diz para onde mandar a pessoa que tenta abrir uma área,
 * ou null se ela pode ficar. Sem sessão → Entrar; onboarding pendente → passo
 * em que parou; tudo pronto → Início.
 */
export function resolveRedirect(session: Session, area: Area): Href | null {
  if (session.status === 'loading') return null;
  if (session.status === 'signedOut') return area === 'auth' ? null : '/login';
  if (session.user.needsConsent) return area === 'consent' ? null : '/consent';
  const step = session.user.onboardingStep;
  if (step !== 'done') return area === 'onboarding' ? null : (`/onboarding/${step}` as Href);
  return area === 'app' ? null : HOME_HREF;
}

/** Aceitou os dois termos da versão vigente? */
const hasCurrentConsents = (me: Me) =>
  (['terms', 'health_data'] as const).every((kind) =>
    me.consents.some((consent) => consent.kind === kind && consent.version === TERMS_VERSION),
  );

const toUser = (me: Me): SessionUser => ({
  name: me.name,
  email: me.email,
  emailVerified: me.emailVerified,
  onboardingStep: me.onboardingStep,
  needsConsent: !hasCurrentConsents(me),
});

interface SessionContextValue {
  session: Session;
  client: ApiClient;
  /** Troca a sessão direto (usado pelo catálogo de design e por testes). */
  setSession: (session: Session) => void;
  /** Entra com e-mail e senha; erros da API sobem como ApiError. */
  signIn: (email: string, password: string) => Promise<void>;
  /** Entra com o ID token do Google (H04); primeiro acesso vai para os aceites. */
  signInWithGoogle: (idToken: string) => Promise<void>;
  /** Sai: revoga no servidor e apaga os dados do aparelho (H02). */
  signOut: () => Promise<void>;
  /** Recarrega os dados da conta (ex.: depois de confirmar o e-mail). */
  reloadUser: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * Sessão do app. Ao abrir, tenta recuperar a sessão guardada (refresh token);
 * com `initialSession`, começa direto nela (testes e catálogo).
 */
export function SessionProvider({
  children,
  client = apiClient,
  initialSession,
}: {
  children: ReactNode;
  client?: ApiClient;
  initialSession?: Session;
}) {
  const [session, setSession] = useState<Session>(initialSession ?? { status: 'loading' });
  const restoring = initialSession === undefined;

  useEffect(() => {
    client.setUnauthorizedHandler(() => setSession({ status: 'signedOut' }));
    return () => client.setUnauthorizedHandler(null);
  }, [client]);

  useEffect(() => {
    if (!restoring) return;
    let active = true;
    void client
      .restore()
      .then(
        (ok) => (ok ? client.me() : null),
        // Sem internet ao abrir: entra com a conta guardada no aparelho (H18).
        (error: unknown) => (error instanceof ApiError && error.isNetwork ? client.me() : null),
      )
      .then(
        (me) => me,
        () => null,
      )
      .then((me) => {
        if (active)
          setSession(me ? { status: 'signedIn', user: toUser(me) } : { status: 'signedOut' });
      });
    return () => {
      active = false;
    };
  }, [client, restoring]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await client.login(email, password);
      setSession({ status: 'signedIn', user: toUser(await client.me()) });
    },
    [client],
  );

  const signInWithGoogle = useCallback(
    async (idToken: string) => {
      await client.googleSignIn(idToken);
      setSession({ status: 'signedIn', user: toUser(await client.me()) });
    },
    [client],
  );

  const signOut = useCallback(async () => {
    await client.logout();
    setSession({ status: 'signedOut' });
  }, [client]);

  const reloadUser = useCallback(async () => {
    const me = await client.me();
    setSession({ status: 'signedIn', user: toUser(me) });
  }, [client]);

  const value = useMemo(
    () => ({ session, client, setSession, signIn, signInWithGoogle, signOut, reloadUser }),
    [session, client, signIn, signInWithGoogle, signOut, reloadUser],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionContextValue {
  const context = use(SessionContext);
  if (!context) throw new Error('useSession precisa estar dentro de <SessionProvider>.');
  return context;
}
