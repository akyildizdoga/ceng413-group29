import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParticleBackground } from './ParticleBackground';

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.classList.remove('dark');
});

function mockCanvas() {
  const context = {
    arc: vi.fn(),
    beginPath: vi.fn(),
    clearRect: vi.fn(),
    fill: vi.fn(),
    fillStyle: '',
    lineTo: vi.fn(),
    lineWidth: 0,
    moveTo: vi.fn(),
    setTransform: vi.fn(),
    stroke: vi.fn(),
    strokeStyle: '',
  };

  vi.stubGlobal('CanvasRenderingContext2D', class CanvasRenderingContext2DStub {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  return context;
}

function mockMotionPreference(reduced: boolean) {
  const addEventListener = vi.fn();
  const removeEventListener = vi.fn();
  const preference = {
    get matches() {
      return reduced;
    },
    addEventListener,
    removeEventListener,
  } as unknown as MediaQueryList;
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => preference),
  );
  return { addEventListener, removeEventListener };
}

describe('ParticleBackground', () => {
  it('draws a static theme-aware canvas when reduced motion is requested', async () => {
    const context = mockCanvas();
    const motion = mockMotionPreference(true);
    const requestFrame = vi.fn(() => 1);
    vi.stubGlobal('requestAnimationFrame', requestFrame);

    const view = render(<ParticleBackground />);
    const canvas = view.container.querySelector('canvas');

    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas).toHaveClass('pointer-events-none', 'fixed', 'z-[1]');
    expect(context.clearRect).toHaveBeenCalled();
    expect(requestFrame).not.toHaveBeenCalled();

    const initialCount = Math.min(180, Math.max(48, Math.round((window.innerWidth * window.innerHeight) / 4_800)));
    expect(context.arc).toHaveBeenCalledTimes(initialCount);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 600 });
    window.dispatchEvent(new Event('resize'));
    const resizedCount = Math.min(180, Math.max(48, Math.round((400 * 600) / 4_800)));
    expect(context.arc).toHaveBeenCalledTimes(initialCount + resizedCount);

    const lightColor = context.fillStyle;
    document.documentElement.classList.add('dark');
    await waitFor(() => expect(context.fillStyle).not.toBe(lightColor));
    expect(motion.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));

    view.unmount();
    expect(motion.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('cancels its animation frame when unmounted', () => {
    mockCanvas();
    mockMotionPreference(false);
    const requestFrame = vi.fn(() => 42);
    const cancelFrame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', requestFrame);
    vi.stubGlobal('cancelAnimationFrame', cancelFrame);

    const view = render(<ParticleBackground />);
    expect(requestFrame).toHaveBeenCalled();

    view.unmount();
    expect(cancelFrame).toHaveBeenCalledWith(42);
  });

  it('gently moves nearby particles away from a mouse pointer', () => {
    const context = mockCanvas();
    mockMotionPreference(false);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        frames.push(callback);
        return frames.length;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const view = render(<ParticleBackground />);
    const pointerMove = new Event('pointermove');
    Object.assign(pointerMove, { pointerType: 'mouse', clientX: 1, clientY: 0 });
    window.dispatchEvent(pointerMove);
    frames[0]!(34);

    const movedParticleCalls = context.arc.mock.calls.slice(-48);
    expect(movedParticleCalls.some(([x]) => x < 0)).toBe(true);
    view.unmount();
  });
});
