import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_RECHECK_MS, refreshAfterRejoin, rejoinWatcher, useLiveRecheck } from '../liveRefresh';

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

function setup(liveGameId: string | undefined) {
  const qc = new QueryClient();
  const spy = vi.spyOn(qc, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const view = renderHook(({ id }) => useLiveRecheck('t1', id), {
    wrapper,
    initialProps: { id: liveGameId },
  });
  const keys = () => spy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
  return { spy, keys, ...view };
}

describe('rejoinWatcher', () => {
  it('stays quiet on the first join and refreshes on every later one', () => {
    const onRejoin = vi.fn();
    const watch = rejoinWatcher(onRejoin);
    watch('SUBSCRIBED');
    expect(onRejoin).not.toHaveBeenCalled();
    watch('CHANNEL_ERROR');
    watch('TIMED_OUT');
    expect(onRejoin).not.toHaveBeenCalled();
    watch('SUBSCRIBED');
    watch('CLOSED');
    watch('SUBSCRIBED');
    expect(onRejoin).toHaveBeenCalledTimes(2);
  });
});

describe('refreshAfterRejoin', () => {
  it('covers the team lists (attendance among them) and any open game', () => {
    const qc = new QueryClient();
    qc.setQueryData(['team', 't1', 'rsvps'], []);
    qc.setQueryData(['team', 't1', 'lineups', 'g1'], []);
    qc.setQueryData(['game', 'g1', 'events'], []);
    qc.setQueryData(['team', 'other', 'rsvps'], []);
    refreshAfterRejoin(qc, 't1', 'u1');
    const stale = (key: unknown[]) => qc.getQueryState(key)?.isInvalidated;
    expect(stale(['team', 't1', 'rsvps'])).toBe(true);
    expect(stale(['team', 't1', 'lineups', 'g1'])).toBe(true);
    expect(stale(['game', 'g1', 'events'])).toBe(true);
    expect(stale(['team', 'other', 'rsvps'])).toBe(false);
  });
});

describe('useLiveRecheck', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility('visible');
  });
  afterEach(() => {
    vi.useRealTimers();
    setVisibility('visible');
  });

  it('does nothing when no game is live', () => {
    const { spy } = setup(undefined);
    vi.advanceTimersByTime(LIVE_RECHECK_MS * 4);
    setVisibility('hidden');
    setVisibility('visible');
    expect(spy).not.toHaveBeenCalled();
  });

  it('re-checks the live game, its lineup and attendance on every tick', () => {
    const { spy, keys } = setup('g1');
    expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(LIVE_RECHECK_MS);
    expect(keys()).toEqual(
      expect.arrayContaining([
        '["game","g1"]',
        '["team","t1","live-game"]',
        '["team","t1","rsvps"]',
        '["team","t1","lineups"]',
      ]),
    );
    const perTick = spy.mock.calls.length;
    vi.advanceTimersByTime(LIVE_RECHECK_MS * 2);
    expect(spy).toHaveBeenCalledTimes(perTick * 3);
  });

  it('leaves the clock and the stints to their own poll', () => {
    const { spy } = setup('g1');
    vi.advanceTimersByTime(LIVE_RECHECK_MS);
    const game = spy.mock.calls.find((c) => JSON.stringify(c[0]?.queryKey) === '["game","g1"]')?.[0];
    const pick = (queryKey: unknown[]) => game?.predicate?.({ queryKey } as never);
    expect(pick(['game', 'g1', 'clock'])).toBe(false);
    expect(pick(['game', 'g1', 'stints'])).toBe(false);
    expect(pick(['game', 'g1', 'events'])).toBe(true);
  });

  it('stops while the app is hidden, and checks at once on coming back', () => {
    const { spy } = setup('g1');
    setVisibility('hidden');
    vi.advanceTimersByTime(LIVE_RECHECK_MS * 10);
    expect(spy).not.toHaveBeenCalled();
    setVisibility('visible');
    const perTick = spy.mock.calls.length;
    expect(perTick).toBeGreaterThan(0);
    vi.advanceTimersByTime(LIVE_RECHECK_MS);
    expect(spy).toHaveBeenCalledTimes(perTick * 2);
  });

  it('never starts when it mounts in the background', () => {
    setVisibility('hidden');
    const { spy } = setup('g1');
    vi.advanceTimersByTime(LIVE_RECHECK_MS * 3);
    expect(spy).not.toHaveBeenCalled();
  });

  it('stops when the game is over or the page goes away', () => {
    const { spy, rerender, unmount } = setup('g1');
    rerender({ id: undefined });
    vi.advanceTimersByTime(LIVE_RECHECK_MS * 3);
    expect(spy).not.toHaveBeenCalled();
    rerender({ id: 'g1' });
    unmount();
    vi.advanceTimersByTime(LIVE_RECHECK_MS * 3);
    expect(spy).not.toHaveBeenCalled();
  });
});
