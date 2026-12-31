import { useMemo, type Dispatch, type SetStateAction } from 'react';

type SetterKey<K extends string> = `set${Capitalize<K>}`;

export type ReducerSetters<S extends object> = {
  [K in keyof S & string as SetterKey<K>]: Dispatch<SetStateAction<S[K]>>;
};

/**
 * Builds stable, strictly typed `set<Field>` dispatchers for a reducer supporting
 * `{ type: 'SET'; key: keyof S; value: unknown }`, eliminating walls of repetitive
 * `useState` declarations and pass-through setter wrappers.
 */
export function useReducerSetters<S extends object>(
  keys: ReadonlyArray<keyof S & string>,
  dispatch: Dispatch<{ type: 'SET'; key: keyof S; value: unknown }>,
): ReducerSetters<S> {
  return useMemo(() => {
    const out: Record<string, (value: unknown) => void> = {};
    for (const key of keys) {
      const setterName = `set${key[0].toUpperCase()}${key.slice(1)}`;
      out[setterName] = (value: unknown) => dispatch({ type: 'SET', key, value });
    }
    return out as ReducerSetters<S>;
  }, [keys, dispatch]);
}
