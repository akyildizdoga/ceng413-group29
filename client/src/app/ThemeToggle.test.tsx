import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from './ThemeToggle';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem('ripple.theme');
  delete document.documentElement.dataset.theme;
});

describe('ThemeToggle', () => {
  it.each([true, false])('uses the system preference on first visit (dark=%s)', (dark) => {
    vi.stubGlobal('matchMedia', () => ({ matches: dark }));
    render(<ThemeToggle />);
    expect(document.documentElement.dataset.theme).toBe(dark ? 'dark' : 'light');
    expect(localStorage.getItem('ripple.theme')).toBeNull();
  });

  it('remembers a manual choice across visits and can switch back', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const view = render(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    view.unmount();
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('ripple.theme')).toBe('light');
  });

  it('keeps working when storage is unavailable', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const blocked = () => {
      throw new Error('Storage blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
