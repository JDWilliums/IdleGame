// Server-sent events: one long-lived HTTP response per open browser tab, used
// to push "your tests finished" and "progress changed" without polling.
import type { Response } from 'express';
import type { ServerEvent } from '../shared/types';

export function createEventHub() {
  const clients = new Set<Response>();

  const heartbeat = setInterval(() => {
    for (const res of clients) res.write(': keep-alive\n\n');
  }, 25_000);
  heartbeat.unref();

  return {
    subscribe(res: Response) {
      res.set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      res.flushHeaders();
      res.write('retry: 2000\n\n');
      clients.add(res);
      res.on('close', () => clients.delete(res));
    },
    broadcast(event: ServerEvent) {
      const data = `data: ${JSON.stringify(event)}\n\n`;
      for (const res of clients) res.write(data);
    },
    close() {
      clearInterval(heartbeat);
      for (const res of clients) res.end();
      clients.clear();
    },
  };
}

export type EventHub = ReturnType<typeof createEventHub>;
