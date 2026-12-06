/**
 * @file autoRemovePlusRuleFormat.ts
 * @date 06/12/2026
 * @brief Format AutoRemovePlus removal criteria for display.
 */

/* ----------------------------------------------------------------------------- */
/* Removal Criteria */
/* ----------------------------------------------------------------------------- */

const metrics: Record<string, string> = {
  func_ratio: 'Ratio',
  func_added: 'Age since added',
  func_seed_time: 'Seed time',
  func_seeders: 'Seeders',
  func_availability: 'Availability',
  func_time_since_transfer: 'Time since transfer',
  func_time_seen_complete: 'Time since seen complete',
  func_state: 'Torrent state',
  func_progress: 'Progress (%)',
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
  typeof value === 'string' ? (Object.hasOwn(metrics, value) ? metrics[value] : value) : 'Unknown criterion';

/**
 * Format a raw configuration value for display.
 *
 * @param value Raw configuration value.
 * @return Readable representation of the value.
 */
export const formatValue = (value: unknown): string => {
  if (value == null) return 'Unknown';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return JSON.stringify(value) ?? 'Unknown';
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
  typeof value === 'string' ? value.toUpperCase() : 'Unknown operator';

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
