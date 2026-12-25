import { useEffect, useRef } from 'preact/hooks';
import { reducedMotion } from '../lib/motion.ts';

const COLORS = ['#ffc53d', '#ff8466', '#63c8ff', '#b5dd4c', '#ff8fc7', '#fff3d6', '#a98bff'];

/** Little cards raining down once, then nothing. */
export function Confetti({ pieces = 130 }: { pieces?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context || reducedMotion()) return;
    const scale = Math.min(2, devicePixelRatio);
    const width = (element.width = element.clientWidth * scale);
    const height = (element.height = element.clientHeight * scale);
    const bits = Array.from({ length: pieces }, () => ({
      x: Math.random() * width,
      y: -Math.random() * height * 0.7 - 20 * scale,
      size: (7 + Math.random() * 7) * scale,
      color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
      fall: (150 + Math.random() * 190) * scale,
      sway: (16 + Math.random() * 40) * scale,
      phase: Math.random() * 7,
      spin: (Math.random() - 0.5) * 5,
      tumble: 2 + Math.random() * 5,
    }));
    const start = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      const t = (now - start) / 1000;
      let falling = false;
      context.clearRect(0, 0, width, height);
      for (const bit of bits) {
        const y = bit.y + bit.fall * t;
        if (y > height + bit.size * 2) continue;
        falling = true;
        context.save();
        context.translate(bit.x + Math.sin(t * 1.7 + bit.phase) * bit.sway, y);
        context.rotate(bit.phase + bit.spin * t);
        context.scale(1, Math.cos(bit.tumble * t + bit.phase));
        context.fillStyle = bit.color;
        context.beginPath();
        context.roundRect?.(-bit.size / 2, -bit.size * 0.7, bit.size, bit.size * 1.4, bit.size * 0.2);
        if (!context.roundRect) context.rect(-bit.size / 2, -bit.size * 0.7, bit.size, bit.size * 1.4);
        context.fill();
        context.restore();
      }
      if (falling) frame = requestAnimationFrame(draw);
      else context.clearRect(0, 0, width, height);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas class="confetti" ref={canvas} aria-hidden="true" />;
}
