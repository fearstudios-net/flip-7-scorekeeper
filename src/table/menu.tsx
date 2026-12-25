import { useState } from 'preact/hooks';
import { waitingFor } from '../../shared/game.ts';
import { navigate } from '../lib/route.ts';
import { canKeepAwake, keepAwake, setKeepAwake } from '../lib/settings.ts';
import { listNames } from '../lib/words.ts';
import { Icon } from '../ui/icon.tsx';
import { Confirm, Sheet } from '../ui/sheet.tsx';
import { seatOf, useTable } from './context.ts';
import { GuestSheet } from './guest-sheet.tsx';
import { InviteSheet } from './invite.tsx';
import { TargetPicker } from './target-picker.tsx';

type Page = 'invite' | 'guest' | 'target' | 'close-round' | 'end' | 'leave';

/** Everything about the game that is not about cards. */
export function TableMenu({ onClose }: { onClose: () => void }) {
  const { link, room, me, mySeat, isHost, hostSeat, hostAway } = useTable();
  const [page, setPage] = useState<Page | null>(null);
  const awake = keepAwake.use();
  const { game } = room;
  const playing = game?.status === 'playing' || game?.status === 'tied';
  const missing = game ? waitingFor(game).map((seatId) => seatOf(room, seatId).name) : [];
  const roundStarted = game?.open ? Object.keys(game.open).length > 0 : false;

  switch (page) {
    case 'invite':
      return <InviteSheet code={room.code} onClose={onClose} />;
    case 'guest':
      return <GuestSheet onClose={onClose} />;
    case 'target':
      return (
        <Sheet title="Race to" onClose={onClose} class="is-small">
          <TargetPicker target={game?.rules.target ?? room.rules.target} onPick={(target) => void link.act({ type: 'rules', target })} />
        </Sheet>
      );
    case 'close-round':
      return (
        <Confirm
          title={`End round ${game!.rounds.length + 1}?`}
          confirm="End the round"
          onConfirm={() => link.act({ type: 'close-round', gameId: game!.id, round: game!.rounds.length })}
          onClose={onClose}
        >
          {listNames(missing)} {missing.length === 1 ? 'has' : 'have'} not entered anything yet. You can still fill it in on the score sheet.
        </Confirm>
      );
    case 'end':
      return (
        <Confirm
          title="End the game now?"
          confirm="End the game"
          danger
          onConfirm={() => link.act({ type: 'end-game', gameId: game!.id })}
          onClose={onClose}
        >
          {game!.rounds.length === 0
            ? 'No round is finished yet, so this goes back to the start.'
            : `Whoever is ahead wins.${roundStarted ? ` Round ${game!.rounds.length + 1} is not finished, so it does not count.` : ''}`}
        </Confirm>
      );
    case 'leave':
      return (
        <Confirm
          title="Leave this game?"
          confirm="Leave"
          danger
          onConfirm={async () => {
            if (await link.act({ type: 'leave' })) navigate('/');
          }}
          onClose={onClose}
        >
          Your scores stay on the sheet, and the others carry on without you.
          {isHost && room.seats.some((seat) => !seat.gone && seat.profileId && seat.profileId !== me) && ' Somebody else becomes the host.'}
        </Confirm>
      );
  }

  return (
    <Sheet title="Game" onClose={onClose} class="is-small">
      <div class="menu">
        <button type="button" onClick={() => setPage('invite')}>
          <Icon name="qr" /> Show the code
        </button>
        {(mySeat || isHost) && (
          <button type="button" onClick={() => setPage('guest')}>
            <Icon name="add-person" /> Add someone without a phone
          </button>
        )}
        {isHost && playing && (
          <button type="button" onClick={() => setPage('target')}>
            <Icon name="flag" /> Change the target
          </button>
        )}
        {isHost && game?.open && roundStarted && missing.length > 0 && (
          <button type="button" onClick={() => setPage('close-round')}>
            <Icon name="check" /> End this round now
          </button>
        )}
        {!isHost && mySeat && hostAway && (
          <button
            type="button"
            onClick={async () => {
              if (await link.act({ type: 'take-host' })) onClose();
            }}
          >
            <Icon name="crown" /> Take over from {hostSeat?.name ?? 'the host'}
          </button>
        )}
        {canKeepAwake && (
          <button type="button" role="switch" aria-checked={awake} onClick={() => setKeepAwake(!awake)}>
            <Icon name="phone" /> Keep the screen on <span class="switch" />
          </button>
        )}
        {isHost && playing && (
          <button type="button" class="is-danger" onClick={() => setPage('end')}>
            <Icon name="flag" /> End the game
          </button>
        )}
        {mySeat && (
          <button type="button" class="is-danger" onClick={() => setPage('leave')}>
            <Icon name="leave" /> Leave the game
          </button>
        )}
      </div>
    </Sheet>
  );
}
