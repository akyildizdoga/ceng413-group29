import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiError, ApiErrorCode } from '@ripple/shared';
import { API_ERROR_STATUS } from '@ripple/shared';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Builds an HttpError whose status always matches the shared code table (shared/src/errors.ts). */
export function apiError(code: ApiErrorCode, message: string, details?: unknown): HttpError {
  return new HttpError(API_ERROR_STATUS[code], code, message, details);
}

/** 404 NOT_FOUND, e.g. `throw notFound('Sprint')`. */
export function notFound(what: string): HttpError {
  return apiError('NOT_FOUND', `${what} not found`);
}

/** 422 RULE_VIOLATION: the request is well-formed but breaks a business rule. */
export function ruleViolation(message: string): HttpError {
  return apiError('RULE_VIOLATION', message);
}

function body(code: string, message: string, details?: unknown): ApiError {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

/**
 * Postgres errors that mean "the request broke a rule the database enforces", not "the server is broken".
 * Services catch the cases they can explain better (e.g. the E12 index) and throw their own message;
 * these generic answers are the safety net.
 */
const POSTGRES_ERRORS: Record<string, { code: ApiErrorCode; message: string }> = {
  '23505': { code: 'CONFLICT', message: 'This conflicts with an existing record' }, // unique_violation
  '23503': { code: 'CONFLICT', message: 'This conflicts with related records' }, // foreign_key_violation
  '23514': { code: 'RULE_VIOLATION', message: 'This breaks a data rule' }, // check_violation
  '22P02': { code: 'VALIDATION_ERROR', message: 'A value has an invalid format' }, // invalid_text_representation
};

/** Postgres error fields we read; pg's DatabaseError has them. */
interface PgErrorLike {
  code?: unknown;
  constraint?: unknown;
}

/**
 * The Postgres error behind `err`, if any. Drizzle (0.44+) wraps driver errors in DrizzleQueryError
 * and keeps the original in `cause`, so both levels are checked.
 */
export function postgresError(err: unknown): (PgErrorLike & { code: string }) | undefined {
  for (const candidate of [err, (err as { cause?: unknown } | null)?.cause]) {
    if (typeof candidate !== 'object' || candidate === null) continue;
    const { code } = candidate as PgErrorLike;
    if (typeof code === 'string' && code in POSTGRES_ERRORS) return candidate as PgErrorLike & { code: string };
  }
  return undefined;
}

/** JSON 404 for every unknown /api path (the SPA fallback handles everything else). */
export const apiNotFound: RequestHandler = (req, res) => {
  // Path only: the query string is never echoed back (it may carry values that do not belong in responses).
  const path = req.originalUrl.split('?')[0];
  res.status(404).json(body('NOT_FOUND', `No API route for ${req.method} ${path}`));
};

/** Last middleware: uniform JSON errors, no stack traces or internals sent to clients. */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json(body(err.code, err.message, err.details));
    return;
  }
  const pgError = postgresError(err);
  if (pgError) {
    const mapped = POSTGRES_ERRORS[pgError.code]!;
    // The constraint name helps us debug but is an internal detail, so it is logged, not returned.
    req.log.info({ pgCode: pgError.code, constraint: pgError.constraint }, 'database rule refused a request');
    res.status(API_ERROR_STATUS[mapped.code]).json(body(mapped.code, mapped.message));
    return;
  }
  // Errors raised by express.json() carry an HTTP status and a type.
  const status = typeof err === 'object' && err !== null && 'status' in err ? Number(err.status) : 500;
  if (status === 400) {
    res.status(400).json(body('INVALID_JSON', 'Request body is not valid JSON'));
    return;
  }
  if (status === 413) {
    res.status(413).json(body('PAYLOAD_TOO_LARGE', 'Request body is too large'));
    return;
  }
  req.log.error({ err }, 'unhandled error');
  res.status(500).json(body('INTERNAL_ERROR', 'Something went wrong'));
};
