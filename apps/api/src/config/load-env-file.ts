import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Local development keeps one `.env` at the root of the repository. Variables that are already set win. */
export function loadEnvFile(): void {
  const file = resolve(__dirname, '../../../../.env');
  if (process.env.NODE_ENV !== 'test' && existsSync(file)) process.loadEnvFile(file);
}
