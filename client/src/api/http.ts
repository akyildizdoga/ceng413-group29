import { apiErrorSchema } from '@ripple/shared';

interface ParseSchema<T> {
  parse(value: unknown): T;
}

export type ApiMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiRequestError(
      response.status,
      'INVALID_RESPONSE',
      `The server returned invalid JSON (HTTP ${response.status})`,
    );
  }
}

async function request<T>(method: string, path: string, body: unknown, schema: ParseSchema<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    throw new ApiRequestError(
      0,
      'NETWORK_ERROR',
      error instanceof Error ? error.message : 'The network request failed',
    );
  }

  const payload = await readJson(response);
  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(payload);
    if (parsed.success) {
      const { code, message, details } = parsed.data.error;
      throw new ApiRequestError(response.status, code, message, details);
    }
    throw new ApiRequestError(response.status, 'INVALID_ERROR_RESPONSE', `Request failed with HTTP ${response.status}`);
  }

  return schema.parse(payload);
}

export function apiGet<T>(path: string, schema: ParseSchema<T>): Promise<T> {
  return request('GET', path, undefined, schema);
}

export function apiSend<T>(method: ApiMethod, path: string, body: unknown, schema: ParseSchema<T>): Promise<T> {
  return request(method, path, body, schema);
}
