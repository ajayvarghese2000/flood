/**
 * @file autoRemovePlusRuleFormat.ts
 * @date 06/12/2026
 * @brief Format AutoRemovePlus removal criteria for display.
 */

/* ----------------------------------------------------------------------------- */
/* Removal Criteria */
/* ----------------------------------------------------------------------------- */

import {i18n} from '@lingui/core';

import type {AutoRemovePlusExemption} from '@shared/types/AutoRemovePlus';

export const exemptionMessage: Record<AutoRemovePlusExemption, string> = {
  'Manually exempt': 'arp.exemption.manual',
  'Rule exempt': 'arp.exemption.rule',
  'Not exempt': 'arp.exemption.none',
  Unknown: 'arp.status.unknown',
};

const metrics: Record<string, string> = {
  func_ratio: 'arp.metric.ratio',
  func_added: 'arp.metric.added',
  func_seed_time: 'arp.metric.seed.time',
  func_seeders: 'arp.metric.seeders',
  func_availability: 'arp.metric.availability',
  func_time_since_transfer: 'arp.metric.time.since.transfer',
  func_time_seen_complete: 'arp.metric.time.seen.complete',
  func_state: 'arp.metric.state',
  func_progress: 'arp.metric.progress',
};

/* ----------------------------------------------------------------------------- */
/* Rule Formatting */
/* ----------------------------------------------------------------------------- */

/**
 * Convert an RPC metric identifier into a readable label.
 *
 * @param value Configured metric identifier.
 * @return Metric display name.
 */
export const formatMetric = (value: unknown): string =>
  typeof value === 'string'
    ? Object.hasOwn(metrics, value)
      ? i18n._(metrics[value])
      : value
    : i18n._('arp.status.criterion.unknown');

/**
 * Format a raw configuration value for display.
 *
 * @param value Raw configuration value.
 * @return Readable representation of the value.
 */
export const formatValue = (value: unknown): string => {
  if (value == null) return i18n._('arp.status.unknown');
  if (typeof value === 'boolean') return value ? i18n._('arp.status.yes') : i18n._('arp.status.no');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return JSON.stringify(value) ?? i18n._('arp.status.unknown');
};

/**
 * Format a metric and its configured threshold.
 *
 * @param metric Configured metric identifier.
 * @param value Configured threshold.
 * @return Formatted removal criterion.
 */
export const formatThreshold = (metric: unknown, value: unknown): string =>
  `${formatMetric(metric)} ≥ ${formatValue(value)}`;

/**
 * Format the logical operator used to combine criteria.
 *
 * @param value Configured logical operator.
 * @return Readable operator name.
 */
export const formatGate = (value: unknown): string =>
  typeof value === 'string' ? value.toUpperCase() : i18n._('arp.status.operator.unknown');

/**
 * Format a list of specific removal rules without changing their order.
 *
 * @param value Raw rule list.
 * @return Formatted rule descriptions.
 */
export const formatSpecificRules = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [formatValue(value)];
  // AutoRemovePlus sorts specific rules by operator before combining them.
  // Do not reorder this configuration display or infer an effective removal result.
  return value.map((rule) => {
    if (!Array.isArray(rule) || rule.length !== 3) return formatValue(rule);
    const [gate, metric, threshold] = rule as unknown[];
    return `${formatGate(gate)} · ${formatThreshold(metric, threshold)}`;
  });
};

/**
 * Group formatted removal rules by configured pattern.
 *
 * @param value Raw pattern-to-rules mapping.
 * @return List of patterns and their formatted rules.
 */
export const getRuleGroups = (value: unknown): Array<[string, string[]]> =>
  value != null && typeof value === 'object' && !Array.isArray(value)
    ? Object.entries(value).map(([pattern, rules]) => [pattern, formatSpecificRules(rules)])
    : [];
