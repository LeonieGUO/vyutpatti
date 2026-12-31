import { useMemo, useReducer, useRef, type Dispatch, type SetStateAction } from 'react';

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

/**
 * Combines `useReducer(applyFieldReducerAction)` and `useReducerSetters` into a
 * single declarative slice hook, replacing multi-`useState` bags with one atomic
 * reducer while keeping stable, strictly typed `set<Field>` callbacks.
 */
export function useFieldState<S extends object>(
  initial: S | (() => S),
): readonly [S, ReducerSetters<S>, Dispatch<FieldReducerAction<S>>] {
  const [state, dispatch] = useReducer(
    applyFieldReducerAction<S>,
    initial,
    (init) => (typeof init === 'function' ? (init as () => S)() : init),
  );
  const keysRef = useRef<ReadonlyArray<keyof S & string> | null>(null);
  if (!keysRef.current) {
    keysRef.current = Object.keys(state) as Array<keyof S & string>;
  }
  const setters = useReducerSetters<S>(keysRef.current, dispatch);
  return [state, setters, dispatch] as const;
}
