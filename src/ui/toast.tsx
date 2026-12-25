import { createStore } from '../lib/store.ts';

interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void } | undefined;
}

const toasts = createStore<Toast[]>([]);
let count = 0;

export const dismiss = (id: number): void => toasts.update((list) => list.filter((toast) => toast.id !== id));

/** Shows a short message above everything else. */
export function toast(message: string, action?: Toast['action']): void {
  if (toasts.get().some((other) => other.message === message)) return;
  const id = ++count;
  toasts.update((list) => [...list.slice(-1), { id, message, action }]);
  setTimeout(() => dismiss(id), action ? 8000 : 4500);
}

export function Toasts() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      {toasts.use().map(({ id, message, action }) => (
        <div class="toast" key={id}>
          <span>{message}</span>
          {action && (
            <button
              type="button"
              onClick={() => {
                dismiss(id);
                action.run();
              }}
            >
              {action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
