# 09. Segurança e LGPD

> Dados sensíveis, privacidade e proteção. O kit já inclui boas práticas obrigatórias (OWASP Top 10, segredos fora do código).

## Tipos de dados tratados

- Dados pessoais comuns (nome, e-mail, telefone)
- Dados de saúde
- Dados de menores de idade
- Localização

**Minimização:** localização e telefone **não** serão coletados (nenhuma funcionalidade precisa). **Menores de idade não usam o app** (18+, [ADR-025](../decisoes.md#adr-025-idade-mínima-de-18-anos)): o sistema não trata dados de menores. Dados de saúde criptografados por campo (AES-256-GCM) + disco criptografado no VPS. [ADR-016](../decisoes.md#adr-016-segurança-segredos-criptografia-minimização-e-normas)

## Requisitos de privacidade (LGPD)

- Consentimento e termos de uso
- Excluir/anonimizar dados do titular

Aceites explícitos e separados (termos; dados de saúde) com versão e data; exclusão definitiva da conta. [ADR-017](../decisoes.md#adr-017-lgpd-consentimento-versionado-e-exclusão-definitiva)

## Controles adicionais

- Limite de tentativas / rate limiting
- Análise de dependências vulneráveis

## Gestão de segredos

`.env` fora do git (dev) e arquivo `.env` com permissão 600 no VPS (produção); `.env.example` sempre completo. [ADR-016](../decisoes.md#adr-016-segurança-segredos-criptografia-minimização-e-normas)

## Políticas internas ou normas a seguir

LGPD e OWASP ASVS nível 1 como lista de verificação. [ADR-016](../decisoes.md#adr-016-segurança-segredos-criptografia-minimização-e-normas) · [ADR-017](../decisoes.md#adr-017-lgpd-consentimento-versionado-e-exclusão-definitiva)

## Diretrizes para o agente

- Siga o OWASP Top 10: valide toda entrada, use consultas parametrizadas, escape saídas, proteja contra CSRF/XSS.
- Nunca coloque segredos, senhas ou chaves no código ou no git. Mantenha .env.example com todas as variáveis, sem valores reais.
- Senhas sempre com hash forte (Argon2id ou bcrypt). Nunca registre senhas, tokens ou dados pessoais em logs.
- Há dados sensíveis: aplique o mínimo de dados necessário, criptografe em repouso e restrinja o acesso por perfil.
