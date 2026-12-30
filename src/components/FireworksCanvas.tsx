import { useEffect, useRef } from 'react';
import { AudioFX } from '../game/audio';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  radius: number;
  color: string;
  gravity: number;
}

const PALETTE = ['#2563EB', '#059669', '#D97706', '#DC2626', '#38BDF8', '#FEF08A'];

interface FireworksCanvasProps {
  active: boolean;
  fullScreen?: boolean;
  burstKey?: { id: number; colorHex: string } | null;
}

export function FireworksCanvas({
  active,
  fullScreen = false,
  burstKey = null,
}: FireworksCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      return { w, h, dpr };
    };

    const spawn = (x: number, y: number, colors: string[], count: number, speedScale: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = (1.4 + Math.random() * 3.2) * speedScale;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.017 + Math.random() * 0.015,
          radius: 1.8 + Math.random() * 2.3,
          color: colors[i % colors.length],
          gravity: 0.055 * speedScale,
        });
      }
    };

    const step = () => {
      const { w, h } = syncSize();
      ctx.clearRect(0, 0, w, h);
      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.985;
        p.alpha -= p.decay;
        if (p.alpha <= 0) {
          list.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (list.length > 0 || (active && fullScreen)) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    let timer: number | null = null;
    const stopLoop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const startFullScreen = () => {
      if (!fullScreen || !active || document.hidden) return;
      const launch = () => {
        if (document.hidden) {
          stopLoop();
          return;
        }
        const { w, h, dpr } = syncSize();
        AudioFX.fireworkLaunch(0);
        AudioFX.fireworkBurst(0.14);
        spawn(
          w * (0.16 + Math.random() * 0.68),
          h * (0.16 + Math.random() * 0.44),
          PALETTE,
          36,
          1.05 * dpr
        );
        if (rafRef.current === null) rafRef.current = requestAnimationFrame(step);
      };
      launch();
      timer = window.setInterval(launch, 900);
    };

    if (fullScreen && active) {
      startFullScreen();
    }

    if (!fullScreen && burstKey && !document.hidden) {
      const { w, h, dpr } = syncSize();
      spawn(w * 0.5, h * 0.5, [burstKey.colorHex, '#FEF08A', '#FFFFFF'], 26, 0.85 * dpr);
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(step);
    }

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else if (fullScreen && active) {
        startFullScreen();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopLoop();
      if (fullScreen) {
        particlesRef.current = [];
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
  }, [active, fullScreen, burstKey]);

  if (fullScreen && !active) return null;

  return (
    <canvas
      ref={canvasRef}
      className={
        fullScreen
          ? 'fixed inset-0 w-screen h-screen pointer-events-none z-40'
          : 'absolute inset-0 w-full h-full pointer-events-none z-[70]'
      }
      aria-hidden="true"
    />
  );
}
