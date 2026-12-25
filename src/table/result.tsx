import { useEffect, useState } from 'preact/hooks';
import type { GameRecord } from '../../shared/game.ts';
import { awards } from '../../shared/history.ts';
import { resultCard, shareResult } from '../lib/result-card.ts';
import { count, listNames } from '../lib/words.ts';
import { Avatar, Faces } from '../ui/avatar.tsx';
import { Icon } from '../ui/icon.tsx';

/** Who won, large. */
export function Winners({ record, animate = false }: { record: GameRecord; animate?: boolean }) {
  const people = record.winners.map((seatId) => record.people[seatId]!);
  return (
    <div class={`winners ${animate ? 'is-new' : ''}`}>
      <div class="winners-card">
        {people.length === 1 ? <Avatar person={people[0]!} size={104} crown /> : <Faces people={people} size={72} />}
      </div>
      <h1>
        {listNames(people.map(({ name }) => name))} {people.length > 1 ? 'share the win' : 'wins!'}
      </h1>
      <p class="muted">
        {count(record.rounds.length, 'round')}, race to {record.rules.target}
        {record.endedEarly && ', stopped early'}
      </p>
    </div>
  );
}

export function Awards({ record }: { record: GameRecord }) {
  const list = awards(record);
  if (list.length === 0) return null;
  return (
    <ul class="awards">
      {list.map(({ title, seatIds, detail }) => (
        <li key={title}>
          <Faces people={seatIds.map((seatId) => record.people[seatId]!)} size={34} />
          <span>
            <small>{title}</small>
            <strong>{listNames(seatIds.map((seatId) => record.people[seatId]!.name))}</strong>
          </span>
          <span class="awards-detail">{detail}</span>
        </li>
      ))}
    </ul>
  );
}

export function ShareResult({ record }: { record: GameRecord }) {
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    let current = true;
    setFile(null);
    resultCard(record).then((ready) => current && setFile(ready), () => {});
    return () => {
      current = false;
    };
  }, [JSON.stringify([record.rounds, record.people, record.winners])]);
  return (
    <button type="button" class="button is-quiet" disabled={!file} onClick={() => file && void shareResult(file)}>
      <Icon name="share" size={18} /> Share the result
    </button>
  );
}
