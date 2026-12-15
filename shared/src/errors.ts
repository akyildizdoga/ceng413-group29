import { z } from 'zod';

/** Uniform error body returned by every /api/v1 endpoint. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

/** Error codes and their HTTP status. Feature modules use only these (docs/MODULES.md § API conventions). */
export const API_ERROR_STATUS = {
  VALIDATION_ERROR: 400, // body, params or query failed the shared Zod schema
  INVALID_JSON: 400,
  NOT_FOUND: 404,
  CONFLICT: 409, // a uniqueness rule, e.g. a second Active sprint in a project
  PAYLOAD_TOO_LARGE: 413,
  RULE_VIOLATION: 422, // a business rule, e.g. running a test that has no steps
  INTERNAL_ERROR: 500,
} as const;

export type ApiErrorCode = keyof typeof API_ERROR_STATUS;
