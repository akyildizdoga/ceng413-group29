import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appInfoSchema, apiErrorSchema } from '@ripple/shared';
import { createApp, type AppDeps } from './app.js';
import { createDb } from './db/client.js';
import { createPool } from './db/pool.js';
import { silentLogger } from './test/helpers.js';

// These tests never query the database. pg connects lazily, so this pool to a closed port never opens
// a connection; it only satisfies AppDeps.db.
const unusedDb = createDb(createPool('postgres://unused@127.0.0.1:1/unused', 1, silentLogger));

function makeApp(overrides: Partial<AppDeps> = {}) {
  return createApp({
    db: unusedDb,
    logger: silentLogger,
    version: '9.9.9',
    isAcceptingTraffic: () => true,
    checkDatabase: async () => true,
    ...overrides,
  });
}

describe('health probes', () => {
  it('GET /healthz returns 200 even when the database is down', async () => {
    const res = await request(makeApp({ checkDatabase: async () => false })).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /healthz stays 200 while shutting down (liveness must not restart a draining pod)', async () => {
    const res = await request(makeApp({ isAcceptingTraffic: () => false })).get('/healthz');
    expect(res.status).toBe(200);
  });

  it('GET /readyz returns 200 when started and the database answers', async () => {
    const res = await request(makeApp()).get('/readyz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ready' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('GET /readyz returns 503 while starting or stopping', async () => {
    const res = await request(makeApp({ isAcceptingTraffic: () => false })).get('/readyz');
    expect(res.status).toBe(503);
    expect(res.body.reason).toBe('starting_or_stopping');
  });

  it('GET /readyz returns 503 when the database is unavailable', async () => {
    const res = await request(makeApp({ checkDatabase: async () => false })).get('/readyz');
    expect(res.status).toBe(503);
    expect(res.body.reason).toBe('database_unavailable');
  });
});

describe('API', () => {
  it('GET /api/v1/meta matches the shared contract', async () => {
    const res = await request(makeApp({ checkDatabase: async () => false })).get('/api/v1/meta');
    expect(res.status).toBe(200);
    expect(appInfoSchema.parse(res.body)).toEqual({ name: 'Ripple', version: '9.9.9', database: 'down' });
  });

  it('unknown API routes return a JSON 404 in the shared error shape', async () => {
    const res = await request(makeApp()).get('/api/v1/nope');
    expect(res.status).toBe(404);
    const { error } = apiErrorSchema.parse(res.body);
    expect(error.code).toBe('NOT_FOUND');
    expect(error.message).toBe('No API route for GET /api/v1/nope');
  });

  // Feature routers other than Stream C are still empty: their paths must get the JSON 404.
  it.each(['/api/v1/projects', '/api/v1/projects/1/epics', '/api/v1/requirements/1', '/api/v1/sprints/1/board'])(
    'GET %s on an empty feature router returns the JSON 404',
    async (path) => {
      const res = await request(makeApp()).get(path);
      expect(res.status).toBe(404);
      expect(apiErrorSchema.parse(res.body).error.code).toBe('NOT_FOUND');
    },
  );

  it('GET /api/v1/test-cases/1 is handled by Stream C and returns parameter validation 400', async () => {
    const res = await request(makeApp()).get('/api/v1/test-cases/1');
    expect(res.status).toBe(400);
    expect(apiErrorSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });

  // The runs router now has GET /runs/:runId (D2a-1): a malformed id is a validation error, not a 404.
  it('GET /api/v1/runs/1 returns 400 VALIDATION_ERROR (run id is not a UUID)', async () => {
    const res = await request(makeApp()).get('/api/v1/runs/1');
    expect(res.status).toBe(400);
    expect(apiErrorSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });

  it('malformed JSON bodies return 400 without internals', async () => {
    const res = await request(makeApp()).post('/api/v1/meta').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('sets security headers and hides the framework', async () => {
    const res = await request(makeApp()).get('/api/v1/meta');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('client hosting', () => {
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'ripple-client-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Ripple</title><div id="root"></div>');
    writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'console.log("ripple")');
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('serves index.html at /', async () => {
    const res = await request(makeApp({ clientDistDir: dir })).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>Ripple</title>');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('falls back to index.html for client-side routes', async () => {
    const res = await request(makeApp({ clientDistDir: dir })).get('/projects/123');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.headers.etag).toBeDefined();
    expect(res.text).toContain('<title>Ripple</title>');
  });

  it('answers HEAD on client-side routes without a body', async () => {
    const res = await request(makeApp({ clientDistDir: dir })).head('/projects/123');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.text).toBeUndefined();
  });

  it('serves the fallback from memory, without reading the disk per request', async () => {
    const isolated = mkdtempSync(join(tmpdir(), 'ripple-client-mem-'));
    try {
      writeFileSync(join(isolated, 'index.html'), '<!doctype html><title>Cached</title>');
      const app = makeApp({ clientDistDir: isolated });
      rmSync(join(isolated, 'index.html')); // gone from disk after startup
      const res = await request(app).get('/sprints/7/board');
      expect(res.status).toBe(200);
      expect(res.text).toContain('<title>Cached</title>');
    } finally {
      rmSync(isolated, { recursive: true, force: true });
    }
  });

  it('does not use the fallback for non-GET requests', async () => {
    const res = await request(makeApp({ clientDistDir: dir })).post('/projects/123');
    expect(res.status).toBe(404);
  });

  it('caches hashed assets long-term', async () => {
    const res = await request(makeApp({ clientDistDir: dir })).get('/assets/app-abc123.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('does not let the SPA fallback swallow unknown API routes', async () => {
    const res = await request(makeApp({ clientDistDir: dir })).get('/api/v1/missing');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  // Regression: the live deployment returned Express's HTML 404 for /api paths outside /api/v1.
  it.each([
    { method: 'get', path: '/api/nope', shown: '/api/nope' },
    { method: 'get', path: '/api', shown: '/api' },
    { method: 'get', path: '/api/', shown: '/api/' },
    { method: 'get', path: '/api/v2/projects', shown: '/api/v2/projects' },
    { method: 'post', path: '/api/nope', shown: '/api/nope' },
    { method: 'delete', path: '/api/v1/meta/1', shown: '/api/v1/meta/1' },
    { method: 'get', path: '/api/nope?token=abc', shown: '/api/nope' },
  ] as const)('$method $path returns the JSON 404', async ({ method, path, shown }) => {
    const res = await request(makeApp({ clientDistDir: dir }))[method](path);
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    const { error } = apiErrorSchema.parse(res.body);
    expect(error.code).toBe('NOT_FOUND');
    expect(error.message).toBe(`No API route for ${method.toUpperCase()} ${shown}`);
  });

  it('answers HEAD on unknown API paths with a JSON 404 and no body', async () => {
    const res = await request(makeApp({ clientDistDir: dir })).head('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
  });

  it('only treats the /api path segment as API (e.g. /apiary is a client route)', async () => {
    const res = await request(makeApp({ clientDistDir: dir })).get('/apiary');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
  });
});
