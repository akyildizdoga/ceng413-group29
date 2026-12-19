import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from './ThemeToggle';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem('ripple-theme');
  localStorage.removeItem('ripple.theme');
  document.documentElement.classList.remove('dark');
});

describe('ThemeToggle', () => {
  it.each([true, false])('uses the system preference on first visit (dark=%s)', (dark) => {
    vi.stubGlobal('matchMedia', () => ({ matches: dark }));
    render(<ThemeToggle />);
    expect(document.documentElement.classList.contains('dark')).toBe(dark);
    expect(localStorage.getItem('ripple-theme')).toBeNull();
  });

  it('remembers a manual choice across visits and can switch back', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const view = render(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    view.unmount();
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('ripple-theme')).toBe('light');
  });

  it.each([null, 'light'] as const)('migrates the workspace key and respects the main preference (%s)', (saved) => {
    localStorage.setItem('ripple.theme', 'dark');
    if (saved) localStorage.setItem('ripple-theme', saved);
    render(<ThemeToggle />);
    expect(document.documentElement.classList.contains('dark')).toBe(!saved);
    expect(localStorage.getItem('ripple-theme')).toBe(saved ?? 'dark');
    expect(localStorage.getItem('ripple.theme')).toBeNull();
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
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
