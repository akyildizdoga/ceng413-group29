import { render, type RenderOptions } from '@testing-library/react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { createQueryClient } from '../api/queryClient';

type ProvidersOptions = Omit<RenderOptions, 'wrapper'> & {
  queryClient?: QueryClient;
  initialEntries?: string[];
};

export function renderWithProviders(ui: ReactNode, options: ProvidersOptions = {}) {
  const { queryClient = createQueryClient(), initialEntries = ['/'], ...renderOptions } = options;

  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
    renderOptions,
  );

  return { ...result, queryClient };
}

export function mockFetchJson(data: unknown, status = 200) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}
