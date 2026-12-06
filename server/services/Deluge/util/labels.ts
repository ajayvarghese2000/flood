/**
 * @file labels.ts
 * @date 06/12/2026
 * @brief Native Deluge label validation, creation and assignment.
 */

import type ClientRequestManager from '../clientRequestManager';

/**
 * RPC methods required by native label operations.
 */
type LabelClient = Pick<
  ClientRequestManager,
  'daemonGetMethodList' | 'labelGetLabels' | 'labelAdd' | 'labelSetTorrent'
>;

/* ----------------------------------------------------------------------------- */
/* Label Conversion and Validation */
/* ----------------------------------------------------------------------------- */

/**
 * Convert a native Deluge label to the Flood tag representation.
 *
 * @param label Native label, if present.
 * @return A single tag or an empty array.
 */
export const getDelugeTags = (label?: string): string[] => (label ? [label] : []);

/**
 * Validate and normalise Flood tags to one native Deluge label.
 *
 * @param tags Requested Flood tags.
 * @return Normalised label, or an empty string to clear the label.
 */
export const getDelugeLabel = (tags: string[]): string => {
  if (tags.length > 1) {
    throw new Error('Deluge supports only one label per torrent.');
  }
  if (tags.length === 0) {
    return '';
  }

  const label = tags[0].toLowerCase();
  if (!label || /[^a-z0-9_.-]/.test(label)) {
    throw new Error('Deluge labels may contain only letters, numbers, underscores, hyphens and periods.');
  }
  return label;
};

/* ----------------------------------------------------------------------------- */
/* Label Management */
/* ----------------------------------------------------------------------------- */

/**
 * Check plugin support and create the requested label if necessary.
 *
 * @param client Deluge RPC client.
 * @param tags Requested Flood tags.
 * @param allowCreate Whether creation of a missing label is authorised.
 * @return Label ready for assignment, or undefined if the plugin is unavailable.
 */
export const prepareDelugeLabel = async (
  client: LabelClient,
  tags: string[],
  allowCreate = true,
): Promise<string | undefined> => {
  const methods = await client.daemonGetMethodList();
  if (!['label.get_labels', 'label.add', 'label.set_torrent'].every((method) => methods.includes(method))) {
    return undefined;
  }
  const label = getDelugeLabel(tags);

  if (label && !(await client.labelGetLabels()).includes(label)) {
    if (!allowCreate) {
      throw new Error(`Deluge label "${label}" does not exist. Confirm creation and retry.`);
    }
    try {
      await client.labelAdd(label);
    } catch (error) {
      // Another client may have created the label after we fetched the list.
      if (!(await client.labelGetLabels()).includes(label)) {
        throw error;
      }
    }
  }
  return label;
};

/**
 * Assign or clear a label on each requested torrent.
 *
 * @param client Deluge RPC client.
 * @param hashes Torrent hashes.
 * @param label Native label, or an empty string to clear it.
 * @return Promise that resolves once all assignments complete.
 */
export const applyDelugeLabel = async (client: LabelClient, hashes: string[], label: string): Promise<void> => {
  for (const hash of hashes) {
    await client.labelSetTorrent(hash, label);
  }
};

/**
 * Label successfully added torrents without changing the outcome of the add operation.
 *
 * @param client Deluge RPC client.
 * @param hashes Successfully added torrent hashes.
 * @param label Prepared label, if supported.
 * @return Promise that resolves after all assignments have been attempted.
 */
export const labelAddedTorrents = async (
  client: LabelClient,
  hashes: string[],
  label: string | undefined,
): Promise<void> => {
  if (label === undefined) {
    return;
  }
  for (const hash of hashes.filter(Boolean)) {
    try {
      await client.labelSetTorrent(hash, label);
    } catch (error) {
      console.warn('Deluge: torrent added but label assignment failed', hash, error);
    }
  }
};
