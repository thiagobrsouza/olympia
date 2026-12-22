// Todos os textos da interface (08-rnf: centralizados para tradução futura). Tom informal e próximo.
export const messages = {
  appName: 'Olympia',
  tagline: 'Comida, água e treino, tudo num lugar só.',
  common: {
    loading: 'Carregando…',
    tryAgain: 'Tentar de novo',
    confirm: 'Confirmar',
    cancel: 'Cancelar',
    close: 'Fechar',
    back: 'Voltar',
    select: 'Selecionar',
  },
  ui: {
    errorTitle: 'Ops, algo deu errado',
    genericError: 'Não deu para carregar agora. Confere sua conexão e tenta de novo.',
    emptyTitle: 'Nada por aqui ainda',
    previousPage: 'Página anterior',
    nextPage: 'Próxima página',
    pageOf: (page: number, total: number) => `Página ${page} de ${total}`,
    selectPlaceholder: 'Escolha uma opção',
    requiredSuffix: ' (obrigatório)',
    dismissToast: 'Toque para fechar o aviso',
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
