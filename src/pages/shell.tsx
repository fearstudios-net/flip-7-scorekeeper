import type { ComponentChildren } from 'preact';
import { follow, useTitle } from '../lib/route.ts';
import { type IconName, Icon } from '../ui/icon.tsx';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Play', icon: 'cards' },
  { to: '/history', label: 'History', icon: 'history' },
  { to: '/players', label: 'Players', icon: 'players' },
  { to: '/you', label: 'You', icon: 'you' },
];

/** A page away from the table, with the main tabs. */
export function Shell({ tab, title, class: extra = '', children }: { tab: string; title: string; class?: string; children: ComponentChildren }) {
  useTitle(title);
  return (
    <div class="shell">
      <main class={`page ${extra}`}>{children}</main>
      <nav class="tabs" aria-label="Main">
        {TABS.map(({ to, label, icon }) => (
          <a key={to} href={to} onClick={follow} aria-current={to === tab ? 'page' : undefined}>
            <Icon name={icon} size={22} />
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}
