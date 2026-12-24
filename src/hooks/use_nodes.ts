'use client';

import { useEffect, useState } from 'react';
import type { INetworkSummary } from '@/lib/network';

const INTERVAL = 5000;

// Each network page owns one poller. Other pages never subscribe.
export function useNodes() {
  const [summary, setSummary] = useState<INetworkSummary | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    let current: AbortController | undefined;
    let last = '';
    let delay = INTERVAL;

    async function poll() {
      if (document.hidden || current) return;
      const controller = new AbortController();
      current = controller;
      try {
        const res = await fetch('/api/v1/nodes?view=summary', {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
        });
        if (!res.ok) throw Error('Offline');
        const text = await res.text();
        if (controller.signal.aborted) return;
        if (text !== last) {
          const data: INetworkSummary = JSON.parse(text);
          data.countries.sort((a, b) => b.count - a.count);
          last = text;
          setSummary(data);
        }
        delay = INTERVAL;
        setOffline(false);
      } catch {
        if (!controller.signal.aborted) {
          setOffline(true);
          delay = Math.min(60_000, delay * 2);
        }
      } finally {
        if (current === controller) {
          current = undefined;
          timer = window.setTimeout(poll, delay);
        }
      }
    }
    function stop() {
      window.clearTimeout(timer);
      current?.abort();
      current = undefined;
    }
    function visibility() {
      stop();
      if (!document.hidden) void poll();
    }
    document.addEventListener('visibilitychange', visibility);
    void poll();
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      stop();
    };
  }, []);

  return { summary, offline };
}
