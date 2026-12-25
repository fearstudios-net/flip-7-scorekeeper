import { useEffect } from 'preact/hooks';
import { createStore } from './store.ts';

const path = createStore(location.pathname);
window.addEventListener('popstate', () => path.set(location.pathname));

/** The address being shown, without the query. */
export const usePath = (): string => path.use();

export function navigate(to: string, { replace = false } = {}): void {
  if (to !== location.pathname + location.search) window.history[replace ? 'replaceState' : 'pushState'](null, '', to);
  path.set(location.pathname);
  window.scrollTo(0, 0);
}

/** Makes an ordinary link move within the app, and leaves "open in a new tab" alone. */
export function follow(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.currentTarget as HTMLAnchorElement;
  event.preventDefault();
  navigate(link.pathname + link.search);
}

export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
