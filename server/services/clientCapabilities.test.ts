import type {UserInDatabase} from '@shared/schema/Auth';
import type {DelugeConnectionSettings} from '@shared/schema/ClientConnectionSettings';
import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import {describe, expect, it, vi} from 'vitest';

import {TorrentPriority} from '../../shared/types/Torrent';
import Users from '../models/Users';
import {delugeCapabilities} from './Deluge/capabilities';
import DelugeClientGatewayService from './Deluge/clientGatewayService';
import DelugeClientRequestManager from './Deluge/clientRequestManager';
import {neptuneCapabilities} from './Neptune/capabilities';
import NeptuneClientGatewayService from './Neptune/clientGatewayService';
import {qBittorrentCapabilities} from './qBittorrent/capabilities';
import {resolveRTorrentCapabilities, rTorrentCapabilities} from './rTorrent/capabilities';
import {resolveTransmissionCapabilities, transmissionCapabilities} from './Transmission/capabilities';

vi.mock('./Deluge/clientRequestManager');

const labelMethods = ['label.get_labels', 'label.add', 'label.set_torrent'];
const addOptions = {
  destination: '/downloads',
  tags: [],
  isBasePath: false,
  isCompleted: false,
  isInitialSeeding: false,
  isSequential: false,
  start: true,
};

const createDeluge = (methods = labelMethods) => {
  const connection: DelugeConnectionSettings = {
    client: 'Deluge',
    type: 'rpc',
    version: 1,
    host: 'localhost',
    port: 58846,
    username: 'test',
    password: '',
  };
  const rpc = vi.mocked(new DelugeClientRequestManager(connection));
  rpc.daemonGetMethodList.mockResolvedValue(methods);
  rpc.coreGetEnabledPlugins.mockResolvedValue(['Label']);
  rpc.labelGetLabels.mockResolvedValue([]);
  rpc.coreAddTorrentFile.mockResolvedValue('filehash');
  rpc.coreAddTorrentMagnet.mockResolvedValue('magnethash');
  const gateway = new DelugeClientGatewayService({...Users.getConfigUser(), client: connection}, rpc);
  return {gateway, rpc};
};

