import { useState } from 'preact/hooks';
import { isFlip7 } from '../../shared/cards.ts';
import { type Seat, canScore, roundScore, total } from '../../shared/game.ts';
import { navigate } from '../lib/route.ts';
import { count, score } from '../lib/words.ts';
import { Avatar } from '../ui/avatar.tsx';
import { Icon } from '../ui/icon.tsx';
import { Numbers } from '../ui/numbers.tsx';
import { Confirm, Sheet } from '../ui/sheet.tsx';
import { GuestSheet } from './guest-sheet.tsx';
import { isAway, useTable } from './context.ts';

interface Props {
  seat: Seat;
  /** Opens card entry for this player's hand in the current round. */
  onEnter?: (() => void) | undefined;
  onClose: () => void;
}

/** One player: how their game is going, and what can be done about it. */
export function PlayerSheet({ seat, onEnter, onClose }: Props) {
  const { link, room, live, me, mySeat, isHost } = useTable();
  const [asking, setAsking] = useState<'remove' | 'edit' | null>(null);
  const { game } = room;
  const isMe = mySeat?.id === seat.id;
  const isGuest = seat.profileId === null;
  const player = game?.players.find(({ seatId }) => seatId === seat.id);
  const mayRemove = !seat.gone && !isMe && (isHost || (isGuest && seat.addedBy === me));
  const mayScore = canScore(room, seat, me);

  if (asking === 'edit') return <GuestSheet seat={seat} onClose={onClose} />;
  if (asking === 'remove') {
    return (
      <Confirm
        title={`Remove ${seat.name}?`}
        confirm="Remove"
        danger
        onConfirm={() => link.act({ type: 'remove', seatId: seat.id })}
        onClose={onClose}
      >
        {game ? 'Their scores stay on the sheet. They can come back with the code.' : 'They can come back with the code.'}
      </Confirm>
    );
  }

  const rounds = game ? game.rounds.filter((round) => round[seat.id]) : [];
  const best = game ? Math.max(0, ...rounds.map((round) => roundScore(game, round, seat.id))) : 0;

  return (
    <Sheet
      class="is-small"
      onClose={onClose}
      title={
        <span class="hand-title">
          <Avatar person={seat} size={44} away={isAway(seat, live)} />
          <span>
            {seat.name}
            <small>
              {seat.gone ? 'Left the game' : isGuest ? 'No phone' : room.hostId === seat.profileId ? 'Host' : isAway(seat, live) ? 'Phone is asleep or closed' : 'Here now'}
            </small>
          </span>
        </span>
      }
    >
      {game && rounds.length > 0 && (
        <Numbers
          list={[
            ['Total', score(total(game, seat.id))],
            ['Best round', best],
            ['Average', score(Math.round(total(game, seat.id) / rounds.length))],
            ['Busts', rounds.filter((round) => round[seat.id]!.end === 'bust').length],
            ['Flip 7s', rounds.filter((round) => isFlip7(round[seat.id]!)).length],
          ]}
        />
      )}
      <div class="menu">
        {onEnter && mayScore && player?.active && game?.open && (
          <button type="button" onClick={onEnter}>
            <Icon name="cards" /> {isMe ? 'Enter my cards' : `Enter cards for ${seat.name}`}
          </button>
        )}
        {isMe && (
          <button type="button" onClick={() => navigate('/you')}>
            <Icon name="edit" /> Change my name, face or color
          </button>
        )}
        {isGuest && mayScore && !seat.gone && (
          <button type="button" onClick={() => setAsking('edit')}>
            <Icon name="edit" /> Change name, face or color
          </button>
        )}
        {isHost && !isMe && !isGuest && !seat.gone && (
          <button
            type="button"
            onClick={async () => {
              if (await link.act({ type: 'make-host', seatId: seat.id })) onClose();
            }}
          >
            <Icon name="crown" /> Make {seat.name} the host
          </button>
        )}
        {mayRemove && (
          <button type="button" class="is-danger" onClick={() => setAsking('remove')}>
            <Icon name="trash" /> Remove from the game
          </button>
        )}
      </div>
      {game && rounds.length === 0 && !onEnter && <p class="muted">{count(0, 'round')} played so far.</p>}
    </Sheet>
  );
}
