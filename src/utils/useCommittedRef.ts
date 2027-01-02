import {useLayoutEffect, useRef} from 'react';

// Callbacks from microphones and other external sources must never observe
// values from an interrupted render.
export function useCommittedRef<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; }, [value]);
  return ref;
}
