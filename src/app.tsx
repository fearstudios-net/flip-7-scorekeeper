import { useEffect } from 'preact/hooks';
import { CODE_PATTERN } from '../shared/api.ts';
import { follow, usePath } from './lib/route.ts';
import { refreshSession, session } from './lib/session.ts';
import { GamePage } from './pages/game.tsx';
import { HistoryPage } from './pages/history.tsx';
import { Home } from './pages/home.tsx';
import { PersonPage } from './pages/person.tsx';
import { PlayersPage } from './pages/players.tsx';
import { YouPage } from './pages/you.tsx';
import { TablePage } from './table/page.tsx';

export function App() {
  const [first = '', second = ''] = usePath().slice(1).split('/').map(decodeURIComponent);

  useEffect(() => {
    void refreshSession();
    const retry = () => {
      if (!session.get().loaded && document.visibilityState === 'visible') void refreshSession();
    };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, []);

  if (CODE_PATTERN.test(first)) return <TablePage key={first} code={first} />;
  switch (first) {
    case '':
      return <Home />;
    case 'history':
      return <HistoryPage />;
    case 'game':
      return <GamePage key={second} id={second} />;
    case 'players':
      return second ? <PersonPage key={second} id={second} /> : <PlayersPage />;
    case 'you':
      return <YouPage />;
  }
  return (
    <main class="page no-game">
      <h1>Nothing here</h1>
      <p class="muted">This address does not lead to a game.</p>
      <a class="button" href="/" onClick={follow}>
        Go to the start page
      </a>
    </main>
  );
}
