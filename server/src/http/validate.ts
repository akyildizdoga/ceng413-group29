import type { z } from 'zod';
import { apiError } from './errors.js';

// Request parsing with the shared Zod contracts. Every route parses its params, query and body with
// these, so invalid input always gets the same 400 VALIDATION_ERROR answer with Zod's issues.

function parseWith<S extends z.ZodType>(schema: S, value: unknown, message: string): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw apiError('VALIDATION_ERROR', message, result.error.issues);
  return result.data;
}

/** `parseBody(createSprintSchema, req.body)` */
export function parseBody<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  return parseWith(schema, value, 'Invalid request body');
}

/** `parseQuery(requirementFilterSchema, req.query)` */
export function parseQuery<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  return parseWith(schema, value, 'Invalid query parameters');
}

/**
 * `parseParams(z.object({ sprintId: idSchema }), req.params)`. Checking ids here keeps a malformed
 * UUID from reaching Postgres.
 */
export function parseParams<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  return parseWith(schema, value, 'Invalid path parameters');
}
