// Comando: run db:seed (só desenvolvimento). Os dados de exemplo entram na tarefa T048.
// O catálogo TACO não passa por aqui: entra pela migração 0004 (existe também em produção).
import { loadConfig, loadDotEnv } from '../config.ts';

loadDotEnv();
loadConfig();
console.log('Nada para carregar ainda: os dados de exemplo entram na tarefa T048.');
console.log('O catálogo TACO já vem com as migrações (run db:migrate).');
