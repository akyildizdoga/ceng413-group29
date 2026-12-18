import { appInfoSchema } from '@ripple/shared';
import { describe, expect, it, vi } from 'vitest';
import { apiGet, apiSend, type ApiRequestError } from './http';

describe('API helpers', () => {
  it('validates successful GET responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ name: 'Ripple', version: '1.2.3', database: 'up' }),
    );

    await expect(apiGet('/api/v1/meta', appInfoSchema)).resolves.toEqual({
      name: 'Ripple',
      version: '1.2.3',
      database: 'up',
    });
  });

  it('sends JSON and validates successful mutations', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ name: 'Ripple', version: '1.2.3', database: 'up' }));

    await apiSend('POST', '/api/v1/projects', { key: 'RIP' }, appInfoSchema);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/projects',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ key: 'RIP' }),
      }),
    );
  });

  it('throws ApiRequestError with the backend error details', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json(
        { error: { code: 'CONFLICT', message: 'Project key already exists', details: { key: 'RIP' } } },
        { status: 409 },
      ),
    );

    await expect(apiGet('/api/v1/projects', appInfoSchema)).rejects.toMatchObject({
      name: 'ApiRequestError',
      status: 409,
      code: 'CONFLICT',
      message: 'Project key already exists',
      details: { key: 'RIP' },
    } satisfies Partial<ApiRequestError>);
  });
});
