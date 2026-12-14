import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root .env - two levels up from both src/ and dist/. */
const LOCAL_ENV_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../../.env');

/**
 * Local development convenience: loads the git-ignored repo-root .env if present.
 * Never used in production, where VibeHub injects the environment. Existing variables win.
 */
export function loadLocalEnvFile(): void {
  if (process.env.NODE_ENV === 'production') return;
  if (existsSync(LOCAL_ENV_FILE)) process.loadEnvFile(LOCAL_ENV_FILE);
}
