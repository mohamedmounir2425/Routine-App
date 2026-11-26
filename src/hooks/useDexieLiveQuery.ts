import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';

export function useDexieLiveQuery<T>(
  querier: () => Promise<T> | T,
  deps: unknown[] = [],
  defaultValue: T
): T {
  const [value, setValue] = useState<T>(defaultValue);

  useEffect(() => {
    let isMounted = true;
    const observable = liveQuery(querier);
    const subscription = observable.subscribe({
      next: res => {
        if (isMounted) {
          setValue(res);
        }
      },
      error: err => {
        console.error('useDexieLiveQuery error:', err);
      },
    });
    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return value;
}
