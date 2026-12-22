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
  nav: {
    home: 'Início',
    foods: 'Alimentos',
    exercises: 'Exercícios',
    profile: 'Perfil',
  },
  auth: {
    loginTitle: 'Entrar',
  },
  onboarding: {
    profileTitle: 'Meus dados',
    goalTitle: 'Seu objetivo',
    targetsTitle: 'Minhas metas',
    step: (step: number, total: number) => `Passo ${step} de ${total}`,
  },
  comingSoon: {
    title: 'Em construção',
    description: 'Esta tela chega numa próxima fase do projeto.',
  },
  design: {
    title: 'Catálogo de design',
    subtitle: 'Tokens e componentes base (só em desenvolvimento)',
    colors: 'Cores',
    typography: 'Tipografia',
    spacing: 'Espaçamento e cantos',
    buttons: 'Botões',
    fields: 'Campos',
    display: 'Cartões, selos e cabeçalho',
    feedback: 'Estados e avisos',
    session: 'Sessão simulada (navegação)',
    signedOut: 'Sem login',
    needsOnboarding: 'Logado, sem onboarding',
    onboarded: 'Logado, onboarding feito',
    contrastOn: (ratio: string) => `contraste ${ratio}:1`,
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
