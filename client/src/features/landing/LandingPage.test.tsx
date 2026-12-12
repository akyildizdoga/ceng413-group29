import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingPage } from './LandingPage';

function mockFetch(response: Promise<Response>) {
  return vi.spyOn(globalThis, 'fetch').mockReturnValue(response);
}

describe('LandingPage', () => {
  it('shows the product name and headline', () => {
    mockFetch(new Promise(() => {}));
    render(<LandingPage />);
    expect(screen.getByText('Ripple')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/traced end to end/i);
  });

  it('reports a healthy system from /api/v1/meta', async () => {
    const spy = mockFetch(Promise.resolve(Response.json({ name: 'Ripple', version: '0.1.0', database: 'up' })));
    render(<LandingPage />);
    expect(await screen.findByText('All systems operational')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith('/api/v1/meta', expect.anything());
  });

  it('reports an unavailable database', async () => {
    mockFetch(Promise.resolve(Response.json({ name: 'Ripple', version: '0.1.0', database: 'down' })));
    render(<LandingPage />);
    expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
  });

  it('reports an unreachable server', async () => {
    mockFetch(Promise.resolve(new Response('oops', { status: 502 })));
    render(<LandingPage />);
    expect(await screen.findByText('Server unreachable')).toBeInTheDocument();
  });
});
