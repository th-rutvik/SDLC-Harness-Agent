import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { apiUrl } from './client.js';

/**
 * Subscribes to the server's event stream and refreshes every query when the project
 * moves (a new log event or a run-status change). Refreshes are batched to one per 300 ms.
 * Returns whether the stream is connected.
 */
export function useLiveUpdates(): boolean {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const source = new EventSource(apiUrl('/events/stream'));
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      timer ??= setTimeout(() => {
        timer = null;
        void client.invalidateQueries({ queryKey: ['forge'] });
      }, 300);
    };
    source.addEventListener('forge', refresh);
    source.addEventListener('status', refresh);
    source.onopen = () => {
      setConnected(true);
    };
    source.onerror = () => {
      setConnected(false);
    };
    return () => {
      if (timer) clearTimeout(timer);
      source.close();
    };
  }, [client]);

  return connected;
}
