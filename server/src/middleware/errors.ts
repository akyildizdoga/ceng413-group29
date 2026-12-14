import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiError } from '@ripple/shared';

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

function body(code: string, message: string, details?: unknown): ApiError {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

/** JSON 404 for unknown /api routes (the SPA fallback handles everything else). */
export const apiNotFound: RequestHandler = (req, res) => {
  res.status(404).json(body('NOT_FOUND', `No API route for ${req.method} ${req.baseUrl}${req.path}`));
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
