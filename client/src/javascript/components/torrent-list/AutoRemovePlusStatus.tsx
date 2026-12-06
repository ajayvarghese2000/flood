/**
 * @file AutoRemovePlusStatus.tsx
 * @date 06/12/2026
 * @brief Read-only view of AutoRemovePlus configuration and exemptions.
 */

import {FC, useState} from 'react';

import type {ClientExtensions} from '@shared/schema/api/clientExtensions';

import {formatGate, formatThreshold, formatValue, getRuleGroups} from './autoRemovePlusRuleFormat';

import './AutoRemovePlusStatus.css';

/* ----------------------------------------------------------------------------- */
/* Status Types and Display Components */
/* ----------------------------------------------------------------------------- */

type PluginStatus = NonNullable<ClientExtensions['autoRemovePlus']>;

/**
 * Render a status label with its corresponding visual tone.
 *
 * @param props Status label and visual tone.
 * @return Formatted status indicator.
 */
const StatusPill: FC<{label: string; tone: 'good' | 'warning' | 'neutral'}> = ({label, tone}) => (
  <span className={`arp-status__pill arp-status__pill--${tone}`}>{label}</span>
);

/**
 * Display a searchable list of exempt tracker patterns.
 *
 * @param props Configured tracker patterns, or null if unavailable.
 * @return Expandable tracker exemption section.
 */
const TrackerPatterns: FC<{patterns: string[] | null}> = ({patterns}) => {
  const [query, setQuery] = useState('');
  const filtered = (patterns ?? []).filter((pattern) => pattern.toLowerCase().includes(query.toLowerCase().trim()));

  return (
    <details className="arp-status__section">
      <summary>
        Exempt trackers <span className="arp-status__count">{patterns?.length ?? 'Unknown'}</span>
      </summary>
      <div className="arp-status__details">
        {patterns == null ? (
          <p>Tracker exemptions unavailable.</p>
        ) : patterns.length === 0 ? (
          <p>No tracker exemptions configured.</p>
        ) : (
          <>
            <input
              aria-label="Search exempt tracker patterns"
              className="arp-status__search"
              type="search"
              placeholder="Search tracker patterns…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <p className="arp-status__muted">
              Showing {filtered.length} of {patterns.length} patterns. Matching is based on the configured text.
            </p>
            <ul className="arp-status__trackers" aria-label="Exempt tracker patterns">
              {filtered.map((pattern, index) => (
                <li key={`${index}-${pattern}`}>{pattern || '(empty pattern)'}</li>
              ))}
            </ul>
            {filtered.length === 0 && <p>No matching tracker patterns.</p>}
          </>
        )}
      </div>
    </details>
  );
};

/**
 * Display removal rules grouped by tracker or label pattern.
 *
 * @param props Section heading and raw rule configuration.
 * @return Grouped rule display.
 */
