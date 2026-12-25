import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

export const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Slides the children of a list to their new places when the order changes. Children need a data-key. */
export function useReorder(list: RefObject<HTMLElement | null>, order: string): void {
  const last = useRef({ order, places: new Map<string, number>() });
  // Measured on every draw, so the starting places are right even after the layout changed.
  useLayoutEffect(() => {
    const { order: before, places } = last.current;
    const now = new Map<string, number>();
    for (const child of (list.current?.children ?? []) as Iterable<HTMLElement>) {
      const { key } = child.dataset;
      if (!key) continue;
      const top = child.offsetTop;
      now.set(key, top);
      const from = places.get(key);
      if (before !== order && from !== undefined && from !== top && !reducedMotion()) {
        // Waits for the bars to grow first, so it is clear why somebody moved up.
        child.animate([{ transform: `translateY(${from - top}px)` }, { transform: 'none' }], {
          duration: 650,
          delay: 450,
          fill: 'backwards',
          easing: 'cubic-bezier(.3, 1.3, .5, 1)',
        });
      }
    }
    last.current = { order, places: now };
  });
}

/** Counts from the last number shown to the new one. */
export function useCount(target: number, duration = 700): number {
  const [shown, setShown] = useState(target);
  const latest = useRef(target);
  useEffect(() => {
    const from = latest.current;
    if (from === target) return;
    if (reducedMotion()) {
      latest.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / duration);
      latest.current = Math.round(from + (target - from) * (1 - (1 - t) ** 3));
      setShown(latest.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return shown;
}

/** The value from the previous draw. */
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T>(undefined);
  useEffect(() => {
    ref.current = value;
  });
  return ref.current;
}
