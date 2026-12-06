/**
 * @file DelugeActions.ts
 * @date 06/12/2026
 * @brief Fetch torrent client extension capabilities and status.
 */

import axios from 'axios';
import {useEffect, useState} from 'react';

import ConfigStore from '@client/stores/ConfigStore';

import type {ClientExtensions} from '@shared/schema/api/clientExtensions';

/**
 * Request extension capabilities and status for the current torrent client.
 *
 * @param hashes Optional selected torrent hashes.
 * @return Client extension information returned by the server.
 */
export const fetchClientExtensions = async (hashes: string[] = [], labelsOnly = false): Promise<ClientExtensions> => {
  const {data} = await axios.get<ClientExtensions>(`${ConfigStore.baseURI}api/client/extensions`, {
    timeout: 5000,
    params: {
      hashes: hashes.length ? hashes.slice(0, 100).join(',') : undefined,
      labelsOnly: labelsOnly ? 'true' : undefined,
    },
  });
  return data;
};

/**
 * Load and refresh client extension information for a React component.
 *
 * @param refreshKey Value whose change triggers a new request.
 * @return Extension information, null on failure or undefined while loading.
 */
export const useClientExtensions = (refreshKey = false, labelsOnly = false): ClientExtensions | null | undefined => {
  const [extensions, setExtensions] = useState<ClientExtensions | null>();
  useEffect(() => {
    // Ignore responses after the component unmounts or a newer request starts.
    let cancelled = false;
    fetchClientExtensions([], labelsOnly).then(
      (data) => {
        if (!cancelled) {
          setExtensions(data);
        }
      },
      () => {
        if (!cancelled) {
          setExtensions((previous) => previous ?? null);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [refreshKey, labelsOnly]);
  return extensions;
};

/**
 * Confirm creation of a new native Deluge label before submitting a torrent operation.
 *
 * @param tags Tags to assign.
 * @return True to authorise creation, false for existing labels, or null to cancel.
 */
export const confirmNewDelugeLabel = async (tags: string[] = []): Promise<boolean | null> => {
  if (!tags.length) {
    return false;
  }
  try {
    const extensions = await fetchClientExtensions([], true);
    if (!extensions.singleLabel || !extensions.labelPluginEnabled) {
      return false;
    }
    const label = tags[0].toLowerCase();
    if (tags.length !== 1 || !/^[a-z0-9_.-]+$/.test(label)) {
      window.alert('Deluge supports one label containing letters, numbers, underscores, hyphens or periods.');
      return null;
    }
    if (extensions.labels.includes(label)) {
      return false;
    }
    return window.confirm(`The Deluge label "${label}" does not exist. Create it?`) ? true : null;
  } catch {
    // Existing clients remain usable, but the server must not create a new label without permission.
    return false;
  }
};

/**
 * Update manual exemptions for selected torrents in bounded batches.
 *
 * @param hashes Selected torrent hashes.
 * @param ignored Whether to manually exempt the torrents.
 * @return Promise that resolves after the updates.
 */
export const setAutoRemovePlusIgnore = async (hashes: string[], ignored: boolean): Promise<void> => {
  for (let offset = 0; offset < hashes.length; offset += 100) {
    await axios.patch(`${ConfigStore.baseURI}api/client/extensions/autoremoveplus/ignore`, {
      hashes: hashes.slice(offset, offset + 100),
      ignored,
    });
  }
};
