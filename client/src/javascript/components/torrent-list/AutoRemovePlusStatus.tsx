/**
 * @file AutoRemovePlusStatus.tsx
 * @date 06/12/2026
 * @brief Read-only view of AutoRemovePlus configuration and exemptions.
 */

import {FC, useState} from 'react';

import {i18n} from '@lingui/core';
import {Trans} from '@lingui/react';

import {autoRemovePlusUpdateLimit} from '@shared/schema/api/autoRemovePlus';
import type {AutoRemovePlusStatus as PluginStatus} from '@shared/schema/api/autoRemovePlus';

import {exemptionMessage, formatGate, formatThreshold, formatValue, getRuleGroups} from './autoRemovePlusRuleFormat';

import './AutoRemovePlusStatus.css';

/* ----------------------------------------------------------------------------- */
/* Status Types and Display Components */
/* ----------------------------------------------------------------------------- */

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
        <Trans id="arp.status.trackers" />{' '}
        <span className="arp-status__count">{patterns?.length ?? i18n._('arp.status.unknown')}</span>
      </summary>
      <div className="arp-status__details">
        {patterns == null ? (
          <p>
            <Trans id="arp.status.trackers.unavailable" />
          </p>
        ) : patterns.length === 0 ? (
          <p>
            <Trans id="arp.status.trackers.empty" />
          </p>
        ) : (
          <>
            <input
              aria-label={i18n._('arp.status.trackers.search.label')}
              className="arp-status__search"
              type="search"
              placeholder={i18n._('arp.status.trackers.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <p className="arp-status__muted">
              <Trans id="arp.status.trackers.count" values={{shown: filtered.length, total: patterns.length}} />
            </p>
            <ul className="arp-status__trackers" aria-label={i18n._('arp.status.trackers.list')}>
              {filtered.map((pattern, index) => (
                <li key={`${index}-${pattern}`}>{pattern || i18n._('arp.status.pattern.empty')}</li>
              ))}
            </ul>
            {filtered.length === 0 && (
              <p>
                <Trans id="arp.status.trackers.no.match" />
              </p>
            )}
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
              <dt>{pattern || i18n._('arp.status.pattern.empty')}</dt>
              <dd>
                {rules.length > 0 ? (
                  <ul>
                    {rules.map((rule, index) => (
                      <li key={`${index}-${rule}`}>{rule}</li>
                    ))}
                  </ul>
                ) : (
                  i18n._('arp.status.criteria.empty')
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{value == null ? i18n._('arp.status.rules.unavailable') : i18n._('arp.status.rules.empty')}</p>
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
    <summary>
      <Trans id="arp.status.rules.title" />
    </summary>
    <div className="arp-status__details">
      <p className="arp-status__muted">
        <Trans id="arp.status.rules.help" />
      </p>
      <dl className="arp-status__rules">
        <div>
          <dt>
            <Trans id="arp.status.rules.primary" />
          </dt>
          <dd>
            {criteria.rule_1_enabled === false
              ? i18n._('arp.status.disabled')
              : formatThreshold(criteria.filter, criteria.min)}
          </dd>
        </div>
        <div>
          <dt>
            <Trans id="arp.status.rules.secondary" />
          </dt>
          <dd>
            {criteria.rule_2_enabled === false
              ? i18n._('arp.status.disabled')
              : formatThreshold(criteria.filter2, criteria.min2)}
          </dd>
        </div>
        <div>
          <dt>
            <Trans id="arp.status.rules.operator" />
          </dt>
          <dd>{formatGate(criteria.sel_func)}</dd>
        </div>
        <div>
          <dt>
            <Trans id="arp.status.rules.maximum.seeds" />
          </dt>
          <dd>
            {typeof criteria.max_seeds === 'number' && criteria.max_seeds < 0
              ? i18n._('arp.status.rules.unlimited')
              : formatValue(criteria.max_seeds)}
          </dd>
        </div>
        <div>
          <dt>
            <Trans id="arp.status.rules.count.exempt" />
          </dt>
          <dd>{formatValue(criteria.count_exempt)}</dd>
        </div>
        <div>
          <dt>
            <Trans id="arp.status.rules.action" />
          </dt>
          <dd>
            {criteria.remove === true
              ? i18n._('arp.status.rules.remove.torrent')
              : criteria.remove === false
                ? i18n._('arp.status.rules.pause.torrent')
                : i18n._('arp.status.unknown')}
          </dd>
        </div>
        <div>
          <dt>
            <Trans id="arp.status.rules.delete.data" />
          </dt>
          <dd>{formatValue(criteria.remove_data)}</dd>
        </div>
        <div>
          <dt>
            <Trans id="arp.status.rules.space" />
          </dt>
          <dd>{formatValue(criteria.hdd_space)}</dd>
        </div>
        <div>
          <dt>
            <Trans id="arp.status.rules.interval" />
          </dt>
          <dd>{formatValue(criteria.interval)}</dd>
        </div>
      </dl>
      <SpecificRules heading={i18n._('arp.status.rules.trackers')} value={criteria.tracker_rules} />
      <SpecificRules heading={i18n._('arp.status.rules.labels')} value={criteria.label_rules} />
      <details className="arp-status__raw">
        <summary>
          <Trans id="arp.status.rules.raw" />
        </summary>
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
          <h3>
            <Trans id="arp.status.automatic" />
          </h3>
          <p className="arp-status__muted">
            <Trans id="arp.status.snapshot" />
          </p>
        </div>
        <StatusPill
          label={
            active == null
              ? i18n._('arp.status.unknown')
              : active
                ? i18n._('arp.status.enabled')
                : i18n._('arp.status.disabled')
          }
          tone={active === true ? 'good' : 'neutral'}
        />
      </div>
      <section className="arp-status__section arp-status__selection">
        <h3>
          <Trans id="arp.status.selection" /> <span className="arp-status__count">{selectedCount}</span>
        </h3>
        {selectedCount === 0 ? (
          <p className="arp-status__muted">
            <Trans id="arp.status.selection.help" />
          </p>
        ) : torrents.length > 0 ? (
          <div className="arp-status__table-wrap">
            <table className="arp-status__table">
              <thead>
                <tr>
                  <th scope="col">
                    <Trans id="arp.status.selection.torrent" />
                  </th>
                  <th scope="col">
                    <Trans id="arp.status.selection.exemption" />
                  </th>
                  <th scope="col">
                    <Trans id="arp.status.selection.manual" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {torrents.map(({hash, name, ignored, exemption}) => (
                  <tr key={hash}>
                    <td>{name}</td>
                    <td>
                      <StatusPill
                        label={i18n._(exemptionMessage[exemption])}
                        tone={
                          exemption === 'Manually exempt' || exemption === 'Rule exempt'
                            ? 'good'
                            : exemption === 'Not exempt'
                              ? 'warning'
                              : 'neutral'
                        }
                      />
                    </td>
                    <td>{formatValue(ignored)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>
            <Trans id="arp.status.selection.empty" />
          </p>
        )}
        {selectedCount > autoRemovePlusUpdateLimit && (
          <p className="arp-status__muted">
            <Trans id="arp.status.selection.limit" values={{limit: autoRemovePlusUpdateLimit}} />
          </p>
        )}
        <p className="arp-status__muted">
          <Trans id="arp.status.selection.notice" />
        </p>
      </section>
      {rules ? (
        <>
          <section className="arp-status__section arp-status__labels">
            <h3>
              <Trans id="arp.status.labels" />{' '}
              <span className="arp-status__count">{rules.exemptLabels?.length ?? i18n._('arp.status.unknown')}</span>
            </h3>
            {rules.exemptLabels == null ? (
              <p>
                <Trans id="arp.status.labels.unavailable" />
              </p>
            ) : rules.exemptLabels.length > 0 ? (
              <ul className="arp-status__chips">
                {rules.exemptLabels.map((label, index) => (
                  <li key={`${index}-${label}`}>{label || i18n._('arp.status.pattern.empty')}</li>
                ))}
              </ul>
            ) : (
              <p>
                <Trans id="arp.status.labels.empty" />
              </p>
            )}
            {rules.useLabelPlus && (
              <p>
                <Trans id="arp.status.labels.labelplus" />
              </p>
            )}
          </section>
          <TrackerPatterns patterns={rules.exemptTrackers} />
          <RemovalRules criteria={rules.removalCriteria} />
        </>
      ) : (
        <p>
          <Trans id="arp.status.config.unavailable" />
        </p>
      )}
    </div>
  );
};

export default AutoRemovePlusStatus;
