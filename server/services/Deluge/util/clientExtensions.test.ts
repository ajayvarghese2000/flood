/**
 * @file clientExtensions.test.ts
 * @date 06/12/2026
 * @brief Tests for Deluge extension discovery and status retrieval.
 */

import {describe, expect, it, vi} from 'vitest';

import {getDelugeExtensions, setDelugeAutoRemovePlusIgnore} from './clientExtensions';

/**
 * Create a mock Deluge RPC client for extension tests.
 *
 * @param methods Advertised RPC methods.
 * @return Mock client with configurable RPC responses.
 */
const makeClient = (methods: string[]) => ({
  daemonGetMethodList: vi.fn(async () => methods),
  labelGetLabels: vi.fn(async () => ['unused', 'movies']),
  autoRemovePlusGetConfig: vi.fn(async () => ({enabled: true, labels: [], trackers: []})),
  autoRemovePlusGetIgnore: vi.fn(async (_hashes: string[]) => [true, false]),
  autoRemovePlusSetIgnore: vi.fn(async (_hashes: string[], _ignored: boolean) => undefined),
  coreGetTorrentsStatus: vi.fn(async (_keys: ['name', 'label', 'trackers']) => ({
    a: {name: 'First'},
    b: {name: 'Second'},
  })),
});

describe('Deluge client extensions', () => {
  it('returns all native labels including unused labels', async () => {
    const client = makeClient(['label.get_labels']);
    await expect(getDelugeExtensions(client, [])).resolves.toEqual({
      singleLabel: true,
      labelPluginEnabled: true,
      labels: ['unused', 'movies'],
      autoRemovePlus: null,
    });
    expect(client.autoRemovePlusGetConfig).not.toHaveBeenCalled();
  });

  it('preserves single-label mode when the optional plugins are disabled', async () => {
    const client = makeClient([]);
    await expect(getDelugeExtensions(client, [])).resolves.toEqual({
      singleLabel: true,
      labelPluginEnabled: false,
      labels: [],
      autoRemovePlus: null,
    });
    expect(client.labelGetLabels).not.toHaveBeenCalled();
  });

  it('reports active removal and exemptions for visible selected torrents', async () => {
    const client = makeClient(['autoremoveplus.get_config', 'autoremoveplus.get_ignore']);
    const {autoRemovePlus} = await getDelugeExtensions(client, ['A', 'B', 'C']);
    expect(client.autoRemovePlusGetIgnore).toHaveBeenCalledWith(['a', 'b']);
    expect(autoRemovePlus).toEqual({
      active: true,
      rules: {exemptTrackers: [], exemptLabels: [], useLabelPlus: false, removalCriteria: {}},
      torrents: [
        {hash: 'a', name: 'First', ignored: true, exemption: 'Manually exempt'},
        {hash: 'b', name: 'Second', ignored: false, exemption: 'Not exempt'},
      ],
    });
  });

  it('reports when automatic removal is disabled', async () => {
    const client = makeClient(['autoremoveplus.get_config']);
    client.autoRemovePlusGetConfig.mockResolvedValueOnce({enabled: false, labels: [], trackers: []});
    expect((await getDelugeExtensions(client, [])).autoRemovePlus).toEqual({
      active: false,
      rules: {exemptTrackers: [], exemptLabels: [], useLabelPlus: false, removalCriteria: {}},
      torrents: [],
    });
  });

  it('does not break labels if the optional removal plugin cannot be read', async () => {
    const client = makeClient(['label.get_labels', 'autoremoveplus.get_config']);
    client.autoRemovePlusGetConfig.mockRejectedValueOnce(new Error('Unavailable'));
    const result = await getDelugeExtensions(client, []);
    expect(result.labels).toEqual(['unused', 'movies']);
    expect(result.autoRemovePlus).toEqual({active: null, rules: null, torrents: []});
  });
});

describe('AutoRemovePlus manual exemptions', () => {
  it('changes only visible torrents and normalises hashes', async () => {
    const client = makeClient(['autoremoveplus.set_ignore']);
    await setDelugeAutoRemovePlusIgnore(client, ['A', 'a', 'B'], true);
    expect(client.autoRemovePlusSetIgnore).toHaveBeenCalledWith(['a', 'b'], true);
    await setDelugeAutoRemovePlusIgnore(client, ['a'], false);
    expect(client.autoRemovePlusSetIgnore).toHaveBeenLastCalledWith(['a'], false);
  });

  it('rejects the entire batch if any torrent is not visible', async () => {
    const client = makeClient(['autoremoveplus.set_ignore']);
    await expect(setDelugeAutoRemovePlusIgnore(client, ['A', 'C'], true)).rejects.toThrow('not visible');
    expect(client.autoRemovePlusSetIgnore).not.toHaveBeenCalled();
  });

  it('does not call unsupported plugin methods', async () => {
    const client = makeClient([]);
    await expect(setDelugeAutoRemovePlusIgnore(client, ['A'], false)).rejects.toThrow('not supported');
    expect(client.autoRemovePlusSetIgnore).not.toHaveBeenCalled();
  });
});
