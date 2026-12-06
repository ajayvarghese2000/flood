/**
 * @file labels.test.ts
 * @date 06/12/2026
 * @brief Tests for native Deluge label handling.
 */

import {describe, expect, it, vi} from 'vitest';

import {applyDelugeLabel, getDelugeLabel, getDelugeTags, labelAddedTorrents, prepareDelugeLabel} from './labels';

/**
 * Create a mock Deluge RPC client for extension tests.
 *
 * @param labels Initial label list.
 * @return Mock client with configurable RPC responses.
 */
const makeClient = (labels: string[] = []) => ({
  daemonGetMethodList: vi.fn(async () => ['label.get_labels', 'label.add', 'label.set_torrent']),
  labelGetLabels: vi.fn(async () => labels),
  labelAdd: vi.fn(async (_label: string) => undefined),
  labelSetTorrent: vi.fn(async (_hash: string, _label: string) => undefined),
});

describe('Deluge labels', () => {
  it('maps native labels into Flood tags and handles absent labels', () => {
    expect(getDelugeTags('movies')).toEqual(['movies']);
    expect(getDelugeTags('')).toEqual([]);
    expect(getDelugeTags()).toEqual([]);
  });

  it('normalizes labels and represents clearing with an empty string', () => {
    expect(getDelugeLabel(['TV_Shows-1.2'])).toBe('tv_shows-1.2');
    expect(getDelugeLabel([])).toBe('');
  });

  it('rejects multiple labels and unsupported characters', () => {
    expect(() => getDelugeLabel(['movies', 'tv'])).toThrow('only one label');
    for (const invalid of ['', 'tv shows', 'tv/shows', 'tv\n']) {
      expect(() => getDelugeLabel([invalid])).toThrow('may contain only');
    }
  });

  it('reuses an existing label', async () => {
    const client = makeClient(['movies']);
    await expect(prepareDelugeLabel(client, ['Movies'])).resolves.toBe('movies');
    expect(client.labelAdd).not.toHaveBeenCalled();
  });

  it('creates a missing label and applies it to each selected torrent', async () => {
    const client = makeClient();
    const label = await prepareDelugeLabel(client, ['Movies']);
    await applyDelugeLabel(client, ['A', 'B'], label ?? '');
    expect(client.labelAdd).toHaveBeenCalledOnce();
    expect(client.labelAdd).toHaveBeenCalledWith('movies');
    expect(client.labelSetTorrent.mock.calls).toEqual([
      ['A', 'movies'],
      ['B', 'movies'],
    ]);
  });

  it('does not create a missing label without permission', async () => {
    const client = makeClient();
    await expect(prepareDelugeLabel(client, ['movies'], false)).rejects.toThrow('Confirm creation');
    expect(client.labelAdd).not.toHaveBeenCalled();
  });

  it('clears a label without creating a new one', async () => {
    const client = makeClient();
    const label = await prepareDelugeLabel(client, []);
    await applyDelugeLabel(client, ['A'], label ?? '');
    expect(client.labelAdd).not.toHaveBeenCalled();
    expect(client.labelSetTorrent).toHaveBeenCalledWith('A', '');
  });

  it('handles concurrent creation of the same label', async () => {
    const client = makeClient();
    client.labelGetLabels.mockResolvedValueOnce([]).mockResolvedValueOnce(['movies']);
    client.labelAdd.mockRejectedValueOnce(new Error('Label already exists'));
    await expect(prepareDelugeLabel(client, ['movies'])).resolves.toBe('movies');
  });

  it('does not hide unrelated label creation failures', async () => {
    const client = makeClient();
    client.labelAdd.mockRejectedValueOnce(new Error('Permission denied'));
    await expect(prepareDelugeLabel(client, ['movies'])).rejects.toThrow('Permission denied');
  });

  it('ignores tags when the plugin is disabled', async () => {
    const client = makeClient();
    client.daemonGetMethodList.mockResolvedValueOnce([]);
    await expect(prepareDelugeLabel(client, ['movies'])).resolves.toBeUndefined();
    expect(client.labelAdd).not.toHaveBeenCalled();
    await expect(
      prepareDelugeLabel({...client, daemonGetMethodList: async () => []}, ['a', 'b']),
    ).resolves.toBeUndefined();
  });

  it('continues labelling other added torrents after an assignment failure', async () => {
    const client = makeClient();
    client.labelSetTorrent.mockRejectedValueOnce(new Error('Unavailable'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await expect(labelAddedTorrents(client, ['a', 'b'], 'movies')).resolves.toBeUndefined();
      expect(client.labelSetTorrent).toHaveBeenCalledWith('b', 'movies');
      expect(warn).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
    }
  });
});