describe('client capabilities', () => {
  it('declares Deluge capabilities', () => {
    expect(delugeCapabilities).toMatchObject({
      client: 'Deluge',
      tags: false,
      initialSeeding: true,
      sequential: true,
      torrentPriority: 'none',
      add: {url: true, magnet: true, basePath: false},
      move: {files: false, checkHash: false, basePath: false},
    });
  });

  it('detects Deluge Label on that connection without reading the label list', async () => {
    const enabled = createDeluge();
    const disabled = createDeluge([]);
    await expect(enabled.gateway.getCapabilities()).resolves.toEqual({...delugeCapabilities, tags: true});
    await expect(disabled.gateway.getCapabilities()).resolves.toEqual(delugeCapabilities);
    expect(enabled.rpc.labelGetLabels).not.toHaveBeenCalled();
  });

  it.each(labelMethods)('requires the Deluge RPC method %s', async (missing) => {
    const {gateway, rpc} = createDeluge(labelMethods.filter((method) => method !== missing));
    await expect(gateway.getCapabilities()).resolves.toEqual(delugeCapabilities);
    await expect(gateway.getNativeLabels()).rejects.toThrow('Deluge does not support tags.');
    expect(rpc.labelGetLabels).not.toHaveBeenCalled();
    expect(rpc.coreGetEnabledPlugins).not.toHaveBeenCalled();
  });

  it('rechecks Deluge support after a discovery failure or a plugin toggle', async () => {
    const {gateway, rpc} = createDeluge();
    rpc.daemonGetMethodList.mockRejectedValueOnce(new Error('Discovery failed'));
    await expect(gateway.getCapabilities()).resolves.toEqual(delugeCapabilities);
    await expect(gateway.getCapabilities()).resolves.toMatchObject({tags: true});
    rpc.coreGetEnabledPlugins.mockResolvedValue([]);
    await expect(gateway.getCapabilities()).resolves.toMatchObject({tags: false});
    await expect(gateway.getNativeLabels()).rejects.toThrow('Deluge does not support tags.');
    expect(rpc.labelGetLabels).not.toHaveBeenCalled();
    rpc.coreGetEnabledPlugins.mockRejectedValue(new Error('Plugin state unavailable'));
    await expect(gateway.getCapabilities()).resolves.toMatchObject({tags: false});
  });

  it('declares Neptune capabilities', () => {
    expect(neptuneCapabilities).toMatchObject({
      client: 'Neptune',
      tags: true,
      initialSeeding: false,
      sequential: false,
      torrentPriority: 'none',
      add: {url: false, magnet: false, basePath: true},
      move: {files: false, checkHash: false, basePath: false},
    });
  });

  it('declares qBittorrent capabilities', () => {
    expect(qBittorrentCapabilities).toMatchObject({
      client: 'qBittorrent',
      tags: true,
      initialSeeding: true,
      sequential: true,
      torrentPriority: 'queue',
      add: {url: true, magnet: true, basePath: true},
      move: {files: false, checkHash: false, basePath: false},
    });
  });

  it('declares rTorrent capabilities', () => {
    expect(rTorrentCapabilities).toMatchObject({
      client: 'rTorrent',
      tags: true,
      initialSeeding: true,
      sequential: true,
      torrentPriority: 'levels',
      add: {url: true, magnet: false, basePath: true},
      move: {files: true, checkHash: true, basePath: true},
    });
  });

  it('detects rTorrent sequential download support from the method list', () => {
    expect(resolveRTorrentCapabilities({methodList: [], clientSetting: {}}).sequential).toBe(false);

    expect(
      resolveRTorrentCapabilities({
        methodList: ['d.down.sequential.set'],
        clientSetting: {},
      }).sequential,
    ).toBe(true);
  });

  it('declares Transmission capabilities', () => {
    expect(transmissionCapabilities).toMatchObject({
      client: 'Transmission',
      initialSeeding: false,
      sequential: false,
      torrentPriority: 'bandwidth',
      add: {url: true, magnet: true, basePath: false},
      move: {files: true, checkHash: false, basePath: false},
    });
  });

  it('detects Transmission label support from the RPC version', () => {
    expect(resolveTransmissionCapabilities(undefined).tags).toBe(false);
    expect(resolveTransmissionCapabilities(15).tags).toBe(false);
    expect(resolveTransmissionCapabilities(16).tags).toBe(true);
    expect(resolveTransmissionCapabilities(17).tags).toBe(true);
  });

  it('rejects unsupported operations instead of silently succeeding', async () => {
    const {gateway: deluge} = createDeluge([]);

    await expect(deluge.setTorrentsTags({hashes: ['HASH'], tags: []})).rejects.toThrow('Deluge does not support tags.');
    await expect(deluge.setTorrentsPriority({hashes: ['HASH'], priority: TorrentPriority.NORMAL})).rejects.toThrow(
      'Deluge does not support torrent priority.',
    );

    const neptune = new NeptuneClientGatewayService({
      client: {client: 'Neptune', type: 'rpc', version: 1, url: 'http://127.0.0.1:1', token: 'token'},
    } as UserInDatabase);

    await expect(neptune.setTorrentsPriority({hashes: ['HASH'], priority: TorrentPriority.NORMAL})).rejects.toThrow(
      'Neptune does not support torrent priority.',
    );
  });
});

