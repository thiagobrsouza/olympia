# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.
Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versionamento: [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Corrigido

- Textos quebrando linha no celular (abas, datas, kcal e gramas, peso no histórico): valores não quebram mais, a data fica curta ("21/12"), o botão "Registrar" vira só "+" em telas estreitas e a fonte ampliada do sistema tem teto de 1,4×.
- Botão "Cadastrar alimento meu" agora se chama "Cadastrar personalizado".
- Nova paleta: fundo #FAF6F5, principal #C93612 e verde #06B885 (botão secundário verde), painel alternando as cores (ADR-036).
- Perfil > Dados de acesso: alterar nome, senha (com a atual) e e-mail (com confirmação no e-mail novo); conta só com Google pode criar senha (H22).
- Refeições salvas (lanches combinados) direto do Início: aparecem em "Registrar alimento" e registram todos os itens de uma vez.
- Tocar na data ("Hoje", "Ontem", "21/12") abre um calendário para escolher o dia.
- Alimentos: título em cima e botões de cadastro embaixo, como em Exercícios.
- Produção na VPS no padrão `/srv` com cloudflared: `deploy/vps/` (instalar, atualizar com volta automática, backup para a rotina do servidor), ADR-035. O Caddy confia no `X-Forwarded-For` do túnel.
- Foto da tabela nutricional (H21) em beta: botão desativado com aviso até a leitura funcionar no celular.
- App: chamadas à API desistem após 15 s e mostram erro de conexão (antes, com o servidor fora ou o IP errado, a tela de entrar carregava para sempre).
- `run build:android` no Windows: confere CMake 3.31+ e caminhos longos antes de compilar (evita falhar no fim por caminho com mais de 260 caracteres) e compila só para arm64-v8a.
- `run build:android`: o APK usa o endereço da API que não seja localhost (antes pegava o `PUBLIC_URL` de produção local) e, com `http://` na rede, libera esse tráfego só no APK de teste.
- Cabeçalho da aba Alimentos: no celular, o botão "Cadastrar personalizado" desce para baixo do título em vez de espremê-lo; na barra lateral da web, os nomes das abas voltam a ter espaço do ícone.
- A API passa a liberar PUT, PATCH e DELETE para o app web (CORS).
- O texto buscado em alimentos não aparece mais nos logs da API, que também deixam de registrar o IP de quem fez a requisição.

### Adicionado

- Foto da tabela nutricional (H21): no app, ao cadastrar um alimento, "Ler tabela nutricional" lê o rótulo no próprio celular e pré-preenche porção, calorias e macros para revisar. A foto não é enviada nem guardada. Precisa do APK (não funciona no Expo Go).
- `run build:android` confere JDK 17+ e Android SDK, explica o que falta instalar e gera o APK em `dist/`.
- Produção: backup diário do banco com rotação de 7 dias, guia de instalação, atualização e restauração no README, e imagem da API menor (sem os pacotes do app).

- Especificação, decisões (ADR), plano técnico e tarefas em `.ohana/`.
- Fundação: CLI `run`, monorepo (API Fastify, app Expo, pacote shared), PostgreSQL 18 com migrações, testes com cobertura mínima de 80%, Docker de desenvolvimento e produção, tela "olá mundo" ponta a ponta.
- Design system: componentes base acessíveis, catálogo `/_design` (só em desenvolvimento) e navegação por abas (barra lateral na web larga) com guarda de rota por sessão.
- Conta e autenticação: criar conta com aceites versionados, confirmar e-mail, entrar, sessão que se renova sozinha por até 30 dias, sair e recuperar a senha. Termos de Uso e Política de Privacidade em rascunho para revisão jurídica.
- Perfil e metas: onboarding em 3 passos (meus dados, objetivo, minhas metas) com TMB, gasto diário, macros e água calculados (ADR-011); metas editáveis, com confirmação abaixo da TMB e volta ao cálculo automático. Dados de saúde cifrados no banco.
- Alimentos: catálogo oficial da TACO 4ª ed. (148 itens em 5 categorias), busca sem acento, filtros por categoria, detalhe com a fonte e cadastro, edição e exclusão de alimentos próprios, com aviso quando os macros não batem com as calorias.
- Diário e Início: painel do dia (anel de calorias, saldo, macros, água e refeições), seletor de data até hoje, registrar alimento (g/ml ou porções) e água (atalhos com desfazer), editar e excluir registros, e refeições padrão registradas de uma vez.
- Exercícios e treinos: aba Exercícios com sugestões, exercício com histórico de cargas, Registrar treino com séries e gasto estimado, e treinos do dia no Início. Na API: meus exercícios com MET editável, sugestões do Compendium 2024, histórico de cargas e treinos com gasto estimado (MET médio × peso × horas) somado ao saldo do dia.
- Check-in e evolução: peso, atividade e medidas opcionais; histórico com gráfico de peso e variação ao anterior e ao primeiro; metas automáticas recalculadas; aviso de 30 dias no Início e no Perfil.
- Conta de demonstração (só desenvolvimento): `run db:seed` cria 35 dias de registros, 2 check-ins, alimentos próprios, refeição padrão, exercícios e treinos.
- Entrar com Google: botão na tela de entrar e aceites no primeiro acesso (precisa do Client ID do Google no `.env`). Na API: valida o ID token do Google, cria a conta no primeiro acesso ou vincula a conta com o mesmo e-mail; contas só com Google confirmam a exclusão com um novo login no Google.
- Uso sem internet: o app mostra o que já foi carregado, avisa "Você está offline" e guarda no aparelho os registros de alimento, refeição padrão, água e treino, enviados sozinhos ao reconectar, sem duplicar. Recusas do servidor aparecem no Início para corrigir ou descartar.
- Privacidade e excluir minha conta: aceites com versão e data, acesso aos documentos e exclusão definitiva com confirmação por senha. Na API: confirmação com a senha, exclusão definitiva de todos os dados e e-mail de confirmação; registro de novos aceites dos termos.
