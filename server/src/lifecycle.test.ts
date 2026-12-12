import { describe, expect, it, vi } from 'vitest';
import { createShutdown, type ShutdownDeps } from './lifecycle.js';
import { silentLogger } from './test/helpers.js';

function fakeDeps(overrides: Partial<ShutdownDeps> = {}) {
  const calls: string[] = [];
  const deps: ShutdownDeps = {
    server: {
      close: vi.fn((cb?: (err?: Error) => void) => {
        calls.push('server.close');
        cb?.();
        return undefined as never;
      }),
      closeIdleConnections: vi.fn(() => calls.push('closeIdle')),
      closeAllConnections: vi.fn(() => calls.push('closeAll')),
    },
    closeDatabase: vi.fn(async () => {
      calls.push('db.end');
    }),
    logger: silentLogger,
    timeoutMs: 1000,
    markStopping: vi.fn(() => calls.push('markStopping')),
    exit: vi.fn((code: number) => {
      calls.push(`exit:${code}`);
    }),
    ...overrides,
  };
  return { deps, calls };
}

describe('createShutdown', () => {
  it('stops readiness, drains the server, closes the database, then exits 0', async () => {
    const { deps, calls } = fakeDeps();
    await createShutdown(deps)('SIGTERM');
    expect(calls).toEqual(['markStopping', 'server.close', 'closeIdle', 'db.end', 'exit:0']);
  });

  it('runs only once when signals repeat', async () => {
    const { deps } = fakeDeps();
    const shutdown = createShutdown(deps);
    await shutdown('SIGTERM');
    await shutdown('SIGTERM');
    expect(deps.exit).toHaveBeenCalledTimes(1);
  });

  it('forces exit 1 when draining exceeds the timeout', async () => {
    vi.useFakeTimers();
    try {
      const { deps, calls } = fakeDeps({
        timeoutMs: 1000,
        server: {
          close: vi.fn(() => undefined as never), // never calls back: a request is still running
          closeIdleConnections: vi.fn(),
          closeAllConnections: vi.fn(() => {}),
        },
      });
      void createShutdown(deps)('SIGTERM');
      await vi.advanceTimersByTimeAsync(1000);
      expect(deps.server.closeAllConnections).toHaveBeenCalled();
      expect(calls).toContain('exit:1');
    } finally {
      vi.useRealTimers();
    }
  });

  it('exits 1 when closing the database fails', async () => {
    const { deps, calls } = fakeDeps({ closeDatabase: vi.fn(async () => Promise.reject(new Error('boom'))) });
    await createShutdown(deps)('SIGTERM');
    expect(calls.at(-1)).toBe('exit:1');
  });
});
