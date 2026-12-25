import type { ComponentChildren } from 'preact';
import { useId, useState } from 'preact/hooks';
import { type Person, AVATARS, COLORS, NAME_LENGTH, cleanName } from '../../shared/people.ts';
import { Avatar } from './avatar.tsx';

interface Props {
  start: Person;
  submit: string;
  onSubmit: (person: Person) => Promise<unknown>;
  /** Colors other people at the table already have. */
  taken?: readonly string[];
  nameLabel?: string;
  children?: ComponentChildren;
}

/** Name, face and color. */
export function PersonForm({ start, submit, onSubmit, taken = [], nameLabel = 'Your name', children }: Props) {
  const [person, setPerson] = useState(start);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const id = useId();

  const send = async (event: Event) => {
    event.preventDefault();
    const name = cleanName(person.name);
    if (!name) {
      setProblem('Enter a name so the others know who is who.');
      document.getElementById(id)?.focus();
      return;
    }
    setBusy(true);
    await onSubmit({ ...person, name });
    setBusy(false);
  };

  return (
    <form class="person-form" onSubmit={send} noValidate>
      <div class="person-name">
        <Avatar person={person} size={64} />
        <div class="field">
          <label for={id}>{nameLabel}</label>
          <input
            id={id}
            class="input"
            type="text"
            value={person.name}
            maxLength={NAME_LENGTH}
            autoComplete="given-name"
            autoCapitalize="words"
            spellcheck={false}
            enterkeyhint="go"
            aria-invalid={problem ? 'true' : undefined}
            aria-describedby={problem ? `${id}-problem` : undefined}
            onInput={({ currentTarget }) => {
              setPerson((current) => ({ ...current, name: currentTarget.value }));
              setProblem('');
            }}
          />
          {problem && (
            <p class="field-problem" id={`${id}-problem`}>
              {problem}
            </p>
          )}
        </div>
      </div>

      <fieldset class="picker">
        <legend>Face</legend>
        <div class="faces-grid">
          {AVATARS.map((avatar) => (
            <button
              key={avatar}
              type="button"
              class="face-choice"
              aria-pressed={avatar === person.avatar}
              onClick={() => setPerson((current) => ({ ...current, avatar }))}
            >
              {avatar}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset class="picker">
        <legend>Color</legend>
        <div class="colors-grid">
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              class={`color-choice of-${color}`}
              aria-label={color}
              aria-pressed={color === person.color}
              disabled={taken.includes(color) && color !== person.color}
              onClick={() => setPerson((current) => ({ ...current, color }))}
            />
          ))}
        </div>
      </fieldset>

      {children}
      <div class="person-submit">
        <button type="submit" class="button is-wide" disabled={busy}>
          {submit}
        </button>
      </div>
    </form>
  );
}
