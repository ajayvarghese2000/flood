/**
 * @file autoRemovePlus.test.ts
 * @date 06/12/2026
 * @brief Tests for AutoRemovePlus exemption classification and RPC batching.
 */

import {describe, expect, it, vi} from 'vitest';

import {classifyExemption, getAutoRemovePlusRules, readAutoRemovePlus} from './autoRemovePlus';

const rules = getAutoRemovePlusRules({trackers: ['EXAMPLE.org'], labels: ['KEEP'], min: 2});
const torrent = {name: 'Test', label: 'other', trackers: [{url: 'https://unrelated.org/announce'}]};

describe('AutoRemovePlus exemptions', () => {
  it('gives manual exemptions priority over matching rules', () => {
    expect(classifyExemption({...torrent, label: 'keep'}, true, rules, true)).toBe('Manually exempt');
  });
  it('matches native label exemptions by substring', () => {
    expect(classifyExemption({...torrent, label: 'keep-forever'}, false, rules, true)).toBe('Rule exempt');
  });
  it('matches every full tracker URL, not just the primary tracker', () => {
    expect(
      classifyExemption(
        {...torrent, trackers: [...torrent.trackers, {url: 'https://example.org/a'}]},
        false,
        rules,
        true,
      ),
    ).toBe('Rule exempt');
  });
  it('distinguishes non-exemption from removal eligibility', () => {
    expect(classifyExemption(torrent, false, rules, true)).toBe('Not exempt');
  });
  it('does not assume an exemption result when the manual status or required metadata is missing', () => {
    expect(classifyExemption(torrent, null, rules, true)).toBe('Unknown');
    expect(classifyExemption({...torrent, trackers: undefined}, false, rules, true)).toBe('Unknown');
    expect(classifyExemption(torrent, false, {...rules, useLabelPlus: true}, true)).toBe('Unknown');
  });
  it('ignores native label rules when the Label plugin is disabled', () => {
    expect(classifyExemption({...torrent, label: 'keep'}, false, rules, false)).toBe('Not exempt');
  });
  it('fetches ignore status in batches and reports failed calls as unknown', async () => {
    const client = {
      autoRemovePlusGetConfig: vi.fn(async () => ({enabled: true, trackers: [], labels: []})),
      autoRemovePlusGetIgnore: vi.fn(async (_hashes: string[]) => {
        throw new Error('unavailable');
      }),
    };
    const methods = ['autoremoveplus.get_config', 'autoremoveplus.get_ignore'];
    const result = await readAutoRemovePlus(client, methods, {a: torrent});
    expect(result?.torrents[0].exemption).toBe('Unknown');
    expect(client.autoRemovePlusGetIgnore).toHaveBeenCalledWith(['a']);
    expect(await readAutoRemovePlus(client, [], {a: torrent})).toBeNull();
  });
  it('covers all torrents beyond the selected-torrent endpoint limit', async () => {
    const client = {
      autoRemovePlusGetConfig: vi.fn(async () => ({enabled: true, trackers: [], labels: []})),
      autoRemovePlusGetIgnore: vi.fn(async (hashes: string[]) => hashes.map(() => false)),
    };
    const torrents = Object.fromEntries(Array.from({length: 501}, (_, index) => [String(index), torrent]));
    const result = await readAutoRemovePlus(
      client,
      ['autoremoveplus.get_config', 'autoremoveplus.get_ignore'],
      torrents,
    );
    expect(result?.torrents).toHaveLength(501);
    expect(client.autoRemovePlusGetIgnore.mock.calls.map(([hashes]) => hashes.length)).toEqual([250, 250, 1]);
  });
});
