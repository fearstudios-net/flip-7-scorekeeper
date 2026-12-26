import { useEffect, useRef, useState } from 'preact/hooks';
import { CODE_LENGTH } from '../../shared/api.ts';
import { call, messageOf } from '../lib/api.ts';
import { navigate } from '../lib/route.ts';
import { Card, CardBack } from './cards.tsx';

/** Five face-down cards that flip over as the code is typed. */
export function CodeInput() {
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');
  const [checking, setChecking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (code.length < CODE_LENGTH) return;
    let current = true;
    setChecking(true);
    call('GET', `rooms/${code}`)
      .then(
        () => current && navigate(`/${code}`),
        (error) => {
          if (!current) return;
          setProblem(messageOf(error));
          setCode('');
          input.current?.focus();
        },
      )
      .finally(() => current && setChecking(false));
    return () => {
      current = false;
    };
  }, [code]);

  return (
    <div class="code-input">
      <label class={`code-field ${problem ? 'is-wrong' : ''}`}>
        <span class="visually-hidden">Game code, {CODE_LENGTH} digits</span>
        <input
          ref={input}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={code}
          readOnly={checking}
          aria-invalid={problem ? 'true' : undefined}
          aria-describedby="code-problem"
          onInput={({ currentTarget }) => {
            // A pasted link has digits of its own, so the last group of five is the code.
            const pasted = currentTarget.value.match(/\d{5}(?!.*\d{5})/)?.[0];
            const typed = pasted ?? currentTarget.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
            currentTarget.value = typed;
            setCode(typed);
            if (typed) setProblem('');
          }}
        />
        <span class="code-slots" aria-hidden="true">
          {Array.from({ length: CODE_LENGTH }, (_, i) => (
            <span key={i} class={`flip ${code[i] ? 'is-up' : ''} ${i === code.length ? 'is-next' : ''}`}>
              <span class="flip-down">
                <CardBack />
              </span>
              <span class="flip-up">{code[i] && <Card face={code[i]} />}</span>
            </span>
          ))}
        </span>
      </label>
      <p class="field-problem" id="code-problem" role="alert">
        {problem}
      </p>
    </div>
  );
}
