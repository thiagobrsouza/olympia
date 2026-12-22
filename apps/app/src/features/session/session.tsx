import type { Href } from 'expo-router';
import { createContext, use, useMemo, useState, type ReactNode } from 'react';
import { HOME_HREF } from '../shell/routes';

/** Passo do onboarding em que a pessoa parou (users.onboarding_step); "done" libera as abas. */
export type OnboardingStep = 'profile' | 'goal' | 'targets' | 'done';

export interface SessionUser {
  name: string;
  onboardingStep: OnboardingStep;
}

export type Session =
  { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: SessionUser };

/** Áreas do app, uma por grupo de rotas: (auth), onboarding e (tabs). */
export type Area = 'auth' | 'onboarding' | 'app';

/**
 * Guarda de rota: diz para onde mandar a pessoa que tenta abrir uma área,
 * ou null se ela pode ficar. Sem sessão → Entrar; onboarding pendente → passo
 * em que parou; tudo pronto → Início.
 */
export function resolveRedirect(session: Session, area: Area): Href | null {
  if (session.status === 'loading') return null;
  if (session.status === 'signedOut') return area === 'auth' ? null : '/login';
  const step = session.user.onboardingStep;
  if (step !== 'done') return area === 'onboarding' ? null : (`/onboarding/${step}` as Href);
  return area === 'app' ? null : HOME_HREF;
}

interface SessionContextValue {
  session: Session;
  setSession: (session: Session) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * Guarda a sessão em memória. A restauração (refresh token) e o login
 * chegam na T021; até lá a sessão começa sem login.
 */
export function SessionProvider({
  children,
  initialSession = { status: 'signedOut' },
}: {
  children: ReactNode;
  initialSession?: Session;
}) {
  const [session, setSession] = useState<Session>(initialSession);
  const value = useMemo(() => ({ session, setSession }), [session]);
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionContextValue {
  const context = use(SessionContext);
  if (!context) throw new Error('useSession precisa estar dentro de <SessionProvider>.');
  return context;
}
