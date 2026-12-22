// Comando: run db:seed (só desenvolvimento): conta de demonstração com 35 dias de registros (H19).
// O catálogo TACO não passa por aqui: entra pela migração 0004 (existe também em produção).
import { loadConfig, loadDotEnv } from '../config.ts';
import { createFieldCipher } from '../lib/security/field-cipher.ts';
import { createDatabase } from './client.ts';
import { seedDemo } from './demo.ts';

loadDotEnv();
const config = loadConfig();
if (config.env === 'production') {
  console.error('db:seed só roda em desenvolvimento: produção não recebe dados de exemplo.');
  process.exit(1);
}

// Credenciais da conta demo: só para desenvolvimento (veja .env.example e README).
const credentials = {
  email: process.env.DEMO_EMAIL || 'demo@olympia.local',
  password: process.env.DEMO_PASSWORD || 'demo-olympia-2026',
};

const database = createDatabase(config.databaseUrl, { max: 2 });
try {
  const started = Date.now();
  const demo = await seedDemo({
    database,
    cipher: createFieldCipher(config.encryptionKey),
    credentials,
    env: config.env,
  });
  console.log(
    `Conta demo pronta (${demo.days} dias de registros, ${((Date.now() - started) / 1000).toFixed(1)} s): ${demo.email}`,
  );
  console.log('A senha está no .env (DEMO_PASSWORD) ou no README.');
} finally {
  await database.close();
}