describe('Deluge native labels', () => {
  it('lists current labels independently of torrent status, including unused labels', async () => {
    const {gateway, rpc} = createDeluge();
    await expect(gateway.getNativeLabels()).resolves.toEqual([]);
    rpc.labelGetLabels.mockResolvedValue(['movies', 'unused']);
    await expect(gateway.getNativeLabels()).resolves.toEqual(['movies', 'unused']);
    expect(rpc.coreGetTorrentsStatus).not.toHaveBeenCalled();
  });

  it('reports label list failures without changing the capabilities', async () => {
    const {gateway, rpc} = createDeluge();
    rpc.labelGetLabels.mockRejectedValue(new Error('Label inventory unavailable'));
    await expect(gateway.getNativeLabels()).rejects.toThrow('Label inventory unavailable');
    await expect(gateway.getCapabilities()).resolves.toMatchObject({tags: true});
    await expect(gateway.setTorrentsTags({hashes: ['A'], tags: ['movies']}, true)).rejects.toThrow(
      'Label inventory unavailable',
    );
    expect(rpc.labelAdd).not.toHaveBeenCalled();
    expect(rpc.labelSetTorrent).not.toHaveBeenCalled();
  });

  it('maps labels and leaves torrents untagged when Deluge omits the plugin field', async () => {
    const {gateway, rpc} = createDeluge([]);
    const status = {
      active_time: 20,
      comment: '',
      download_location: '/downloads',
      download_payload_rate: 0,
      eta: 0,
      finished_time: 0,
      message: '',
      name: 'Example',
      num_peers: 0,
      num_seeds: 0,
      private: false,
      progress: 100,
      ratio: 1,
      sequential_download: false,
      state: 'Seeding' as const,
      super_seeding: false,
      time_added: 1,
      total_done: 100,
      total_payload_download: 100,
      total_payload_upload: 100,
      total_peers: 0,
      total_size: 100,
      total_seeds: 0,
      tracker_host: '',
      upload_payload_rate: 0,
    };
    vi.mocked(rpc.coreGetTorrentsStatus<keyof typeof status | 'label'>).mockResolvedValue({
      a: {...status, label: 'movies'},
      b: {...status, label: ''},
      c: status,
    });
    const transfer = {
      'net.recv_payload_bytes': 100,
      'net.sent_payload_bytes': 200,
      payload_download_rate: 3,
      payload_upload_rate: 4,
    };
    vi.mocked(rpc.coreGetSessionStatus<keyof typeof transfer>).mockResolvedValue(transfer);

    await expect(gateway.fetchTorrentList()).resolves.toMatchObject({
      torrents: {A: {tags: ['movies']}, B: {tags: []}, C: {tags: []}},
    });
    expect(rpc.coreGetTorrentsStatus).toHaveBeenCalledWith(expect.arrayContaining(['label']));
    await expect(gateway.fetchTransferSummary()).resolves.toEqual({
      downRate: 3,
      downTotal: 100,
      upRate: 4,
      upTotal: 200,
    });
    expect(rpc.labelGetLabels).not.toHaveBeenCalled();
    expect(rpc.autoRemovePlusGetConfig).not.toHaveBeenCalled();
  });

  it.each([[['movies', 'tv']], [['tv shows']], [['bad/name']], [['tv\n']], [['']]])(
    'rejects invalid labels %j',
    async (tags) => {
      const {gateway, rpc} = createDeluge();
      await expect(gateway.setTorrentsTags({hashes: ['A'], tags}, true)).rejects.toThrow('Deluge supports one label');
      expect(rpc.labelAdd).not.toHaveBeenCalled();
      expect(rpc.labelSetTorrent).not.toHaveBeenCalled();
    },
  );

  it('assigns and replaces a label in bulk, then clears it without relisting labels', async () => {
    const {gateway, rpc} = createDeluge();
    rpc.labelGetLabels.mockResolvedValue(['movies', 'tv_shows-1.2']);
    const hashes = ['A', 'B'];

    await gateway.setTorrentsTags({hashes, tags: ['Movies']});
    await gateway.setTorrentsTags({hashes, tags: ['TV_Shows-1.2']});
    await gateway.setTorrentsTags({hashes, tags: []});

    expect(rpc.labelSetTorrent.mock.calls).toEqual([
      ['A', 'movies'],
      ['B', 'movies'],
      ['A', 'tv_shows-1.2'],
      ['B', 'tv_shows-1.2'],
      ['A', ''],
      ['B', ''],
    ]);
    expect(rpc.labelGetLabels).toHaveBeenCalledTimes(2);
    expect(rpc.labelAdd).not.toHaveBeenCalled();
  });

  it('creates a missing label only after confirmation', async () => {
    const {gateway, rpc} = createDeluge();
    const request = {hashes: ['A'], tags: ['Movies']};

    await expect(gateway.setTorrentsTags(request)).rejects.toThrow('Confirm creation');
    expect(rpc.labelAdd).not.toHaveBeenCalled();
    expect(rpc.labelSetTorrent).not.toHaveBeenCalled();
    await gateway.setTorrentsTags(request, true);
    expect(rpc.labelAdd).toHaveBeenCalledExactlyOnceWith('movies');
    expect(rpc.labelSetTorrent).toHaveBeenCalledExactlyOnceWith('A', 'movies');
  });

  it('accepts concurrent creation only if the same label is now present', async () => {
    const {gateway, rpc} = createDeluge();
    rpc.labelGetLabels.mockResolvedValueOnce([]).mockResolvedValueOnce(['movies']);
    rpc.labelAdd.mockRejectedValue(new Error('Label already exists'));
    await gateway.setTorrentsTags({hashes: ['A'], tags: ['movies']}, true);
    expect(rpc.labelSetTorrent).toHaveBeenCalledExactlyOnceWith('A', 'movies');

    rpc.labelSetTorrent.mockClear();
    rpc.labelAdd.mockRejectedValue(new Error('Creation denied'));
    rpc.labelGetLabels.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('Read failed'));
    await expect(gateway.setTorrentsTags({hashes: ['A'], tags: ['other']}, true)).rejects.toThrow('Creation denied');
    expect(rpc.labelSetTorrent).not.toHaveBeenCalled();
  });

  it('adds unlabelled files without discovering the label plugin', async () => {
    const {gateway, rpc} = createDeluge();
    await expect(gateway.addTorrentsByFile({...addOptions, files: ['base64']})).resolves.toEqual(['FILEHASH']);
    expect(rpc.daemonGetMethodList).not.toHaveBeenCalled();
    expect(rpc.labelSetTorrent).not.toHaveBeenCalled();
  });

  it('adds files while the label plugin is disabled and makes no label RPCs', async () => {
    const {gateway, rpc} = createDeluge([]);
    await expect(
      gateway.addTorrentsByFile({...addOptions, files: ['base64'], tags: ['movies']}, {allowCreateLabel: true}),
    ).resolves.toEqual(['FILEHASH']);
    expect(rpc.labelGetLabels).not.toHaveBeenCalled();
    expect(rpc.labelAdd).not.toHaveBeenCalled();
    expect(rpc.labelSetTorrent).not.toHaveBeenCalled();
  });

  it('adds torrents and reports an unavailable label list separately', async () => {
    const {gateway, rpc} = createDeluge();
    const failure = new Error('Inventory unavailable');
    const onTagError = vi.fn();
    rpc.labelGetLabels.mockRejectedValue(failure);
    await expect(
      gateway.addTorrentsByFile({...addOptions, files: ['base64'], tags: ['movies']}, {onTagError}),
    ).resolves.toEqual(['FILEHASH']);
    expect(onTagError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(rpc.labelSetTorrent).not.toHaveBeenCalled();
  });

  it('retains successful torrent adds when one label assignment fails', async () => {
    const {gateway, rpc} = createDeluge();
    const failure = new Error('Assignment failed');
    const onTagError = vi.fn();
    rpc.coreAddTorrentFile.mockResolvedValueOnce('one').mockResolvedValueOnce('two');
    rpc.labelGetLabels.mockResolvedValue(['movies']);
    rpc.labelSetTorrent.mockRejectedValueOnce(failure);
    await expect(
      gateway.addTorrentsByFile({...addOptions, files: ['one', 'two'], tags: ['movies']}, {onTagError}),
    ).resolves.toEqual(['ONE', 'TWO']);
    expect(onTagError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(rpc.labelSetTorrent).toHaveBeenCalledWith('two', 'movies');
  });

  it('prepares one label for a mixed HTTP URL and magnet add', async () => {
    const {gateway, rpc} = createDeluge();
    const mockHTTP = new MockAdapter(axios);
    const url = 'https://example.test/example.torrent';
    const magnet = 'magnet:?xt=urn:btih:abcdef';
    mockHTTP.onGet(url).reply(200, Buffer.from('test torrent'));
    try {
      await expect(
        gateway.addTorrentsByURL(
          {...addOptions, urls: [url, magnet], cookies: {}, tags: ['new']},
          {allowCreateLabel: true},
        ),
      ).resolves.toEqual(['magnethash', 'FILEHASH']);
    } finally {
      mockHTTP.restore();
    }

    expect(rpc.labelAdd).toHaveBeenCalledExactlyOnceWith('new');
    expect(rpc.labelGetLabels).toHaveBeenCalledOnce();
    expect(rpc.coreAddTorrentMagnet).toHaveBeenCalledWith(magnet, expect.any(Object));
    expect(rpc.labelSetTorrent.mock.calls).toEqual([
      ['magnethash', 'new'],
      ['FILEHASH', 'new'],
    ]);
  });

  it('logs unattended assignment failures without losing successful adds', async () => {
    const {gateway, rpc} = createDeluge();
    rpc.labelGetLabels.mockResolvedValue(['movies']);
    rpc.labelSetTorrent.mockRejectedValue(new Error('Assignment rejected'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await expect(
        gateway.addTorrentsByFile({...addOptions, files: ['base64'], tags: ['movies']}, {bestEffort: true}),
      ).resolves.toEqual(['FILEHASH']);
      expect(warn).toHaveBeenCalledWith(expect.any(String), 'filehash', expect.any(Error));
    } finally {
      warn.mockRestore();
    }
  });

  it('keeps unattended rules downloading when their saved label does not exist', async () => {
    const {gateway, rpc} = createDeluge();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await expect(
        gateway.addTorrentsByURL(
          {...addOptions, urls: ['magnet:?xt=urn:btih:abcdef'], cookies: {}, tags: ['missing']},
          {bestEffort: true},
        ),
      ).resolves.toEqual(['magnethash']);
      expect(warn).toHaveBeenCalledOnce();
      expect(rpc.labelSetTorrent).not.toHaveBeenCalled();
      expect(rpc.labelAdd).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });
});

describe('Deluge AutoRemovePlus', () => {
  const methods = ['autoremoveplus.get_config', 'autoremoveplus.get_ignore', 'autoremoveplus.set_ignore'];
  const first = 'a'.repeat(40);
  const second = 'b'.repeat(40);

  it.each([
    [[], false, false],
    [['Label'], true, false],
    [['AutoRemovePlus'], false, true],
    [['AutoRemovePlus', 'Label'], true, true],
  ] as const)('discovers enabled plugins independently (%j)', async (plugins, tags, arp) => {
    const {gateway, rpc} = createDeluge([...methods, ...labelMethods]);
    rpc.coreGetEnabledPlugins.mockResolvedValue([...plugins]);
    const result = await gateway.getCapabilities();
    expect(result.tags).toBe(tags);
    expect(result.autoRemovePlus).toEqual(arp ? {manualExemption: true} : undefined);
    expect(rpc.autoRemovePlusGetConfig).not.toHaveBeenCalled();
    expect(rpc.autoRemovePlusGetIgnore).not.toHaveBeenCalled();
  });

  it('rechecks plugin state and differentiates read-only, disabled, stopped and unavailable', async () => {
    const {gateway, rpc} = createDeluge(methods.slice(0, 1));
    rpc.coreGetEnabledPlugins.mockResolvedValue(['AutoRemovePlus']);
    rpc.autoRemovePlusGetConfig.mockResolvedValueOnce({enabled: false}).mockRejectedValueOnce(new Error('Offline'));
    await expect(gateway.getCapabilities()).resolves.toMatchObject({autoRemovePlus: {manualExemption: false}});
    await expect(gateway.getAutoRemovePlusStatus([])).resolves.toMatchObject({active: false});
    await expect(gateway.getAutoRemovePlusStatus([])).resolves.toEqual({active: null, rules: null, torrents: []});
    await expect(gateway.setAutoRemovePlusIgnore([first], true)).rejects.toThrow('Not found');
    expect(rpc.autoRemovePlusSetIgnore).not.toHaveBeenCalled();

    rpc.coreGetEnabledPlugins.mockResolvedValueOnce([]);
    await expect(gateway.getAutoRemovePlusStatus([])).resolves.toBeNull();
    rpc.daemonGetMethodList.mockResolvedValueOnce(methods.slice(1));
    await expect(gateway.getCapabilities()).resolves.not.toHaveProperty('autoRemovePlus');
  });

  it('reads only visible selected torrents and covers missing ignore support', async () => {
    const {gateway, rpc} = createDeluge(methods.slice(0, 1));
    rpc.coreGetEnabledPlugins.mockResolvedValue(['AutoRemovePlus']);
    rpc.autoRemovePlusGetConfig.mockResolvedValue({enabled: true, trackers: ['example.org'], labels: []});
    vi.mocked(rpc.coreGetTorrentsStatus<'name' | 'label' | 'trackers'>).mockResolvedValue({
      [first]: {name: 'Fixture', trackers: []},
    });
    const status = await gateway.getAutoRemovePlusStatus([first.toUpperCase(), second, first]);
    expect(status?.torrents).toEqual([{hash: first, name: 'Fixture', ignored: null, exemption: 'Unknown'}]);
    expect(rpc.autoRemovePlusGetIgnore).not.toHaveBeenCalled();
  });

  it('validates and deduplicates hashes and applies both exemption operations', async () => {
    const {gateway, rpc} = createDeluge(methods);
    rpc.coreGetEnabledPlugins.mockResolvedValue(['AutoRemovePlus']);
    vi.mocked(rpc.coreGetTorrentsStatus<'name'>).mockResolvedValue({[first]: {name: 'Fixture'}});
    await expect(gateway.setAutoRemovePlusIgnore([first, second], true)).rejects.toThrow('Not found');
    await expect(gateway.setAutoRemovePlusIgnore(['invalid'], true)).rejects.toThrow();
    await expect(gateway.setAutoRemovePlusIgnore([], true)).rejects.toThrow('Not found');
    expect(rpc.autoRemovePlusSetIgnore).not.toHaveBeenCalled();

    await gateway.setAutoRemovePlusIgnore([first, first.toUpperCase()], true);
    await gateway.setAutoRemovePlusIgnore([first], false);
    expect(rpc.autoRemovePlusSetIgnore.mock.calls).toEqual([
      [[first], true],
      [[first], false],
    ]);
    rpc.autoRemovePlusSetIgnore.mockRejectedValueOnce(new Error('Write failed'));
    await expect(gateway.setAutoRemovePlusIgnore([first], true)).rejects.toThrow('Write failed');
  });

  it('keeps an optional discovery failure out of ordinary torrent operations', async () => {
    const {gateway, rpc} = createDeluge(methods);
    vi.mocked(rpc.coreGetTorrentsStatus<'name'>).mockResolvedValue({});
    rpc.daemonGetMethodList.mockRejectedValue(new Error('Unavailable'));
    rpc.coreResumeTorrents.mockResolvedValue(undefined);
    rpc.corePauseTorrents.mockResolvedValue(undefined);
    await expect(gateway.fetchTorrentList()).resolves.toMatchObject({torrents: {}});
    expect(rpc.coreGetTorrentsStatus).toHaveBeenCalledOnce();
    await expect(gateway.addTorrentsByFile({...addOptions, files: ['file']})).resolves.toEqual(['FILEHASH']);
    await expect(gateway.startTorrents({hashes: [first]})).resolves.toBeUndefined();
    await expect(gateway.stopTorrents({hashes: [first]})).resolves.toBeUndefined();
  });
});
