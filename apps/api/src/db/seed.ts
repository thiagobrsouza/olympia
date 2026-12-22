// Comando: run db:seed. O catálogo TACO (T027) e os dados de exemplo (T048) entram aqui.
import { loadConfig, loadDotEnv } from '../config.ts';

loadDotEnv();
loadConfig();
console.log('Nada para carregar ainda: o catálogo TACO entra na tarefa T027.');
