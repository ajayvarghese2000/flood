/**
 * @file autoRemovePlusCache.test.ts
 * @date 06/12/2026
 * @brief Tests for non-blocking exemption refresh and cache invalidation.
 */

import {describe, expect, it, vi} from 'vitest';

import {canSetAutoRemovePlusIgnore, getCachedAutoRemovePlus, invalidateAutoRemovePlus} from './autoRemovePlusCache';

const makeClient = () => ({
  daemonGetMethodList: vi.fn(async () => [
    'autoremoveplus.get_config',
    'autoremoveplus.get_ignore',
    'autoremoveplus.set_ignore',
  ]),
  autoRemovePlusGetConfig: vi.fn(async () => ({enabled: true, trackers: [], labels: []})),
  autoRemovePlusGetIgnore: vi.fn(async (_hashes: string[]) => [true]),
});
const torrents = {a: {name: 'First', trackers: []}};

describe('AutoRemovePlus cache', () => {
  it('returns immediately and does not start duplicate refreshes', async () => {
    const client = makeClient();
    expect(getCachedAutoRemovePlus(client, torrents).size).toBe(0);
    expect(getCachedAutoRemovePlus(client, torrents).size).toBe(0);
    expect(client.daemonGetMethodList).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(getCachedAutoRemovePlus(client, torrents).get('a')).toBe('Manually exempt'));
    expect(client.daemonGetMethodList).toHaveBeenCalledOnce();
    expect(canSetAutoRemovePlusIgnore(client)).toBe(true);
    invalidateAutoRemovePlus(client);
    expect(getCachedAutoRemovePlus(client, torrents).size).toBe(0);
    await vi.waitFor(() => expect(getCachedAutoRemovePlus(client, torrents).get('a')).toBe('Manually exempt'));
    expect(client.daemonGetMethodList).toHaveBeenCalledTimes(2);
  });
});
