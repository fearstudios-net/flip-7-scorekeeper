import { useEffect } from 'preact/hooks';
import { createStore } from './store.ts';

const KEY = 'keep-awake';

const read = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== 'no';
  } catch {
    return true;
  }
};

export const canKeepAwake = 'wakeLock' in navigator;
export const keepAwake = createStore(read());

export function setKeepAwake(on: boolean): void {
  keepAwake.set(on);
  try {
    localStorage.setItem(KEY, on ? 'yes' : 'no');
  } catch {
    // Private browsing. The choice lasts until the page is closed.
  }
}

/** Keeps the screen on while a game is showing, so nobody unlocks their phone every round. */
export function useAwakeScreen(active: boolean): void {
  const wanted = keepAwake.use() && active && canKeepAwake;
  useEffect(() => {
    if (!wanted) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    // The browser drops the lock whenever the page is hidden, so it is asked for again on return.
    const ask = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (over) void lock.release();
      } catch {
        // Low battery mode, or the browser said no. The game works without it.
      }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [wanted]);
}
