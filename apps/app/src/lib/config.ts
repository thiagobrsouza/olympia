// Configuração do app. Variáveis EXPO_PUBLIC_* são embutidas no build (nunca coloque segredos aqui).
export const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(
  /\/$/,
  '',
);
