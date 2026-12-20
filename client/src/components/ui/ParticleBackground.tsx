import { useEffect, useRef } from 'react';

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
};

const CONNECTION_DISTANCE = 148;
const POINTER_RADIUS = 200;
const MAX_PARTICLES = 180;
const FRAME_INTERVAL = 1000 / 30;

/** A decorative, theme-aware connection network for the shared application shell. */
export function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let context: CanvasRenderingContext2D | null;
    try {
      context = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!context) return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    let dark = root.classList.contains('dark');
    let visible = document.visibilityState === 'visible';
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let particles: Particle[] = [];
    let pointer: { x: number; y: number } | null = null;
    let frame: number | null = null;
    let lastFrameTime = 0;

    const draw = (move: boolean) => {
      context.clearRect(0, 0, width, height);
      context.lineWidth = 0.7;

      if (move) {
        for (const particle of particles) {
          particle.x += particle.vx;
          particle.y += particle.vy;

          if (pointer) {
            const dx = particle.x - pointer.x;
            const dy = particle.y - pointer.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance > 0 && distance < POINTER_RADIUS) {
              const push = 0.8 * (1 - distance / POINTER_RADIUS);
              particle.x += (dx / distance) * push;
              particle.y += (dy / distance) * push;
            }
          }

          if (particle.x < -8) particle.x = width + 8;
          else if (particle.x > width + 8) particle.x = -8;
          if (particle.y < -8) particle.y = height + 8;
          else if (particle.y > height + 8) particle.y = -8;
        }
      }

      const lineColor = dark ? '117, 184, 255' : '79, 70, 229';
      for (let i = 0; i < particles.length; i += 1) {
        const first = particles[i]!;
        for (let j = i + 1; j < particles.length; j += 1) {
          const second = particles[j]!;
          const dx = first.x - second.x;
          const dy = first.y - second.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance >= CONNECTION_DISTANCE) continue;

          context.strokeStyle = `rgba(${lineColor}, ${0.28 * (1 - distance / CONNECTION_DISTANCE)})`;
          context.beginPath();
          context.moveTo(first.x, first.y);
          context.lineTo(second.x, second.y);
          context.stroke();
        }
      }

      context.fillStyle = dark ? 'rgba(147, 197, 253, 0.64)' : 'rgba(79, 70, 229, 0.56)';
      for (const particle of particles) {
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fill();
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const count = Math.min(MAX_PARTICLES, Math.max(48, Math.round((width * height) / 4_800)));
      particles = Array.from({ length: count }, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.1 + Math.random() * 0.06;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 1.3 + Math.random() * 0.8,
        };
      });
      draw(false);
    };

    const animate = (time: number) => {
      frame = null;
      if (!visible || motionPreference.matches) return;
      if (time - lastFrameTime >= FRAME_INTERVAL) {
        draw(true);
        lastFrameTime = time;
      }
      frame = window.requestAnimationFrame(animate);
    };

    const startAnimation = () => {
      if (!motionPreference.matches && visible && frame === null) {
        lastFrameTime = 0;
        frame = window.requestAnimationFrame(animate);
      }
    };

    const stopAnimation = () => {
      if (frame === null) return;
      window.cancelAnimationFrame(frame);
      frame = null;
    };

    const onMotionPreferenceChange = () => {
      if (motionPreference.matches) {
        stopAnimation();
        draw(false);
      } else {
        startAnimation();
      }
    };

    const onVisibilityChange = () => {
      visible = document.visibilityState === 'visible';
      if (visible) startAnimation();
      else stopAnimation();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointer = { x: event.clientX, y: event.clientY };
    };
    const clearPointer = () => {
      pointer = null;
    };

    const themeObserver = new MutationObserver(() => {
      dark = root.classList.contains('dark');
      draw(false);
    });
    themeObserver.observe(root, { attributes: true, attributeFilter: ['class'] });

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', clearPointer);
    window.addEventListener('blur', clearPointer);
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionPreference.addEventListener('change', onMotionPreferenceChange);
    resize();
    startAnimation();

    return () => {
      stopAnimation();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', clearPointer);
      window.removeEventListener('blur', clearPointer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionPreference.removeEventListener('change', onMotionPreferenceChange);
      themeObserver.disconnect();
    };
  }, []);

  return (
    <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1] h-screen w-screen" />
  );
}
