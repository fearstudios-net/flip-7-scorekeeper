import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { follow } from '../lib/route.ts';
import { Icon } from '../ui/icon.tsx';
import { useTable } from './context.ts';
import { InviteSheet } from './invite.tsx';
import { TableMenu } from './menu.tsx';

/** The bar across the top of a table. */
export function TableHeader({ title, detail, showCode = true }: { title: ComponentChildren; detail?: ComponentChildren; showCode?: boolean }) {
  const { room } = useTable();
  const [open, setOpen] = useState<'invite' | 'menu' | null>(null);
  return (
    <header class="table-head">
      <div class="table-sign">
        <a href="/" onClick={follow} aria-label="Start page">
          <Icon name="back" size={24} />
        </a>
        <div class="table-title">
          <h1>{title}</h1>
          {detail && <p>{detail}</p>}
        </div>
      </div>
      {showCode && (
        <button type="button" class="code-button" aria-label={`Game code ${room.code}. Show how to join.`} onClick={() => setOpen('invite')}>
          <Icon name="qr" size={16} /> {room.code}
        </button>
      )}
      <button type="button" class="round-button" aria-label="Game menu" onClick={() => setOpen('menu')}>
        <Icon name="more" />
      </button>
      {open === 'invite' && <InviteSheet code={room.code} onClose={() => setOpen(null)} />}
      {open === 'menu' && <TableMenu onClose={() => setOpen(null)} />}
    </header>
  );
}
