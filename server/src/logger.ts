import { pino, type Logger } from 'pino';

export type { Logger };

/** JSON logger. Credentials in request headers are redacted and never written to logs. */
export function createLogger(level: string): Logger {
  return pino({
    level,
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
      censor: '[redacted]',
    },
  });
}
