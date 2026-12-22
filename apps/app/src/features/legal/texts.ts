// Textos legais versionados (ADR-017). RASCUNHO escrito pelo agente: precisa de revisão jurídica
// do responsável antes da publicação. Mudou o texto? Atualize TERMS_VERSION no pacote shared.

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

export const termsOfUse: LegalSection[] = [
  {
    title: '1. O que é o Olympia',
    paragraphs: [
      'O Olympia é um aplicativo para registrar alimentação, água e treinos e acompanhar a sua evolução. Ele é um apoio para organizar seus hábitos.',
      'O Olympia não substitui nutricionista, médico ou educador físico. As metas são estimativas calculadas por fórmulas conhecidas e podem não servir para o seu caso.',
    ],
  },
  {
    title: '2. Quem pode usar',
    paragraphs: [
      'O Olympia é só para maiores de 18 anos. Ao criar a conta, você confirma que tem 18 anos ou mais.',
    ],
  },
  {
    title: '3. Sua conta',
    paragraphs: [
      'Você é responsável por manter sua senha em segredo e pelas informações que registra.',
      'Você pode excluir sua conta quando quiser. A exclusão apaga seus dados de forma definitiva.',
    ],
  },
  {
    title: '4. Uso adequado',
    paragraphs: [
      'Não use o Olympia para atividades ilegais nem tente acessar dados de outras pessoas ou atrapalhar o funcionamento do serviço.',
    ],
  },
  {
    title: '5. Disponibilidade',
    paragraphs: [
      'Fazemos o possível para manter o serviço no ar, mas podem ocorrer interrupções para manutenção ou por falhas técnicas.',
    ],
  },
  {
    title: '6. Mudanças nestes termos',
    paragraphs: [
      'Se os termos mudarem, avisaremos no aplicativo e pediremos um novo aceite antes de você continuar.',
    ],
  },
];

export const privacyPolicy: LegalSection[] = [
  {
    title: '1. Quais dados coletamos',
    paragraphs: [
      'Dados de conta: nome, e-mail e senha (guardada só como código irreversível).',
      'Dados de saúde, que você informa: data de nascimento, sexo, altura, peso, medidas, nível de atividade, objetivo, alimentação, água e treinos.',
      'Não coletamos localização nem telefone.',
    ],
  },
  {
    title: '2. Para que usamos',
    paragraphs: [
      'Para calcular suas metas, mostrar seus registros e sua evolução. Os dados de saúde são tratados com o seu consentimento específico (LGPD, art. 11).',
      'Não vendemos nem compartilhamos seus dados com terceiros para publicidade.',
    ],
  },
  {
    title: '3. Como protegemos',
    paragraphs: [
      'A conexão é sempre criptografada (HTTPS). Os dados de saúde mais sensíveis são criptografados também no banco de dados.',
      'Cópias de segurança são feitas diariamente e guardadas por 7 dias.',
    ],
  },
  {
    title: '4. Seus direitos',
    paragraphs: [
      'Você pode ver e corrigir seus dados no aplicativo e excluir sua conta a qualquer momento. A exclusão é definitiva; as cópias de segurança são descartadas em até 7 dias.',
      'Você pode retirar o consentimento dos dados de saúde excluindo a conta, já que o aplicativo não funciona sem eles.',
    ],
  },
  {
    title: '5. Contato',
    paragraphs: ['Dúvidas sobre privacidade: [e-mail de contato a definir pelo responsável].'],
  },
];
