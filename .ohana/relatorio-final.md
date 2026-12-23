# Relatório final: Olympia 0.1.0

> Entrega da Fase 10 (2026-12-23). Plano e andamento em [`tarefas.md`](tarefas.md); decisões em [`decisoes.md`](decisoes.md).

## O que foi entregue

Todas as histórias essenciais (H01 a H19), com o resultado de cada critério de aceite em [`specs/02-funcionalidades.md`](specs/02-funcionalidades.md):

- **Conta:** cadastro com e-mail e senha, confirmação por e-mail, entrar e sair, recuperar a senha, entrar com Google (opcional), consentimento LGPD e exclusão da conta com todos os dados.
- **Metas:** onboarding com dados atuais e objetivo; metas de calorias, macronutrientes e água calculadas (e editáveis).
- **Alimentação:** catálogo oficial TACO (148 alimentos nas 5 categorias da spec, ADR-033), alimentos próprios, registro por refeição, refeições padrão e água.
- **Treino:** exercícios próprios e registro do treino com gasto estimado.
- **Dia e evolução:** tela inicial com o balanço do dia, check-in de 30 dias com medidas opcionais, gráfico de peso e variações.
- **Sem internet (parcial):** abre com os últimos dados, guarda registros e envia sozinho ao voltar, sem duplicar.
- **Demonstração:** conta demo com 35 dias de dados (só em desenvolvimento).
- **Entrega:** produção em Docker com HTTPS automático (Caddy), backup diário com 7 dias de rotação, APK Android local, README completo.

Desejáveis (H20, H21) não foram feitas: dependem de todas as essenciais aprovadas, como manda a spec.

## Conferência do zero (clone novo do repositório)

| Comando | Resultado |
|---|---|
| `run help` | ✔ lista todos os comandos |
| `run setup` | ✔ pré-requisitos, dependências, `.env`, banco, migrações e conta demo |
| `run lint`, `run format` | ✔ sem problemas; o formatador não mudou nada |
| `run db:migrate`, `run db:reset --yes`, `run db:seed` | ✔ |
| `run test` | ✔ 508 testes (shared 93, API 175, app 240), cobertura acima de 80% em todos os pacotes; auditoria sem alertas fora das exceções registradas (ADR-031) |
| `run build` | ✔ API, web e imagens Docker |
| `run start` | ✔ web e API em http://localhost:8080, `/health` ok, backup gerado em `./backups` |
| `run stop` | ✔ |
| `run build:android` | ✔ nesta máquina (Java 8, sem Android SDK) diz o que falta instalar; o APK em si não foi gerado aqui |
| `run dev`, `run logs` | ✔ usados durante todas as fases |

Cobertura (linhas): shared 100%, API 97,85%, app 95,68%.

## Como testar manualmente

1. `.\run setup` e depois `.\run dev`. Abra http://localhost:8081.
2. Entre com `demo@olympia.local` / `demo-olympia-2026`: o Início mostra o dia com refeições, água e treino.
3. Registre um alimento (busque "arroz"), um copo de água e um treino; veja o balanço mudar.
4. Em Minhas informações > Histórico, veja o gráfico de peso e as variações dos 2 check-ins.
5. Crie uma conta nova: o e-mail de confirmação chega no Mailpit (http://localhost:8025); faça o onboarding e veja as metas.
6. Sem internet: no navegador, ative o modo offline (DevTools > Network > Offline), registre água, veja o aviso "aguardando envio", volte a ficar online e confira o envio.
7. Em Privacidade, exclua a conta de teste e confirme que não consegue mais entrar.
8. Produção local: `.\run start` e abra http://localhost:8080; o backup aparece em `backups/`.

## Pendências (dependem do responsável)

1. **Google real:** criar os Client IDs (gratuito, README) e testar o login de verdade (T047 `[!]`).
2. **Produção:** VPS, domínio, credenciais SMTP e segredos fortes no `.env`; guardar a `ENCRYPTION_KEY` fora do servidor.
3. **APK:** instalar Android Studio (JDK 17+ e SDK) e rodar `run build:android`.
4. **Revisão jurídica** dos termos de uso e da política de privacidade.
5. **Marca:** consulta ao INPI antes de usar o nome "Olympia" publicamente; o logo atual é provisório.
6. **WSL:** ajustar o `.wslconfig` (README) para o `run start` continuar no ar sem a sessão aberta.

## Próximos passos sugeridos

- Revisar as exceções da auditoria até 2027-03-22/23 (ADR-031), ou antes, na próxima atualização do SDK do Expo.

- Desejáveis: visualização aproximada do corpo (H20) e foto da tabela nutricional (H21).
- Ideias registradas no ADR-024: notificações do check-in, código de barras, Health Connect/Apple Saúde, exportação dos dados, tema escuro, cópia do backup fora do VPS.
- CI no GitHub Actions (gratuito para repositório público) chamando `run test`.
- Lojas (Play Store, App Store) quando o custo for autorizado (ADR-028).
