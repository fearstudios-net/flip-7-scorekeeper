import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icon.tsx';

interface Props {
  title: ComponentChildren;
  onClose: () => void;
  children: ComponentChildren;
  /** Buttons that stay in view at the bottom. */
  footer?: ComponentChildren;
  class?: string;
}

/** Chrome's way of asking to be told about the back button. Not in every browser. */
type Watcher = new () => { onclose: (() => void) | null; destroy: () => void };

/** Smaller changes of the visible height are toolbars coming and going, not a keyboard. */
const KEYBOARD_PX = 120;

/** Sheets that are open, the top one last. Only that one can be used, and answers to Escape. */
const open: HTMLElement[] = [];

/** Puts everything under the top sheet out of reach. Without a sheet, the page itself is on top. */
function settle(): void {
  [document.getElementById('app')!, ...open].forEach((layer, i) => (layer.inert = i < open.length));
  document.documentElement.classList.toggle('has-sheet', open.length > 0);
}

/** A panel that slides up on phones and sits in the middle on larger screens. */
export function Sheet({ title, onClose, children, footer, class: extra = '' }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;

  // Before the sheet is drawn, or it could take the focus from a field somebody has already tapped.
  useLayoutEffect(() => {
    const me = layer.current!;
    const before = document.activeElement as HTMLElement | null;
    open.push(me);
    settle();
    if (!panel.current!.contains(before)) panel.current!.focus({ preventScroll: true });
    // Where there is a watcher, it hears the Escape key as well.
    const { CloseWatcher } = window as { CloseWatcher?: Watcher };
    const watcher = CloseWatcher ? new CloseWatcher() : null;
    if (watcher) watcher.onclose = () => close.current();
    const onKey = (event: KeyboardEvent) => {
      if (!watcher && event.key === 'Escape' && open.at(-1) === me) close.current();
    };
    document.addEventListener('keydown', onKey);

    // An iPhone's keyboard covers the bottom of the page without telling the layout.
    const view = window.visualViewport;
    const fit = () => {
      const covered = view!.scale === 1 && window.innerHeight - view!.height > KEYBOARD_PX;
      const { style } = layer.current!;
      style.height = covered ? `${view!.height}px` : '';
      style.top = covered ? `${view!.offsetTop}px` : '';
    };
    view?.addEventListener('resize', fit);
    view?.addEventListener('scroll', fit);
    return () => {
      watcher?.destroy();
      document.removeEventListener('keydown', onKey);
      view?.removeEventListener('resize', fit);
      view?.removeEventListener('scroll', fit);
      open.splice(open.indexOf(me), 1);
      settle();
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div class="sheet-layer" ref={layer}>
      <div class="sheet-backdrop" onClick={() => close.current()} />
      <div class={`sheet ${extra}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={panel}>
        <header class="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" class="round-button" aria-label="Close" onClick={() => close.current()}>
            <Icon name="close" />
          </button>
        </header>
        <div class="sheet-body">{children}</div>
        {footer && <footer class="sheet-foot">{footer}</footer>}
      </div>
    </div>,
    document.getElementById('sheets')!,
  );
}

/** Asks before something that is hard to take back. */
export function Confirm({ title, children, confirm, danger = false, onConfirm, onClose }: {
  title: string;
  children?: ComponentChildren;
  confirm: string;
  danger?: boolean;
  onConfirm: () => unknown;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title={title}
      onClose={onClose}
      class="is-small"
      footer={
        <>
          <button type="button" class="button is-quiet" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            class={`button ${danger ? 'is-danger' : ''}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm();
              onClose();
            }}
          >
            {confirm}
          </button>
        </>
      }
    >
      {children && <p class="muted">{children}</p>}
    </Sheet>
  );
}
