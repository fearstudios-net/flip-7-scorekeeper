import { useState } from 'preact/hooks';
import { MAX_TARGET, MIN_TARGET, TARGETS } from '../../shared/game.ts';

/** How many points win the game: a usual one, or any other. */
export function TargetPicker({ target, onPick }: { target: number; onPick: (target: number) => void }) {
  const isUsual = (TARGETS as readonly number[]).includes(target);
  const [custom, setCustom] = useState(!isUsual);
  const [text, setText] = useState(String(target));
  const value = Number(text);
  const valid = Number.isInteger(value) && value >= MIN_TARGET && value <= MAX_TARGET;

  return (
    <div class="target-picker">
      <div class="options" role="group" aria-label="Points to win">
        {TARGETS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={!custom && option === target}
            onClick={() => {
              setCustom(false);
              setText(String(option));
              onPick(option);
            }}
          >
            {option}
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => setCustom(true)}>
          {custom && !isUsual ? target : 'Other'}
        </button>
      </div>
      {custom && (
        <form
          class="target-custom"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) onPick(value);
          }}
        >
          <input
            class="input"
            type="text"
            inputMode="numeric"
            aria-label={`Points to win, from ${MIN_TARGET} to ${MAX_TARGET}`}
            value={text}
            onInput={({ currentTarget }) => setText(currentTarget.value.replace(/\D/g, '').slice(0, 4))}
          />
          <button type="submit" class="button is-quiet" disabled={!valid || value === target}>
            Set
          </button>
          {!valid && <p class="field-problem">Pick a number from {MIN_TARGET} to {MAX_TARGET}.</p>}
        </form>
      )}
    </div>
  );
}
