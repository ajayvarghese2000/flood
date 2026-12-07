/**
 * @file autoRemovePlus.ts
 * @date 06/12/2026
 * @brief Read AutoRemovePlus configuration and classify torrent exemptions.
 */

import type {AutoRemovePlusStatus} from '@shared/schema/api/autoRemovePlus';
import type {AutoRemovePlusExemption} from '@shared/types/AutoRemovePlus';

import type ClientRequestManager from '../clientRequestManager';

/* ----------------------------------------------------------------------------- */
/* Types */
/* ----------------------------------------------------------------------------- */

/**
 * RPC methods required to read AutoRemovePlus status.
 */
type AutoRemovePlusClient = Pick<ClientRequestManager, 'autoRemovePlusGetConfig' | 'autoRemovePlusGetIgnore'>;
type Rules = NonNullable<AutoRemovePlusStatus['rules']>;
/**
 * Torrent metadata used for exemption matching.
 */
export type ExemptionTorrent = {name: string; label?: string; trackers?: ReadonlyArray<{url: string}>};

/* ----------------------------------------------------------------------------- */
/* Configuration and Exemption Matching */
/* ----------------------------------------------------------------------------- */

/**
 * Validate a list of configured string patterns.
 *
 * @param value Raw configuration value.
 * @return Validated patterns, or null for unavailable or invalid data.
 */
const readStrings = (value: unknown): string[] | null =>
  Array.isArray(value) && value.every((item): item is string => typeof item === 'string') ? value : null;

/**
 * Extract exemption patterns and removal criteria from plugin configuration.
 *
 * @param config Raw AutoRemovePlus configuration.
 * @return Read-only rules exposed by Flood.
 */
export const getAutoRemovePlusRules = (config: Record<string, unknown>): Rules => {
  // Only expose rule-related settings, not the entire plugin configuration.
  const keys = [
    'max_seeds',
    'count_exempt',
    'filter',
    'min',
    'filter2',
    'min2',
    'sel_func',
    'rule_1_enabled',
    'rule_2_enabled',
    'tracker_rules',
    'label_rules',
    'hdd_space',
    'remove',
    'remove_data',
    'interval',
  ];
  return {
    exemptTrackers: readStrings(config.trackers),
    exemptLabels: readStrings(config.labels),
    useLabelPlus: config.labelplus === true,
    removalCriteria: Object.fromEntries(
      keys.filter((key) => Object.hasOwn(config, key)).map((key) => [key, config[key]]),
    ),
  };
};

/**
 * Determine whether a torrent is exempt from AutoRemovePlus.
 *
 * @param torrent Torrent metadata.
 * @param ignored Manual exemption flag, or null if unavailable.
 * @param rules Configured exemption rules, or null if unavailable.
 * @param nativeLabelsEnabled Whether the native Deluge Label plugin is enabled.
 * @return Manual, rule-based, non-exempt or unknown status.
 */
export const classifyExemption = (
  torrent: ExemptionTorrent,
  ignored: boolean | null,
  rules: Rules | null,
  nativeLabelsEnabled: boolean,
): AutoRemovePlusExemption => {
  if (ignored === true) {
    return 'Manually exempt';
  }
  if (ignored === null || rules === null) {
    return 'Unknown';
  }

  // ARP uses substring matching against full tracker URLs and label names.
  const trackers = torrent.trackers;
  if (
    rules.exemptTrackers?.some(
      (pattern) =>
        Array.isArray(trackers) &&
        trackers.some((tracker) => typeof tracker?.url === 'string' && tracker.url.includes(pattern.toLowerCase())),
    )
  ) {
    return 'Rule exempt';
  }
  const label = torrent.label;
  if (
    !rules.useLabelPlus &&
    nativeLabelsEnabled &&
    label &&
    rules.exemptLabels?.some((pattern) => label.includes(pattern.toLowerCase()))
  ) {
    return 'Rule exempt';
  }
  // Missing information must not be reported as a confirmed lack of exemption.
  if (
    rules.exemptTrackers === null ||
    rules.exemptLabels === null ||
    (rules.exemptTrackers.length > 0 &&
      (!Array.isArray(trackers) || trackers.some((tracker) => typeof tracker?.url !== 'string'))) ||
    (rules.exemptLabels.length > 0 && (rules.useLabelPlus || (nativeLabelsEnabled && label == null)))
  ) {
    return 'Unknown';
  }
  return 'Not exempt';
};

/* ----------------------------------------------------------------------------- */
/* Plugin Status Retrieval */
/* ----------------------------------------------------------------------------- */

/**
 * Retrieve configuration and exemption status without changing plugin settings.
 *
 * @param client Deluge RPC client.
 * @param methods RPC methods advertised by the daemon.
 * @param torrents Torrent metadata indexed by hash.
 * @return Plugin status, or null if the plugin is unavailable.
 */
export const readAutoRemovePlus = async (
  client: AutoRemovePlusClient,
  methods: string[],
  torrents: Record<string, ExemptionTorrent>,
  nativeLabelsEnabled: boolean,
): Promise<AutoRemovePlusStatus> => {
  let active: boolean | null = null;
  let rules: Rules | null = null;
  try {
    const config = await client.autoRemovePlusGetConfig();
    if (config == null || typeof config !== 'object' || Array.isArray(config)) {
      throw new Error('Invalid AutoRemovePlus configuration.');
    }
    active = typeof config.enabled === 'boolean' ? config.enabled : null;
    rules = getAutoRemovePlusRules(config);
  } catch {
    // A failed optional RPC must not interrupt normal torrent polling.
  }
  const hashes = Object.keys(torrents);
  const ignoredByHash = new Map<string, boolean>();
  if (methods.includes('autoremoveplus.get_ignore')) {
    // Batch requests instead of one RPC per row. Avoid concurrent calls on the same connection.
    for (let offset = 0; offset < hashes.length; offset += 250) {
      const batch = hashes.slice(offset, offset + 250);
      try {
        const ignored = await client.autoRemovePlusGetIgnore(batch);
        if (Array.isArray(ignored) && ignored.length === batch.length) {
          batch.forEach((hash, index) => {
            if (typeof ignored[index] === 'boolean') {
              ignoredByHash.set(hash, ignored[index]);
            }
          });
        }
      } catch {
        // Avoid repeatedly waiting for a failed RPC across a large queue.
        break;
      }
    }
  }
  return {
    active,
    rules,
    torrents: hashes.map((hash) => {
      const torrent = torrents[hash];
      const ignored = ignoredByHash.get(hash) ?? null;
      return {
        hash,
        name: torrent.name,
        ignored,
        exemption: classifyExemption(torrent, ignored, rules, nativeLabelsEnabled),
      };
    }),
  };
};
