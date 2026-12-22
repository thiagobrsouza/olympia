// Comando: run db:migrate
import { loadConfig, loadDotEnv } from '../config.ts';
import { runMigrations } from './migrations.ts';

loadDotEnv();
const config = loadConfig();
await runMigrations(config.databaseUrl);
console.log('Migrações aplicadas.');
