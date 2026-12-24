# 13. CI/CD e deploy

> Automação de verificação a cada mudança e o caminho até a produção.

## Plataforma de CI/CD

Nenhuma por enquanto

## Onde vai rodar em produção

Servidor próprio / VPS com Docker, no padrão `/srv` do responsável e atrás do `cloudflared` (`deploy/vps/`, [ADR-035](../decisoes.md#adr-035-produção-na-vps-no-padrão-srv-do-responsável-atrás-do-cloudflared))

## Versionamento de releases

SemVer (1.2.3) + CHANGELOG

## Distribuição dos apps

Web servida pelo VPS; APK Android gerado localmente para instalação manual; iOS só em desenvolvimento. Lojas depois, com autorização de custo. [ADR-028](../decisoes.md#adr-028-distribuição-web-no-vps--apk-android)
