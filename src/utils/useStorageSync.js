import { useEffect, useState } from 'react';
import { subscribeStorageUpdates } from './rideStorage';

export function useStorageSync() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    return subscribeStorageUpdates(() => {
      setTick((prev) => prev + 1);
    });
  }, []);

  return tick;
}
