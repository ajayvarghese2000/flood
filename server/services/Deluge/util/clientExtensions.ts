/**
 * @file clientExtensions.ts
 * @date 06/12/2026
 * @brief Retrieve supported Deluge extensions and selected torrent status.
 */

import type {ClientExtensions} from '@shared/schema/api/clientExtensions';

import type ClientRequestManager from '../clientRequestManager';
import {readAutoRemovePlus, type ExemptionTorrent} from './autoRemovePlus';

/**
 * RPC methods required for extension discovery and visible torrent lookup.
 */
type ExtensionsClient = Pick<
  ClientRequestManager,
  'daemonGetMethodList' | 'labelGetLabels' | 'autoRemovePlusGetConfig' | 'autoRemovePlusGetIgnore'
> & {
  coreGetTorrentsStatus: (keys: ['name', 'label', 'trackers']) => Promise<Record<string, ExemptionTorrent>>;
};

/**
 * Retrieve label capabilities and AutoRemovePlus status for visible torrents.
 *
 * @param client Deluge RPC client.
 * @param hashes Selected torrent hashes.
 * @return Client extension capabilities and status.
 */
export const getDelugeExtensions = async (
  client: ExtensionsClient,
  hashes: string[],
  labelsOnly = false,
): Promise<ClientExtensions> => {
  const methods = await client.daemonGetMethodList();
  const labelPluginEnabled = methods.includes('label.get_labels');
  const labels = labelPluginEnabled
    ? await client.labelGetLabels().catch((error: unknown) => {
        if (labelsOnly) {
          throw error;
        }
        return [];
      })
    : [];
  const extensions: ClientExtensions = {singleLabel: true, labelPluginEnabled, labels, autoRemovePlus: null};
  if (labelsOnly || !methods.includes('autoremoveplus.get_config')) {
    return extensions;
  }

  const selected: Record<string, ExemptionTorrent> = {};
  if (hashes.length) {
    // Check the requested hashes against torrents visible to this daemon user.
    const visible = await client.coreGetTorrentsStatus(['name', 'label', 'trackers']);
    for (const hash of new Set(hashes.map((value) => value.toLowerCase()))) {
      if (Object.hasOwn(visible, hash)) {
        selected[hash] = visible[hash];
      }
    }
  }
  extensions.autoRemovePlus = await readAutoRemovePlus(client, methods, selected);
  return extensions;
};

/**
 * Set manual exemption flags for torrents visible to the authenticated daemon user.
 *
 * @param client Deluge RPC client.
 * @param hashes Requested torrent hashes.
 * @param ignored Whether to manually exempt the torrents.
 * @return Promise that resolves after the update.
 */
export const setDelugeAutoRemovePlusIgnore = async (
  client: ExtensionsClient & Pick<ClientRequestManager, 'autoRemovePlusSetIgnore'>,
  hashes: string[],
  ignored: boolean,
): Promise<void> => {
  const methods = await client.daemonGetMethodList();
  if (!methods.includes('autoremoveplus.set_ignore')) {
    throw new Error('AutoRemovePlus exemption changes are not supported by this daemon.');
  }
  const ids = [...new Set(hashes.map((hash) => hash.toLowerCase()))];
  const visible = await client.coreGetTorrentsStatus(['name', 'label', 'trackers']);
  if (!ids.length || ids.some((hash) => !Object.hasOwn(visible, hash))) {
    throw new Error('One or more torrents are not visible to this client.');
  }
  await client.autoRemovePlusSetIgnore(ids, ignored);
};