const SpecificRules: FC<{heading: string; value: unknown}> = ({heading, value}) => {
  const groups = getRuleGroups(value);
  return (
    <div className="arp-status__rule-group">
      <h4>{heading}</h4>
      {groups.length > 0 ? (
        <dl className="arp-status__rules">
          {groups.map(([pattern, rules]) => (
            <div key={pattern}>
              <dt>{pattern || '(empty pattern)'}</dt>
              <dd>
                {rules.length > 0 ? (
                  <ul>
                    {rules.map((rule, index) => (
                      <li key={`${index}-${rule}`}>{rule}</li>
                    ))}
                  </ul>
                ) : (
                  'No criteria'
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{value == null ? 'Unavailable' : 'No specific rules configured.'}</p>
      )}
    </div>
  );
};

/**
 * Render the configured removal criteria separately from exemption rules.
 *
 * @param props Raw removal criteria.
 * @return Expandable removal rules section.
 */
const RemovalRules: FC<{criteria: Record<string, unknown>}> = ({criteria}) => (
  <details className="arp-status__section">
    <summary>Configured removal rules</summary>
    <div className="arp-status__details">
      <p className="arp-status__muted">
        These criteria determine removal or pausing; they are separate from exemptions. Time units depend on the
        installed AutoRemovePlus version.
      </p>
      <dl className="arp-status__rules">
        <div>
          <dt>Primary criterion</dt>
          <dd>{criteria.rule_1_enabled === false ? 'Disabled' : formatThreshold(criteria.filter, criteria.min)}</dd>
        </div>
        <div>
          <dt>Secondary criterion</dt>
          <dd>{criteria.rule_2_enabled === false ? 'Disabled' : formatThreshold(criteria.filter2, criteria.min2)}</dd>
        </div>
        <div>
          <dt>Rule combination</dt>
          <dd>{formatGate(criteria.sel_func)}</dd>
        </div>
        <div>
          <dt>Maximum seeds</dt>
          <dd>
            {typeof criteria.max_seeds === 'number' && criteria.max_seeds < 0
              ? 'Unlimited'
              : formatValue(criteria.max_seeds)}
          </dd>
        </div>
        <div>
          <dt>Count exempt torrents toward limit</dt>
          <dd>{formatValue(criteria.count_exempt)}</dd>
        </div>
        <div>
          <dt>Action</dt>
          <dd>
            {criteria.remove === true ? 'Remove torrent' : criteria.remove === false ? 'Pause torrent' : 'Unknown'}
          </dd>
        </div>
        <div>
          <dt>Delete downloaded data</dt>
          <dd>{formatValue(criteria.remove_data)}</dd>
        </div>
        <div>
          <dt>Free-space threshold (configured value)</dt>
          <dd>{formatValue(criteria.hdd_space)}</dd>
        </div>
        <div>
          <dt>Scan interval (configured value)</dt>
          <dd>{formatValue(criteria.interval)}</dd>
        </div>
      </dl>
      <SpecificRules heading="Tracker-specific rules" value={criteria.tracker_rules} />
      <SpecificRules heading="Label-specific rules" value={criteria.label_rules} />
      <details className="arp-status__raw">
        <summary>Raw rule configuration</summary>
        <pre>{JSON.stringify(criteria, null, 2)}</pre>
      </details>
    </div>
  </details>
);

/* ----------------------------------------------------------------------------- */
/* Status View */
/* ----------------------------------------------------------------------------- */

/**
 * Display a read-only snapshot of plugin configuration and selected torrents.
 *
 * @param props Plugin status and number of selected torrents.
 * @return AutoRemovePlus status view.
 */
const AutoRemovePlusStatus: FC<{status: PluginStatus; selectedCount: number}> = ({status, selectedCount}) => {
  const {active, rules, torrents} = status;
  return (
    <div className="arp-status">
      <div className="arp-status__overview">
        <div>
          <h3>Automatic removal</h3>
          <p className="arp-status__muted">Read-only snapshot from the Deluge daemon</p>
        </div>
        <StatusPill
          label={active == null ? 'Unknown' : active ? 'Enabled' : 'Disabled'}
          tone={active === true ? 'good' : 'neutral'}
        />
      </div>
      <section className="arp-status__section arp-status__selection">
        <h3>
          Selected torrents <span className="arp-status__count">{selectedCount}</span>
        </h3>
        {selectedCount === 0 ? (
          <p className="arp-status__muted">Select torrents in the list to inspect their exemption status.</p>
        ) : torrents.length > 0 ? (
          <div className="arp-status__table-wrap">
            <table className="arp-status__table">
              <thead>
                <tr>
                  <th scope="col">Torrent</th>
                  <th scope="col">Exemption</th>
                </tr>
              </thead>
              <tbody>
                {torrents.map(({hash, name, exemption}) => (
                  <tr key={hash}>
                    <td>{name}</td>
                    <td>
                      <StatusPill
                        label={exemption}
                        tone={
                          exemption === 'Manually exempt' || exemption === 'Rule exempt'
                            ? 'good'
                            : exemption === 'Not exempt'
                              ? 'warning'
                              : 'neutral'
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No exemption status available for the selection.</p>
        )}
        {selectedCount > 100 && <p className="arp-status__muted">Only the first 100 selected torrents are shown.</p>}
        <p className="arp-status__muted">Not exempt does not mean the torrent currently meets a removal rule.</p>
      </section>
      {rules ? (
        <>
          <section className="arp-status__section arp-status__labels">
            <h3>
              Exempt labels <span className="arp-status__count">{rules.exemptLabels?.length ?? 'Unknown'}</span>
            </h3>
            {rules.exemptLabels == null ? (
              <p>Label exemptions unavailable.</p>
            ) : rules.exemptLabels.length > 0 ? (
              <ul className="arp-status__chips">
                {rules.exemptLabels.map((label, index) => (
                  <li key={`${index}-${label}`}>{label || '(empty pattern)'}</li>
                ))}
              </ul>
            ) : (
              <p>No label exemptions configured.</p>
            )}
            {rules.useLabelPlus && <p>LabelPlus matching is not supported in Flood yet.</p>}
          </section>
          <TrackerPatterns patterns={rules.exemptTrackers} />
          <RemovalRules criteria={rules.removalCriteria} />
        </>
      ) : (
        <p>AutoRemovePlus rules are unavailable.</p>
      )}
    </div>
  );
};

export default AutoRemovePlusStatus;
