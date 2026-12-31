import { useMemo, type Dispatch, type SetStateAction } from 'react';

type SetterKey<K extends string> = `set${Capitalize<K>}`;

export type ReducerSetters<S extends object> = {
  [K in keyof S & string as SetterKey<K>]: Dispatch<SetStateAction<S[K]>>;
};

export type FieldReducerAction<S extends object> =
  | { type: 'PATCH'; patch: Partial<S> }
  | { type: 'SET'; key: keyof S; value: unknown };

/**
 * Pure generic reducer for declarative slice state tables.
 * Preserves referential identity via `Object.is` when a field is unchanged.
 */
export function applyFieldReducerAction<S extends object>(
  state: S,
  action: FieldReducerAction<S>,
): S {
  if (action.type === 'PATCH') return { ...state, ...action.patch };
  const prev = state[action.key];
  const next =
    typeof action.value === 'function'
      ? (action.value as (p: unknown) => unknown)(prev)
      : action.value;
  return Object.is(prev, next) ? state : { ...state, [action.key]: next };
}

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
