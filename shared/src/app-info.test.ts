import { describe, expect, it } from 'vitest';
import { APP_NAME, appInfoSchema } from './app-info.js';
import { apiErrorSchema } from './errors.js';

describe('appInfoSchema', () => {
  it('accepts a valid app info payload', () => {
    const parsed = appInfoSchema.parse({ name: APP_NAME, version: '0.1.0', database: 'up' });
    expect(parsed.database).toBe('up');
  });

  it('rejects an unknown database state', () => {
    expect(appInfoSchema.safeParse({ name: APP_NAME, version: '0.1.0', database: 'maybe' }).success).toBe(false);
  });
});

describe('apiErrorSchema', () => {
  it('accepts the uniform error body', () => {
    expect(apiErrorSchema.safeParse({ error: { code: 'NOT_FOUND', message: 'Not found' } }).success).toBe(true);
  });
});
