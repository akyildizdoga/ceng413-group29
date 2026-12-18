import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiErrorSchema, idSchema } from '@ripple/shared';
import { silentLogger } from '../test/helpers.js';
import { HttpError, errorHandler, notFound, postgresError, ruleViolation } from './errors.js';
import { parseBody, parseParams, parseQuery } from './validate.js';

/** A one-route app that throws `err`, to see what errorHandler answers. */
function appThrowing(err: unknown) {
  const app = express();
  app.use(pinoHttp({ logger: silentLogger }));
  app.get('/boom', () => {
    throw err;
  });
  app.use(errorHandler);
  return app;
}

/** What pg throws, and what Drizzle 0.44+ wraps it in (DrizzleQueryError keeps it in `cause`). */
const pgError = (code: string) => Object.assign(new Error('db said no'), { code, constraint: 'some_constraint' });
const wrapped = (code: string) => Object.assign(new Error('Failed query: ...'), { cause: pgError(code) });

describe('parseBody / parseQuery / parseParams', () => {
  const schema = z.strictObject({ name: z.string().min(1) });

  it.each([
    { parse: parseBody, message: 'Invalid request body' },
    { parse: parseQuery, message: 'Invalid query parameters' },
    { parse: parseParams, message: 'Invalid path parameters' },
  ])('$message: returns parsed data or throws 400 VALIDATION_ERROR with the Zod issues', ({ parse, message }) => {
    expect(parse(schema, { name: 'x' })).toEqual({ name: 'x' });

    const error = (() => {
      try {
        parse(schema, { name: '', extra: 1 });
      } catch (e) {
        return e;
      }
    })();
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR', message });
    const issues = (error as HttpError).details as { path: unknown[] }[];
    expect(issues.length).toBeGreaterThan(0);
  });

  it('rejects a malformed id before it reaches the database', () => {
    expect(() => parseParams(z.object({ sprintId: idSchema }), { sprintId: 'not-a-uuid' })).toThrow(HttpError);
  });
});

describe('errorHandler', () => {
  it.each([
    { name: 'HttpError', err: new HttpError(418, 'TEAPOT', 'short and stout'), status: 418, code: 'TEAPOT' },
    { name: 'notFound', err: notFound('Sprint'), status: 404, code: 'NOT_FOUND' },
    { name: 'ruleViolation', err: ruleViolation('Sprint is completed'), status: 422, code: 'RULE_VIOLATION' },
    { name: 'pg 23505 unique', err: pgError('23505'), status: 409, code: 'CONFLICT' },
    { name: 'pg 23503 foreign key', err: pgError('23503'), status: 409, code: 'CONFLICT' },
    { name: 'pg 23514 check', err: pgError('23514'), status: 422, code: 'RULE_VIOLATION' },
    { name: 'pg 22P02 bad uuid text', err: pgError('22P02'), status: 400, code: 'VALIDATION_ERROR' },
    { name: 'Drizzle-wrapped 23505', err: wrapped('23505'), status: 409, code: 'CONFLICT' },
    { name: 'Drizzle-wrapped 23514', err: wrapped('23514'), status: 422, code: 'RULE_VIOLATION' },
    { name: 'other pg code', err: pgError('40P01'), status: 500, code: 'INTERNAL_ERROR' },
    {
      name: 'Node error with a code',
      err: Object.assign(new Error('x'), { code: 'EPIPE' }),
      status: 500,
      code: 'INTERNAL_ERROR',
    },
    { name: 'plain Error', err: new Error('secret internals'), status: 500, code: 'INTERNAL_ERROR' },
  ])('$name -> $status $code', async ({ err, status, code }) => {
    const res = await request(appThrowing(err)).get('/boom');
    expect(res.status).toBe(status);
    expect(apiErrorSchema.parse(res.body).error.code).toBe(code);
  });

  it('keeps SQL, constraint names and internal messages out of the response', async () => {
    for (const err of [wrapped('23505'), new Error('secret internals')]) {
      const res = await request(appThrowing(err)).get('/boom');
      expect(res.text).not.toMatch(/Failed query|some_constraint|secret internals|db said no/);
    }
  });

  it('passes the details of an HttpError through', async () => {
    const res = await request(appThrowing(new HttpError(400, 'VALIDATION_ERROR', 'bad', [{ path: ['x'] }]))).get(
      '/boom',
    );
    expect(res.body.error.details).toEqual([{ path: ['x'] }]);
  });
});

describe('postgresError', () => {
  it('finds the Postgres error directly or in `cause`, and ignores other codes', () => {
    expect(postgresError(pgError('23505'))?.code).toBe('23505');
    expect(postgresError(wrapped('23503'))?.code).toBe('23503');
    expect(postgresError(pgError('40P01'))).toBeUndefined();
    expect(postgresError(null)).toBeUndefined();
    expect(postgresError('23505')).toBeUndefined();
  });
});
