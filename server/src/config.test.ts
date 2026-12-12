import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.js';

const DB_URL = 'postgres://user:s3cret-value@db.internal:5432/ripple';

describe('loadConfig', () => {
  it('defaults PORT to 8080 and applies safe defaults', () => {
    const config = loadConfig({ DATABASE_URL: DB_URL });
    expect(config.port).toBe(8080);
    expect(config.nodeEnv).toBe('development');
    expect(config.dbPoolMax).toBe(10);
    expect(config.shutdownTimeoutMs).toBe(25000);
  });

  it('reads PORT from the environment', () => {
    expect(loadConfig({ DATABASE_URL: DB_URL, PORT: '3001' }).port).toBe(3001);
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
  });

  it('rejects a non-postgres DATABASE_URL without echoing its value', () => {
    const secretish = 'mysql://user:s3cret-value@db/ripple';
    try {
      loadConfig({ DATABASE_URL: secretish });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect((err as Error).message).toContain('DATABASE_URL');
      expect((err as Error).message).not.toContain('s3cret-value');
    }
  });

  it('rejects an invalid PORT', () => {
    expect(() => loadConfig({ DATABASE_URL: DB_URL, PORT: '99999' })).toThrow(ConfigError);
  });
});
