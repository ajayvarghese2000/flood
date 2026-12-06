/**
 * @file DelugeActions.ts
 * @date 06/12/2026
 * @brief Mock torrent client extension actions for Storybook.
 */

import type {ClientExtensions} from '@shared/schema/api/clientExtensions';

const extensions: ClientExtensions = {
  singleLabel: false,
  labelPluginEnabled: false,
  labels: [],
  autoRemovePlus: null,
};

/**
 * Return mock client capabilities without contacting a daemon.
 *
 * @return Mock client extension information.
 */
export const fetchClientExtensions = async (): Promise<ClientExtensions> => extensions;
/**
 * Provide mock capabilities to components using the extension hook.
 *
 * @return Mock client extension information.
 */
export const useClientExtensions = (): ClientExtensions => extensions;

export const confirmNewDelugeLabel = async (): Promise<boolean | null> => false;
export const setAutoRemovePlusIgnore = async (): Promise<void> => undefined;
