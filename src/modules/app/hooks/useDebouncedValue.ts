import { useEffect, useState } from "react";

/** The value once it has stopped changing for `delay` ms: a search runs when typing pauses, not on each key. */
export default function useDebouncedValue<T>(value: T, delay = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return settled;
}
