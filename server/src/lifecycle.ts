import type { Server } from 'node:http';
import type { Logger } from './logger.js';

export interface ShutdownDeps {
  server: Pick<Server, 'close' | 'closeIdleConnections' | 'closeAllConnections'>;
  closeDatabase: () => Promise<void>;
  logger: Logger;
  timeoutMs: number;
  /** Called first so /readyz turns 503 and the platform stops routing new traffic here. */
  markStopping: () => void;
  exit: (code: number) => void;
}

/**
 * Graceful shutdown on SIGTERM (VibeHub platform rule 7): stop being ready, stop accepting
 * connections, let in-flight requests finish, close the database pool, then exit.
 * If draining takes longer than timeoutMs, remaining connections are cut and the process exits with 1.
 */
export function createShutdown(deps: ShutdownDeps): (signal: string) => Promise<void> {
  let started = false;

  return async (signal: string) => {
    if (started) return;
    started = true;
    deps.markStopping();
    deps.logger.info({ signal }, 'shutting down: draining in-flight requests');

    const force = setTimeout(() => {
      deps.logger.error('shutdown timed out; closing remaining connections');
      deps.server.closeAllConnections();
      deps.exit(1);
    }, deps.timeoutMs);
    force.unref();

    try {
      await new Promise<void>((resolve) => {
        deps.server.close(() => resolve());
        deps.server.closeIdleConnections();
      });
      await deps.closeDatabase();
      clearTimeout(force);
      deps.logger.info('shutdown complete');
      deps.exit(0);
    } catch (err) {
      clearTimeout(force);
      deps.logger.error({ err }, 'error during shutdown');
      deps.exit(1);
    }
  };
}
