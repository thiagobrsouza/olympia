# 02. Usuários e funcionalidades

> Quem são os perfis de usuário e o que cada um precisa fazer. Isso vira as histórias e os critérios de aceite.

## Perfis de usuário (um por linha, com uma breve descrição)

- Usuário único: eu uso um e-mail para acesso e tenho acesso total ao sistema, ao meu perfil.

## Funcionalidades essenciais (obrigatórias nesta entrega)

- Alimentos previamente cadastrados para facilitar (consultar base oficial de alimentos). São eles:
- frutas gerais
- tubérculos gerais: batata, mandioca, milho, grão de bico etc
- carboidratos principais preparados para consumo: arroz, feijão, pão francês, aveia
- proteinas gerais: carnes vermelhas preparadas, frango cortes preparados, carnes suínas preparadas, ovos, leite
- usuário pode cadastrar alimentos pessoais para um controle interno
- a cada 30 dias, o usuário repassa as informações para acompanhar evolução ou declínio

## Funcionalidades desejáveis (se der tempo)

- Visualização gráfica aproximada de um corpo masculino ou feminino conforme medidas e perfil apontado pelo usuário.

## Ideias para depois (não implementar agora)

Ver [ADR-024](../decisoes.md#adr-024-ideias-para-depois-não-implementar-agora): notificações push do check-in; código de barras; Health Connect / Apple Saúde; exportação de dados; tema escuro; outros idiomas; backup fora do VPS; compartilhamento com nutricionista/personal; login com Facebook; publicação nas lojas.

## Fluxos principais passo a passo

Usuário cadastra no sistema -> usuário passa as informações atuais -> usuário passa os objetivos -> usuário informa os alimentos que comeu, água que bebeu -> usuário informa treino que fez

## Regras de negócio importantes

- Nada específico informado. Regras adotadas pelo agente (cálculos de metas, macros, água e gasto de treino): ver [ADR-011](../decisoes.md#adr-011-cálculo-de-gasto-energético-metas-e-macronutrientes).
- O "inquilino" é o próprio usuário: ninguém vê dados de outra pessoa ([ADR-009](../decisoes.md#adr-009-multi-tenant-por-empresa-interpretado-como-isolamento-por-usuário)).
- Catálogo oficial: TACO 4ª edição, somente leitura ([ADR-010](../decisoes.md#adr-010-base-oficial-de-alimentos-taco-4ª-edição-nepaunicamp)).

## Criar dados de exemplo para demonstração?

Sim

## Diretrizes para o agente

- Transforme cada funcionalidade essencial em história de usuário com critérios de aceite no formato Dado / Quando / Então.
- Funcionalidades desejáveis só entram depois que todas as essenciais estiverem prontas e testadas.
- Itens de "ideias para depois" servem apenas para não fechar portas na arquitetura: não implemente.

## Escopo consolidado desta entrega

A lista de "Funcionalidades essenciais" cobre só alimentos e o check-in mensal. Os **objetivos principais** (01-objetivo.md), o **fluxo principal** e as **telas** (03-design.md) também descrevem o que é obrigatório. Por isso, as histórias essenciais abaixo juntam as três fontes. A foto da tabela nutricional é desejável (H21, [ADR-027](../decisoes.md#adr-027-foto-da-tabela-nutricional-como-desejável-com-leitura-no-aparelho)).

| Fonte | Histórias |
|---|---|
| Login (tela) + fluxo "cadastra no sistema" | H01–H04 |
| "Informações atuais" + "objetivos" + macros + gasto energético | H05, H06 |
| Alimentos oficiais e pessoais | H07, H08 |
| Consumo de alimentos e refeições padrão | H09, H10 |
| Água | H11 |
| Tela inicial | H12 |
| Exercícios e treino | H13, H14 |
| Medição corporal opcional + check-in de 30 dias | H15, H16 |
| LGPD (09-seguranca) | H01, H17 |
| Offline parcial (08-rnf) | H18 |
| Dados de exemplo | H19 |

## Histórias e critérios de aceite

> Formato: **Dado / Quando / Então**. "Usuário" = pessoa autenticada, salvo indicação. Mensagens no tom informal e próximo (04-identidade). Todas as telas têm estados de carregando, vazio, erro (com "tentar de novo") e sucesso (03-design).

### Essenciais

#### H01: Criar conta com e-mail e senha
Como pessoa interessada, quero criar uma conta com meu e-mail para guardar meus registros.
- **Dado** que estou na tela de cadastro, **quando** informo nome, e-mail válido, senha com 8+ caracteres, confirmo ter 18 anos ou mais ([ADR-025](../decisoes.md#adr-025-idade-mínima-de-18-anos)) e marco os dois aceites (Termos de Uso; tratamento de dados de saúde), **então** a conta é criada, recebo um e-mail de confirmação e sigo para o onboarding (H05).
- **Dado** que o e-mail já está cadastrado, **quando** envio o formulário, **então** vejo uma mensagem genérica ("Se este e-mail puder ser usado, você vai receber um e-mail") sem confirmar se a conta existe.
- **Dado** que algum aceite não foi marcado, **quando** tento enviar, **então** o botão continua desabilitado e o campo pendente é indicado.
- **Dado** senha fraca (menos de 8 caracteres) ou e-mail inválido, **quando** envio, **então** vejo o erro ao lado do campo e nada é gravado.
- **Dado** que o e-mail de confirmação não foi aberto, **quando** uso o app, **então** posso usar normalmente por até 7 dias e vejo um aviso para confirmar; depois disso, o login pede a confirmação (com opção de reenviar).
- **Dado** mais de 5 tentativas de cadastro do mesmo IP em 15 min, **quando** tento de novo, **então** recebo "Muitas tentativas, tenta de novo em alguns minutos" (HTTP 429).
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/auth/register.test.ts`, `app/test/routes/auth.test.tsx`. Conferido no navegador (Fase 3), com o e-mail no Mailpit.

#### H02: Entrar e sair
- **Dado** uma conta confirmada, **quando** informo e-mail e senha corretos, **então** entro e vou para o Início (ou para o onboarding, se ele não foi concluído).
- **Dado** e-mail ou senha incorretos, **quando** tento entrar, **então** vejo "E-mail ou senha incorretos" (mensagem única para os dois casos).
- **Dado** 5 tentativas erradas em 15 min para o mesmo e-mail/IP, **quando** tento de novo, **então** sou bloqueado temporariamente com mensagem clara (HTTP 429).
- **Dado** que estou logado, **quando** fecho e reabro o app em até 30 dias, **então** continuo logado (refresh token renovado).
- **Dado** que estou logado, **quando** toco em "Sair", **então** a sessão é revogada no servidor e os dados locais (cache e fila offline) são apagados do aparelho; se houver itens não sincronizados, aviso antes e peço confirmação.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/auth/session.test.ts`, `app/test/routes/auth.test.tsx`, `app/src/lib/api/client.test.ts`.

#### H03: Recuperar a senha
- **Dado** que esqueci a senha, **quando** informo meu e-mail, **então** vejo sempre a mesma mensagem de confirmação e, se a conta existe, recebo um link válido por 30 min e de uso único.
- **Dado** um link válido, **quando** defino uma nova senha válida, **então** a senha muda, todas as sessões abertas são encerradas e entro com a nova senha.
- **Dado** um link expirado ou já usado, **quando** o abro, **então** vejo "Esse link expirou" com botão para pedir outro.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/auth/password-reset.test.ts`, `app/test/routes/auth.test.tsx`.

#### H04: Entrar com o Google
- **Dado** que estou na tela de login, **quando** toco em "Entrar com Google" e autorizo, **então** entro; se é o primeiro acesso, a conta é criada e vou para os aceites (H01) e o onboarding.
- **Dado** que já tenho conta com o mesmo e-mail verificado, **quando** entro com o Google, **então** as contas são vinculadas e vejo meus dados de sempre.
- **Dado** que cancelo a autorização ou o Google falha, **quando** volto ao app, **então** vejo "Não deu para entrar com o Google" e continuo na tela de login.
- _Facebook: fora desta versão ([ADR-026](../decisoes.md#adr-026-login-social-só-com-google-nesta-versão))._
- **Resultado (2026-12-23):** ✅ com o Google simulado: `api/modules/auth/google.test.ts`, `api/lib/google/id-token.test.ts`, `app/test/routes/google.test.tsx`. `[!]` Teste com o Google real aguarda o Client ID do responsável.

#### H05: Informar meus dados atuais (onboarding)
- **Dado** que acabei de criar a conta, **quando** informo sexo biológico (para o cálculo), data de nascimento, altura (cm), peso (kg) e nível de atividade (5 opções com descrição curta), **então** os dados são salvos e esse registro vira o **primeiro check-in** (H16).
- **Dado** valores fora de faixa (altura fora de 100–250 cm, peso fora de 30–300 kg, idade abaixo de 18 ou acima de 120 anos), **quando** avanço, **então** vejo o erro no campo e não avanço.
- **Dado** que saio no meio do onboarding, **quando** volto, **então** continuo de onde parei.
- **Dado** que estou no perfil, **quando** edito esses dados, **então** as metas são recalculadas (se não estiverem fixadas manualmente, H06).
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/profile/profile.test.ts`, `app/test/routes/onboarding.test.tsx`.

#### H06: Definir objetivo e ver minhas metas
- **Dado** que concluí H05, **quando** escolho um objetivo (perder peso, manter, ganhar massa, recomposição corporal), **então** vejo minhas metas diárias calculadas: calorias, proteína, carboidrato, gordura (g) e água (ml), com o aviso "estimativa, não substitui orientação profissional".
- **Dado** as fórmulas do ADR-011, **quando** os dados são (masculino, 30 anos, 180 cm, 80 kg, moderado, manter), **então** TMB = 1.780 kcal, gasto diário = 2.759 kcal, meta = 2.759 kcal, proteína = 128 g, gordura = 77 g, carboidrato = 389 g e água = 2.800 ml (valores arredondados; caso usado como teste).
- **Dado** que quero outra meta, **quando** edito manualmente calorias ou macros, **então** os valores ficam **fixados** e não são recalculados automaticamente; posso voltar ao cálculo automático com um toque.
- **Dado** uma meta calórica manual abaixo da TMB, **quando** salvo, **então** vejo um aviso de confirmação antes de gravar.
- **Resultado (2026-12-23):** ✅ Testes: `packages/shared/src/energy.test.ts`, `api/modules/profile/profile.test.ts`, `app/test/routes/onboarding.test.tsx`.

#### H07: Consultar alimentos oficiais
- **Dado** que abro Alimentos, **quando** escolho uma categoria (Frutas; Tubérculos e grãos; Carboidratos preparados; Proteínas e ovos; Leite) ou busco por nome (sem diferenciar acento e maiúscula), **então** vejo a lista com kcal por 100 g.
- **Dado** um alimento, **quando** abro o detalhe, **então** vejo kcal, proteína, carboidrato, gordura e fibra por 100 g e a fonte ("TACO 4ª ed., NEPA/UNICAMP", com código do item).
- **Dado** uma busca sem resultado, **quando** termino de digitar, **então** vejo "Não achamos esse alimento" com botão "Cadastrar personalizado" (H08).
- **Dado** que sou usuário comum, **quando** tento alterar um alimento oficial (pela interface ou pela API), **então** não é possível (a API responde 403/405).
- **Resultado (2026-12-23):** ✅ Testes: `api/db/taco/taco.test.ts`, `api/modules/foods/foods.test.ts`, `app/test/routes/foods.test.tsx`.

#### H08: Cadastrar meus alimentos
- **Dado** que estou em Alimentos > Meus alimentos, **quando** cadastro nome, porção de referência (g ou ml), kcal, proteína, carboidrato e gordura (fibra opcional), **então** o alimento aparece na minha lista e na busca, marcado como "Meu".
- **Dado** números negativos, vazios onde são obrigatórios, ou macros que somam mais calorias que o razoável (4·P + 4·C + 9·G maior que kcal + 20%), **quando** salvo, **então** vejo o erro (no último caso, um aviso que posso confirmar, pois rótulos arredondam valores).
- **Dado** um alimento meu, **quando** edito ou excluo, **então** a mudança vale para registros futuros; registros já feitos mantêm os valores do momento do registro.
- **Dado** que outra pessoa tem alimentos próprios, **quando** busco, **então** nunca vejo os alimentos dela.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/foods/foods.test.ts`, `app/test/routes/foods.test.tsx`.

#### H09: Registrar o que comi
- **Dado** um alimento (oficial ou meu), **quando** informo a quantidade (g, ml ou porções do alimento), a refeição (café da manhã, almoço, lanche, jantar, ceia) e a data (padrão: hoje, fuso America/Sao_Paulo), **então** o consumo é registrado e os totais do dia são atualizados.
- **Dado** quantidade zero, negativa ou acima de 5.000 g, **quando** salvo, **então** vejo o erro e nada é gravado.
- **Dado** um registro do dia, **quando** edito a quantidade ou excluo, **então** os totais são recalculados.
- **Dado** que vejo um dia anterior, **quando** adiciono ou edito registros, **então** isso afeta só aquele dia.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/diary/diary.test.ts`, `app/test/routes/diary.test.tsx`.

#### H10: Refeições e lanches padrão
- **Dado** que estou em Alimentos > Minhas refeições, **quando** crio uma refeição com nome e uma lista de alimentos com quantidades, **então** vejo o total de kcal e macros dela.
- **Dado** uma refeição padrão, **quando** toco em "Registrar" e escolho refeição do dia e data, **então** todos os itens são registrados de uma vez (cada um vira um registro editável, H09).
- **Dado** que estou no Início, **quando** toco em "Registrar" ou em "Adicionar" numa refeição do dia, **então** posso escolher uma das minhas refeições salvas e registrar todos os itens de uma vez naquela refeição e data, sem ir até Alimentos (ajuste de 2026-12-24).
- **Dado** uma refeição sem nenhum alimento ou sem nome, **quando** salvo, **então** vejo o erro.
- **Dado** que excluo um alimento meu usado numa refeição padrão, **quando** abro a refeição, **então** o item aparece como "alimento removido" e a refeição pede revisão antes de registrar.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/diary/diary.test.ts`, `app/test/routes/meal-templates.test.tsx`.

#### H11: Registrar água
- **Dado** que estou no Início, **quando** toco em um atalho (+200 ml, +300 ml, +500 ml) ou informo outro valor, **então** o consumo de água do dia é somado e comparado com a meta.
- **Dado** um valor zero, negativo ou acima de 5.000 ml por registro, **quando** salvo, **então** vejo o erro.
- **Dado** um registro de água errado, **quando** desfaço (botão "desfazer" logo após) ou excluo pela lista do dia, **então** o total é corrigido.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/diary/diary.test.ts`, `app/test/routes/diary.test.tsx`.

#### H12: Ver meu dia (tela inicial)
- **Dado** que abro o Início, **quando** a tela carrega, **então** vejo: calorias consumidas × meta (anel), saldo do dia (meta + gasto em treinos − consumido), barras de proteína, carboidrato e gordura × meta, água × meta, lista de refeições do dia e treinos do dia.
- **Dado** um dia sem registros, **quando** abro o Início, **então** vejo o estado vazio com orientação ("Que tal registrar seu café da manhã?") e os botões de adicionar.
- **Dado** que quero ver outro dia, **quando** navego pelas setas de data, **então** vejo os dados daquele dia (sem ir além de hoje).
- **Dado** que quero ir direto a uma data, **quando** toco na data ("Hoje", "Ontem", "21/12"), **então** abre um calendário do mês, com os dias futuros bloqueados, e ao escolher um dia vejo os dados dele (ajuste de 2026-12-24).
- **Dado** que o último check-in tem 30 dias ou mais, **quando** abro o Início, **então** vejo o aviso de check-in (H16).
- **Dado** 95% das requisições do painel, **quando** medidas em produção, **então** respondem em menos de 500 ms.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/diary/diary.test.ts`, `app/test/routes/diary.test.tsx`. Conferido no navegador (Fases 6 e 7).

#### H13: Gerenciar meus exercícios
- **Dado** que estou em Exercícios, **quando** cadastro um exercício com nome, tipo (musculação, cardio, outro) e MET (preenchido com um valor padrão pelo tipo, editável), **então** ele aparece na minha lista.
- **Dado** que a lista está vazia, **quando** abro Exercícios, **então** vejo a orientação e posso escolher alguns exercícios comuns sugeridos para adicionar (lista fixa com nome e MET do Compendium, sem dicas de treino).
- **Dado** um exercício, **quando** edito ou excluo, **então** treinos já registrados não mudam.
- **Dado** nome vazio ou MET fora de 1–20, **quando** salvo, **então** vejo o erro.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/training/training.test.ts`, `app/test/routes/training.test.tsx`.

#### H14: Registrar meu treino
- **Dado** meus exercícios, **quando** registro um treino com data, duração total (min) e, para cada exercício, séries com repetições e carga (kg) (musculação) ou duração/distância (cardio), **então** o treino é salvo com o gasto estimado (MET × peso atual × horas) e entra no saldo do dia.
- **Dado** que quero ver evolução de carga, **quando** abro um exercício, **então** vejo o histórico de cargas e repetições por data.
- **Dado** duração zero ou acima de 600 min, ou carga/repetição negativa, **quando** salvo, **então** vejo o erro.
- **Dado** um treino, **quando** edito ou excluo, **então** o saldo do dia é recalculado.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/training/training.test.ts`, `app/test/routes/training.test.tsx`. Conferido no navegador (Fase 7).

#### H15: Medições corporais (opcional)
- **Dado** que estou no perfil ou num check-in, **quando** informo medidas opcionais (cintura, quadril, peito, braço, coxa, panturrilha em cm; % de gordura), **então** elas são salvas junto ao check-in.
- **Dado** que não quero informar medidas, **quando** faço o check-in só com o peso, **então** é aceito.
- **Dado** medidas fora de faixa (cm fora de 10–300; gordura fora de 2–70%), **quando** salvo, **então** vejo o erro.
- **Resultado (2026-12-23):** ✅ Testes: `packages/shared/src/profile.test.ts`, `api/modules/check-ins/check-ins.test.ts`, `app/test/routes/check-in.test.tsx`.

#### H16: Check-in de 30 dias e minha evolução
- **Dado** que o último check-in tem 30 dias ou mais, **quando** abro o app, **então** vejo "Hora de atualizar suas medidas" no Início e no perfil, com botão para o check-in.
- **Dado** que faço o check-in (peso obrigatório, nível de atividade revisável, medidas opcionais), **quando** salvo, **então** as metas automáticas são recalculadas e o aviso some.
- **Dado** dois ou mais check-ins, **quando** abro Minhas informações > Histórico, **então** vejo o gráfico de peso no tempo e, para cada medida, a variação em relação ao check-in anterior e ao primeiro (ex.: "−2,4 kg desde o início").
- **Dado** um único check-in, **quando** abro o histórico, **então** vejo o estado vazio explicando que a evolução aparece após o próximo check-in.
- **Dado** que errei um check-in, **quando** edito ou excluo (exceto o primeiro, que só pode ser editado), **então** o histórico é recalculado.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/check-ins/check-ins.test.ts`, `app/test/routes/check-in.test.tsx`, `app/src/features/check-in/WeightChart.test.tsx`. Conferido no navegador (Fase 8).

#### H17: Excluir minha conta e meus dados (LGPD)
- **Dado** que estou em Perfil > Privacidade, **quando** toco em "Excluir minha conta", **então** vejo o que será apagado e preciso confirmar com minha senha (ou novo login no Google).
- **Dado** a confirmação, **quando** a exclusão termina, **então** todos os meus dados pessoais (perfil, check-ins, medidas, diário, água, alimentos e refeições próprias, exercícios, treinos, sessões, aceites) são apagados definitivamente, saio do app e recebo um e-mail confirmando.
- **Dado** a exclusão concluída, **quando** tento entrar com o mesmo e-mail, **então** é como uma conta inexistente.
- **Dado** senha errada na confirmação, **quando** confirmo, **então** nada é apagado e vejo o erro.
- **Resultado (2026-12-23):** ✅ Testes: `api/modules/auth/delete-account.test.ts` (nenhuma linha da pessoa sobra), `app/test/routes/privacy.test.tsx`; conta só com Google em `google.test.ts`.

#### H18: Usar sem internet (parcial)
- **Dado** que já abri o app conectado, **quando** fico sem internet, **então** vejo um aviso discreto "Você está offline" e continuo vendo catálogo, meus alimentos, refeições padrão, exercícios, Início do dia e perfil.
- **Dado** que estou offline, **quando** registro consumo, água ou treino, **então** o registro aparece na hora com indicação "aguardando envio" e é enviado sozinho ao reconectar, sem duplicar (mesmo ID).
- **Dado** que estou offline, **quando** tento cadastro, login, check-in, editar perfil ou excluir conta, **então** vejo "Precisa de internet para isso".
- **Dado** que um envio pendente é recusado pelo servidor (ex.: alimento meu excluído em outro aparelho), **quando** a fila sincroniza, **então** o item é marcado com erro e posso corrigir ou descartar.
- **Resultado (2026-12-23):** ✅ Testes: `app/src/lib/offline/offline.test.ts`, `app/test/routes/offline.test.tsx`. Conferido no navegador (Fase 9): aviso, fila, abrir sem internet e envio sem duplicar. Os totais do dia só incluem o registro depois de enviado.

#### H19: Dados de exemplo para demonstração
- **Dado** o ambiente de desenvolvimento, **quando** rodo `run setup` (ou `run db:seed`), **então** existe uma conta de demonstração (credenciais só no `.env.example`/README de dev) com 30+ dias de registros, 2 check-ins, alimentos próprios, refeições padrão, exercícios e treinos.
- **Dado** o ambiente de produção, **quando** a aplicação sobe, **então** **nenhum** dado de exemplo é criado (apenas o catálogo oficial).
- **Resultado (2026-12-23):** ✅ Testes: `api/db/demo.test.ts` (inclui a recusa em produção). `run db:seed` conferido.

### Desejáveis (só depois de todas as essenciais prontas e testadas)

#### H20: Visualização aproximada do corpo
- **Dado** sexo, altura, peso e medidas do último check-in, **quando** abro Minhas informações, **então** vejo uma silhueta masculina ou feminina estilizada, proporcional às medidas (aproximação, sem pretensão clínica), e posso comparar com o primeiro check-in.
- **Dado** que não informei medidas, **quando** abro a visualização, **então** ela usa só altura e peso e convida a informar medidas.

#### H21: Foto da tabela nutricional
- **Dado** que estou cadastrando um alimento meu no celular, **quando** tiro uma foto da tabela nutricional, **então** o texto é lido no próprio aparelho e os campos (porção, kcal, proteína, carboidrato, gordura, fibra) são pré-preenchidos para eu revisar antes de salvar. A foto não é enviada nem guardada.
- **Dado** que a leitura falha (ou estou no Expo Go, sem o leitor), **quando** tento usar, **então** vejo "Não consegui ler a tabela, preenche à mão?" e sigo com o formulário.
- **Dado** que estou na web, **quando** cadastro um alimento, **então** o botão de foto não aparece (na web não faz sentido; ADR-027).
- **Dado** que a leitura ainda está em beta, **quando** cadastro um alimento no app, **então** vejo o botão desativado e o aviso "Beta: a leitura da tabela pela foto ainda está em desenvolvimento." (ADR-027, revisão de 2026-12-24).
- **Resultado (2026-12-24):** 🚧 em beta. No celular, com o APK, a foto foi tirada mas a leitura falhou; o botão ficou desativado com o aviso até a leitura ser melhorada. Testes: `app/src/features/foods/nutritionLabel.test.ts`, `scanLabel.test.ts`, `app/test/routes/foods.test.tsx`.

#### H22: Alterar meus dados de acesso
- **Dado** que estou no Perfil > Dados de acesso, **quando** altero meu nome e salvo, **então** o novo nome aparece no app.
- **Dado** que informo a senha atual e uma nova senha com 8+ caracteres, **quando** salvo, **então** a senha muda, as outras sessões abertas são encerradas (esta continua) e recebo um e-mail avisando da troca.
- **Dado** que informo a senha atual errada, **quando** salvo, **então** vejo "Senha atual incorreta" e nada muda.
- **Dado** que informo um e-mail novo e a senha atual, **quando** salvo, **então** recebo um link de confirmação no e-mail novo (válido por 30 min e uso único, como os outros links); o e-mail só muda depois de abrir o link, e o e-mail antigo recebe um aviso. Se o e-mail novo já tiver conta, vejo a mesma mensagem (sem revelar contas).
- **Dado** uma conta criada só com o Google, **quando** abro Dados de acesso, **então** não posso trocar o e-mail (é o do Google), mas posso criar uma senha para entrar também com e-mail e senha.
- **Resultado (2026-12-24):** ✅ Testes: `api/modules/auth/account-access.test.ts`, `app/test/routes/access.test.tsx`, `app/src/lib/api/client.test.ts`. Conferido no navegador (salvar nome).
