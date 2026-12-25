import { useEffect, useReducer } from 'preact/hooks';

/** A value components can subscribe to. */
export interface Store<T> {
  get: () => T;
  set: (value: T) => void;
  update: (change: (value: T) => T) => void;
  /** Reads the value in a component and redraws it when the value changes. */
  use: () => T;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  const store: Store<T> = {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of [...listeners]) listener();
    },
    update: (change) => store.set(change(value)),
    use() {
      const [, redraw] = useReducer((n: number) => n + 1, 0);
      const drawn = value;
      useEffect(() => {
        const listener = () => redraw(undefined);
        listeners.add(listener);
        if (!Object.is(drawn, value)) listener();
        return () => void listeners.delete(listener);
      }, []);
      return value;
    },
  };
  return store;
}
