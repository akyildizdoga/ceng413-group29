import { describe, expect, it, vi } from 'vitest';
import { STATUS_POLL_INTERVAL_MS } from '@ripple/shared';
import { statusRefetchInterval } from './useStatusQuery';

describe('status polling', () => {
  it('polls every five seconds while the tab is visible', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    expect(statusRefetchInterval()).toBe(STATUS_POLL_INTERVAL_MS);
  });

  it('does not poll while the tab is hidden', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    expect(statusRefetchInterval()).toBe(false);
  });
});
