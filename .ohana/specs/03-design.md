# 03. Design e experiência

> Como o produto deve parecer e se comportar. Escolha um modelo de estilo pronto e ajuste a ficha, ou traga telas feitas em ferramentas externas.

## Qual a situação do design hoje?

Usar um modelo de estilo do kit (sem ferramenta externa)

## Modelo de estilo

Acolhedor

## Densidade das telas

Usar a do modelo

## Cantos de botões e cards

Usar os do modelo

## Navegação principal

Barra de abas inferior com 4 itens: **Início, Alimentos, Exercícios, Perfil**. Na web larga (≥ 1024 px), a mesma navegação vira barra lateral. Botão "+" no Início para registrar alimento, água ou treino. ([ADR-014](../decisoes.md#adr-014-design-navegação-ícones-componentes-fontes-gráficos-e-contraste))

## Conjunto de ícones

Lucide (`lucide-react-native`), traço arredondado. ([ADR-014](../decisoes.md#adr-014-design-navegação-ícones-componentes-fontes-gráficos-e-contraste))

## Telas principais (uma por linha, com o que cada uma mostra)

- Login: e-mail ou possibilidade de usar google/facebook
- Minhas informações: informações do usuário, dados, históricos
- Tela inicial: gráfico mostrando os macronutrientes até o momento por dia, consumo de água, adição de comida. Inclusão de exercícios
- Alimentos: divididos por tipos, inclusive os particulares cadastrados pelo usuário
- Exercícios: opcional para o usuário poder gerenciar seus exercícios, cargas etc

## Sensação que a interface deve passar

- Amigável / acolhedor

## Sites ou apps de referência (e o que você gosta neles)

Nenhuma referência externa: o design system desta spec é a referência. ([ADR-014](../decisoes.md#adr-014-design-navegação-ícones-componentes-fontes-gráficos-e-contraste))

## Tema de cores

Claro

## Dispositivos-alvo

- Celular primeiro (mobile first)

## Biblioteca de componentes

Componentes próprios sobre os primitivos do React Native, com tokens em `apps/app/src/theme/`. Gráficos desenhados com `react-native-svg`. ([ADR-014](../decisoes.md#adr-014-design-navegação-ícones-componentes-fontes-gráficos-e-contraste))

## Acessibilidade

WCAG 2.2 nível AA (recomendado)

## Diretrizes para o agente

- Siga o design system desta spec (modelo "Acolhedor"). Ele já está aprovado: não precisa propor outro.
- Crie uma página interna de catálogo (ex.: rota /_design, só em desenvolvimento) mostrando cores, tipografia e todos os componentes base, para validação visual rápida.
- Crie componentes reutilizáveis e tokens de design (cores, fontes, espaçamentos) centralizados, nunca valores soltos no código.

## Design system

Baseado no modelo **Acolhedor** do kit (Suave e amigável. Saúde, educação, serviços para pessoas), com cores/fontes da identidade visual (04-identidade.md) substituindo as do modelo.
Implemente estes valores como tokens (variáveis CSS ou tema da biblioteca). Nenhuma cor, fonte ou espaçamento solto no código.

| Token | Valor | Uso |
|---|---|---|
| `color-primary` | #C93612 | Botão primário (texto branco, 5,22:1), gráficos e destaques |
| `color-primary-strong` | #A62C0F | Links, texto e ícones em vermelho, anel de foco (6,55:1 no fundo) |
| `color-secondary` | #06B885 | Verde da marca: superfícies grandes e decoração (não usar para texto: 2,56:1) |
| `color-secondary-strong` | #04815D | Botão secundário (texto branco, 4,88:1) e texto em verde (4,55:1 no fundo) |
| `chart-red`, `chart-green`, `chart-blend` | #C93612, #06A97A, #C38913 | Gráficos do painel, alternando as duas cores e a mescla (todas ≥ 3:1 sobre branco) |
| `color-bg` | #FAF6F5 | Fundo da página |
| `color-surface` | #FFFFFF | Cards, modais, menus |
| `color-text` | #1F2A24 | Texto principal |
| `color-text-muted` | #5E6B64 | Texto de apoio, legendas |
| `color-border` | #EDE3E0 | Bordas, divisórias e trilho das barras |
| `color-success` | #15803D | Sucesso (ajustado de #16A34A para 5,02:1) |
| `color-warning` | #B45309 | Aviso (ajustado de #D97706 para 5,02:1) |
| `color-danger` | #DC2626 | Erro, ações destrutivas |
| `color-info` | #0369A1 | Informação (ajustado de #0284C7 para 5,93:1) |
| `font` | Inter para textos, Poppins para títulos | Tipografia (Google Fonts ou fonte local) |
| `radius` | 12px | Cantos de botões, campos e cards |
| `space` | 8, 16, 24, 32, 48 px | Escala de espaçamento (densidade espaçosa) |
| `shadow` | Suave | Elevação de cards e menus |

Paleta trocada em 24/12/2026 a pedido do responsável ([ADR-036](../decisoes.md#adr-036-nova-paleta-fundo-faf6f5-principal-c93612-e-verde-06b885)); contraste conferido por teste automático (`theme/contrast.test.ts`). Os cartões do Início têm uma faixa no topo que alterna vermelho e verde. Cabeçalho das listas (Alimentos e Exercícios): título em cima e os botões grandes de cadastro embaixo.

Contraste verificado em 22/12/2026 (WCAG AA 4,5:1 para texto normal): os tons de primário-forte, sucesso, aviso e informação foram ajustados; `color-text` (14,4:1), `color-text-muted` (5,41:1) e `color-danger` (4,83:1) já atendiam. Também: alvo de toque mínimo 44×44 pt, foco sempre visível, rótulos de acessibilidade em ícones e gráficos (com o valor em texto).

**Layout de referência:** Navegação simples com poucos itens, textos curtos e diretos, mensagens de ajuda visíveis.

**Estilo dos componentes:** Botões grandes e arredondados, ícones arredondados, estados vazios com ilustração e orientação.

**Componentes base** (criar ou tematizar antes das telas): botão (primário, secundário, fantasma, perigo), campo de texto, seleção, caixa de marcação, tabela com estado vazio e carregamento, card, modal de confirmação, aviso (toast), selo de status, paginação, menu de navegação, cabeçalho de página.

**Estados obrigatórios em toda tela:** carregando, vazio (com orientação do que fazer), erro (com ação para tentar de novo) e sucesso.

## Mapa de telas

Rotas do Expo Router (as mesmas no celular e na web). Entre parênteses, as histórias atendidas (02-funcionalidades.md).

```mermaid
flowchart TD
  subgraph Publico[Sem login]
    L[Entrar] --> C[Criar conta]
    L --> R[Recuperar senha]
    R --> RN[Nova senha]
    C --> T[Termos e privacidade]
    L --> G[Google]
  end
  subgraph Onb[Onboarding]
    O1[Meus dados] --> O2[Objetivo] --> O3[Minhas metas]
  end
  L --> Onb
  C --> Onb
  G --> Onb
  Onb --> I
  subgraph Abas[Abas]
    I[Início]
    A[Alimentos]
    E[Exercícios]
    P[Perfil]
  end
  I --> AR[Registrar alimento]
  I --> AG[Registrar água]
  I --> TR[Registrar treino]
  I --> CK[Check-in]
  A --> AD[Detalhe do alimento] --> AR
  A --> AF[Meu alimento: novo/editar]
  A --> RP[Refeição padrão: nova/editar] --> AR
  E --> EF[Exercício: novo/editar]
  E --> EH[Histórico do exercício]
  E --> TR
  P --> PD[Meus dados e metas]
  P --> CK
  P --> HI[Histórico e evolução]
  P --> PV[Privacidade e excluir conta]
```

| # | Tela | Rota | O que mostra | Histórias |
|---|---|---|---|---|
| 1 | Entrar | `/(auth)/login` | Logo, e-mail e senha, "Entrar com Google", links para criar conta e recuperar senha | H02, H04 |
| 2 | Criar conta | `/(auth)/register` | Nome, e-mail, senha, confirmação de idade, 2 aceites separados | H01 |
| 3 | Recuperar senha / nova senha | `/(auth)/forgot`, `/reset` | Campo de e-mail; formulário de nova senha via link (`/reset` fica fora do grupo de login: o link funciona mesmo com alguém logado) | H03 |
| 3b | Confirmar e-mail | `/verify-email` | Confirma o e-mail pelo link recebido (fora do grupo de login: funciona logado ou não); link vencido oferece reenvio | H01 |
| 4 | Termos e privacidade | `/legal/terms`, `/legal/privacy` | Textos versionados | H01, H17 |
| 5 | Onboarding: meus dados | `/onboarding/profile` | Sexo, nascimento, altura, peso, nível de atividade (passo 1 de 3) | H05 |
| 6 | Onboarding: objetivo | `/onboarding/goal` | 4 cartões de objetivo (passo 2 de 3) | H06 |
| 7 | Onboarding: minhas metas | `/onboarding/targets` | Metas calculadas, aviso de estimativa, editar (passo 3 de 3) | H06 |
| 8 | Início | `/(tabs)/` | Seletor de data, anel de kcal e saldo, barras de macros, água com atalhos, refeições e treinos do dia, aviso de check-in, botão "+" | H09, H11, H12, H14, H16, H18 |
| 9 | Registrar alimento | `/log/food` (modal) | Busca/escolha do alimento, quantidade, refeição, data, prévia de kcal/macros | H09, H10 |
| 10 | Registrar água | `/log/water` (folha inferior) | Atalhos e valor livre | H11 |
| 11 | Alimentos | `/(tabs)/foods` | Busca, abas "Oficiais", "Meus alimentos", "Minhas refeições"; categorias nas oficiais | H07, H08, H10 |
| 12 | Detalhe do alimento | `/foods/[id]` | Nutrientes por 100 g/porção, fonte TACO, "Registrar" | H07, H09 |
| 13 | Meu alimento | `/foods/custom/[id]` | Formulário de alimento próprio; editar/excluir | H08 (H21) |
| 14 | Refeição padrão | `/meals/[id]` | Nome, itens com quantidades, totais, "Registrar" | H10 |
| 15 | Exercícios | `/(tabs)/exercises` | Meus exercícios, sugestões no estado vazio, treinos recentes, "Registrar treino" | H13, H14 |
| 16 | Exercício | `/exercises/[id]` | Formulário (nome, tipo, MET) e histórico de cargas | H13, H14 |
| 17 | Registrar treino | `/log/workout` | Data, duração, exercícios com séries (reps × kg) ou duração/distância, gasto estimado | H14 |
| 18 | Perfil (Minhas informações) | `/(tabs)/profile` | Resumo (nome, objetivo, metas), atalhos para dados, dados de acesso, check-in, histórico, privacidade, sair | H02, H05, H06, H16, H22 |
| 19 | Meus dados e metas | `/profile/data` | Editar dados do onboarding, objetivo e metas (automáticas/fixadas); o peso aparece só para leitura (muda pelo check-in) | H05, H06 |
| 20 | Check-in | `/profile/check-in` | Peso, nível de atividade, medidas opcionais | H15, H16 |
| 21 | Histórico e evolução | `/profile/history` | Gráfico de peso, lista de check-ins com variações (H20 entra aqui) | H16 (H20) |
| 22 | Privacidade | `/profile/privacy` | Aceites e versões, excluir conta | H17 |
| 23 | Catálogo de design | `/_design` | Tokens e componentes base (só em desenvolvimento) | — |

Estados comuns: aviso "Você está offline" no topo (H18); toast de sucesso/erro; modal de confirmação para ações destrutivas.
