// Todos os textos da interface (08-rnf: centralizados para tradução futura). Tom informal e próximo.
export const messages = {
  appName: 'Olympia',
  tagline: 'Comida, água e treino, tudo num lugar só.',
  common: {
    loading: 'Carregando…',
    tryAgain: 'Tentar de novo',
  },
  health: {
    title: 'Status do sistema',
    checking: 'Verificando a conexão…',
    allGood: 'API ok · banco ok',
    dbDown: 'A API respondeu, mas o banco está fora do ar.',
    unreachable: 'Não consegui falar com o servidor. Confere sua conexão?',
  },
} as const;

export type Messages = typeof messages;
