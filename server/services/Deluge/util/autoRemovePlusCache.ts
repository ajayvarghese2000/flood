/**
 * @file autoRemovePlusCache.ts
 * @date 06/12/2026
 * @brief Non-blocking refresh of optional AutoRemovePlus torrent statuses.
 */

import type {AutoRemovePlusExemption} from '@shared/types/AutoRemovePlus';

import type ClientRequestManager from '../clientRequestManager';
import {readAutoRemovePlus, type ExemptionTorrent} from './autoRemovePlus';

const REFRESH_MS = 15000;
const MAX_AGE_MS = 45000;
type Client = Pick<ClientRequestManager, 'daemonGetMethodList' | 'autoRemovePlusGetConfig' | 'autoRemovePlusGetIgnore'>;
type Snapshot = {
  statuses: Map<string, AutoRemovePlusExemption>;
  updated: number;
  nextRefresh: number;
  pending: boolean;
  generation: number;
  canSetIgnore: boolean;
};
const snapshots = new WeakMap<Client, Snapshot>();

/**
 * Invalidate cached exemptions after a successful manual update.
 *
 * @param client Deluge RPC client.
 */
export const invalidateAutoRemovePlus = (client: Client): void => {
  const snapshot = snapshots.get(client);
  if (snapshot) {
    snapshot.nextRefresh = 0;
    snapshot.updated = 0;
    snapshot.generation += 1;
  }
};

/**
 * Return a cached snapshot and start at most one background refresh per client.
 *
 * @param client Deluge RPC client.
 * @param torrents Current visible torrent metadata.
 * @return Last fresh status map; empty when unavailable.
 */
export const getCachedAutoRemovePlus = (
  client: Client,
  torrents: Record<string, ExemptionTorrent>,
): Map<string, AutoRemovePlusExemption> => {
  let snapshot = snapshots.get(client);
  if (!snapshot) {
    snapshot = {statuses: new Map(), updated: 0, nextRefresh: 0, pending: false, generation: 0, canSetIgnore: false};
    snapshots.set(client, snapshot);
  }
  const state = snapshot;
  const now = Date.now();
  if (!state.pending && now >= state.nextRefresh) {
    state.pending = true;
    const generation = state.generation;
    void client
      .daemonGetMethodList()
      .then(async (methods) => {
        const result = await readAutoRemovePlus(client, methods, torrents);
        if (state.generation === generation) {
          state.canSetIgnore = result !== null && methods.includes('autoremoveplus.set_ignore');
        }
        return result;
      })
      .then((result) => {
        if (state.generation === generation) {
          state.statuses = new Map(result?.torrents.map(({hash, exemption}) => [hash, exemption] as const));
          state.updated = Date.now();
        }
      })
      .catch(() => undefined)
      .finally(() => {
        state.pending = false;
        state.nextRefresh = state.generation === generation ? Date.now() + REFRESH_MS : 0;
      });
  }
  return now - state.updated < MAX_AGE_MS ? state.statuses : new Map();
};

/**
 * Check whether the last fresh plugin snapshot supports manual exemption changes.
 *
 * @param client Deluge RPC client.
 * @return Whether the daemon advertises the write method.
 */
export const canSetAutoRemovePlusIgnore = (client: Client): boolean => {
  const snapshot = snapshots.get(client);
  return Boolean(snapshot?.canSetIgnore && Date.now() - snapshot.updated < MAX_AGE_MS);
};
