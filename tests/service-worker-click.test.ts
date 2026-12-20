import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const SW_PATH = path.resolve(__dirname, '../public/sw.js');
const ORIGIN = 'https://jobpulse-blond.vercel.app';

interface MockClient {
  url: string;
  focused?: boolean;
  visibilityState?: string;
  focus: ReturnType<typeof vi.fn>;
  navigate: ReturnType<typeof vi.fn>;
}

function loadServiceWorker(clientsList: MockClient[]) {
  const listeners = new Map<string, (event: unknown) => void>();
  const openWindow = vi.fn().mockResolvedValue(null);
  const matchAll = vi.fn().mockResolvedValue(clientsList);

  const sandbox = {
    URL,
    Response,
    caches: {
      open: vi.fn().mockResolvedValue({ addAll: vi.fn().mockResolvedValue(undefined) }),
      keys: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(true),
      match: vi.fn().mockResolvedValue(undefined),
    },
    fetch: vi.fn(),
    self: {
      location: { origin: ORIGIN },
      skipWaiting: vi.fn(),
      clients: {
        claim: vi.fn().mockResolvedValue(undefined),
        matchAll,
        openWindow,
      },
      registration: {
        showNotification: vi.fn().mockResolvedValue(undefined),
      },
      addEventListener: (type: string, handler: (event: unknown) => void) => {
        listeners.set(type, handler);
      },
    },
  };

  const code = fs.readFileSync(SW_PATH, 'utf8');
  vm.runInNewContext(code, sandbox, { filename: 'sw.js' });

  async function triggerClick(rawUrl?: string) {
    const handler = listeners.get('notificationclick');
    if (!handler) throw new Error('notificationclick listener not registered');
    let pending: Promise<unknown> = Promise.resolve();
    const close = vi.fn();
    handler({
      notification: {
        close,
        data: rawUrl === undefined ? undefined : { url: rawUrl },
      },
      waitUntil: (p: Promise<unknown>) => {
        pending = p;
      },
    });
    await pending;
    return { close };
  }

  return { triggerClick, openWindow, matchAll };
}

describe('Service Worker notificationclick handler', () => {
  it('opens an absolute same-origin URL when no window is open', async () => {
    const { triggerClick, openWindow, matchAll } = loadServiceWorker([]);
    const { close } = await triggerClick('/?filter=pendiente');

    expect(close).toHaveBeenCalledTimes(1);
    expect(matchAll).toHaveBeenCalledWith({
      type: 'window',
      includeUncontrolled: true,
    });
    expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/?filter=pendiente`);
  });

  it('focuses an existing window on a different route and then navigates', async () => {
    const callOrder: string[] = [];
    const existing: MockClient = {
      url: `${ORIGIN}/admin`,
      focused: false,
      visibilityState: 'hidden',
      focus: vi.fn(async () => {
        callOrder.push('focus');
      }),
      navigate: vi.fn(async () => {
        callOrder.push('navigate');
      }),
    };
    const { triggerClick, openWindow } = loadServiceWorker([existing]);
    await triggerClick('/?filter=pendiente');

    expect(callOrder).toEqual(['focus', 'navigate']);
    expect(existing.navigate).toHaveBeenCalledWith(`${ORIGIN}/?filter=pendiente`);
    expect(openWindow).not.toHaveBeenCalled();
  });

  it('focuses an existing window already at target URL without redundant navigate', async () => {
    const existing: MockClient = {
      url: `${ORIGIN}/?filter=pendiente`,
      focused: true,
      visibilityState: 'visible',
      focus: vi.fn().mockResolvedValue(undefined),
      navigate: vi.fn().mockResolvedValue(undefined),
    };
    const { triggerClick, openWindow } = loadServiceWorker([existing]);
    await triggerClick('/?filter=pendiente');

    expect(existing.focus).toHaveBeenCalledTimes(1);
    expect(existing.navigate).not.toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();
  });

  it('falls back to openWindow when focus() rejects on a frozen PWA window', async () => {
    const frozen: MockClient = {
      url: `${ORIGIN}/`,
      focused: false,
      visibilityState: 'hidden',
      focus: vi.fn().mockRejectedValue(new Error('Window is frozen')),
      navigate: vi.fn().mockResolvedValue(undefined),
    };
    const { triggerClick, openWindow } = loadServiceWorker([frozen]);
    await triggerClick('/?filter=pendiente');

    expect(frozen.focus).toHaveBeenCalledTimes(1);
    expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/?filter=pendiente`);
  });

  it('sanitizes external URLs back to same-origin default path', async () => {
    const { triggerClick, openWindow } = loadServiceWorker([]);
    await triggerClick('https://evil.example.com/phishing');

    expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/?filter=pendiente`);
  });
});
