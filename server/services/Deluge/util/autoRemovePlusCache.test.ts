import {afterEach, describe, expect, it, vi} from 'vitest';

import AutoRemovePlusCache from './autoRemovePlusCache';

const ready = {
  statuses: new Map([['one', 'Manually exempt' as const]]),
  canWrite: true,
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return {promise, resolve, reject};
};

describe('AutoRemovePlus background snapshot', () => {
  afterEach(() => vi.useRealTimers());

  it('returns immediately, coalesces refreshes and waits before retrying', async () => {
    vi.useFakeTimers();
    const cache = new AutoRemovePlusCache();
    const refresh = vi.fn(async () => ready);

    expect(cache.get(refresh).statuses.size).toBe(0);
    expect(cache.get(refresh).canWrite).toBe(false);
    expect(refresh).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(0);

    expect(cache.get(refresh)).toEqual(ready);
    await vi.advanceTimersByTimeAsync(15000);
    expect(cache.get(refresh)).toEqual(ready);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('ignores any pending result overtaken by invalidation', async () => {
    vi.useFakeTimers();
    const cache = new AutoRemovePlusCache();
    const pending = deferred<typeof ready>();
    const refresh = vi.fn(() => pending.promise);

    cache.get(refresh);
    cache.invalidate();
    pending.resolve(ready);
    await vi.advanceTimersByTimeAsync(0);

    expect(cache.get(refresh).canWrite).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(cache.get(refresh)).toEqual(ready);
  });

  it('expires old data while a slow refresh is pending and clears failed snapshots', async () => {
    vi.useFakeTimers();
    const cache = new AutoRemovePlusCache();
    const pending = deferred<typeof ready>();
    const refresh = vi
      .fn(async () => ready)
      .mockResolvedValueOnce(ready)
      .mockImplementationOnce(() => pending.promise);

    cache.get(refresh);
    await vi.advanceTimersByTimeAsync(15000);
    expect(cache.get(refresh)).toEqual(ready);

    await vi.advanceTimersByTimeAsync(30000);
    expect(cache.get(refresh).canWrite).toBe(false);
    pending.reject(new Error('Unavailable'));
    await vi.advanceTimersByTimeAsync(0);
    expect(cache.get(refresh).statuses.size).toBe(0);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
