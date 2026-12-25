import { useMemo, useState } from 'preact/hooks';
import { messageOf } from '../lib/api.ts';
import { follow, navigate } from '../lib/route.ts';
import { forgetPhone, randomPerson, saveProfile, session } from '../lib/session.ts';
import { canKeepAwake, keepAwake, setKeepAwake } from '../lib/settings.ts';
import { Icon } from '../ui/icon.tsx';
import { PersonForm } from '../ui/person-form.tsx';
import { Confirm } from '../ui/sheet.tsx';
import { toast } from '../ui/toast.tsx';
import { Shell } from './shell.tsx';

/** Name, face and color, and what this phone remembers. */
export function YouPage() {
  const { profile, loaded, tables } = session.use();
  const awake = keepAwake.use();
  const start = useMemo(randomPerson, []);
  const [forgetting, setForgetting] = useState(false);
  const table = tables.find(({ invited, status }) => !invited && status !== 'finished');

  return (
    <Shell tab="/you" title="You, Flip 7 Scorekeeper" class="you">
      <h1>You</h1>
      {table && (
        <a class="button is-wide" href={`/${table.code}`} onClick={follow}>
          Back to the game
        </a>
      )}
      {loaded && (
        <PersonForm
          key={profile?.id ?? 'new'}
          start={profile ?? start}
          submit="Save"
          onSubmit={async (person) => {
            try {
              await saveProfile(person);
              toast('Saved.');
            } catch (error) {
              toast(messageOf(error));
            }
          }}
        />
      )}
      <div class="menu">
        {profile && (
          <a href={`/players/${profile.id}`} onClick={follow}>
            <Icon name="trophy" /> My numbers
          </a>
        )}
        {canKeepAwake && (
          <button type="button" role="switch" aria-checked={awake} onClick={() => setKeepAwake(!awake)}>
            <Icon name="phone" /> Keep the screen on during a game <span class="switch" />
          </button>
        )}
        {profile && (
          <button type="button" class="is-danger" onClick={() => setForgetting(true)}>
            <Icon name="trash" /> Forget this phone
          </button>
        )}
      </div>
      <p class="muted small-print">
        There are no accounts. This phone remembers who you are, and your finished games stay with it. Made by fans for keeping score at the
        table, and not connected to the publisher of Flip 7.
      </p>
      {forgetting && (
        <Confirm
          title="Forget this phone?"
          confirm="Forget it"
          danger
          onConfirm={async () => {
            try {
              await forgetPhone();
              navigate('/');
            } catch (error) {
              toast(messageOf(error));
            }
          }}
          onClose={() => setForgetting(false)}
        >
          Your name, history and numbers are gone from this phone for good. The people you played with keep their copies of the games.
        </Confirm>
      )}
    </Shell>
  );
}
