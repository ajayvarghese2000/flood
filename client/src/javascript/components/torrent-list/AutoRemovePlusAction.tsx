/**
 * @file AutoRemovePlusAction.tsx
 * @date 06/12/2026
 * @brief AutoRemovePlus toolbar action and status modal entry point.
 */

import {FC} from 'react';

import {fetchClientExtensions, useClientExtensions} from '@client/actions/DelugeActions';
import TorrentStore from '@client/stores/TorrentStore';
import UIStore from '@client/stores/UIStore';

import Action from './Action';
import AutoRemovePlusStatus from './AutoRemovePlusStatus';

/**
 * Render the status action only when AutoRemovePlus is available.
 *
 * @return Toolbar action or null if the plugin is unavailable.
 */
const AutoRemovePlusAction: FC = () => {
  const extensions = useClientExtensions();
  if (extensions?.autoRemovePlus == null) {
    return null;
  }

  // Fetch a fresh snapshot using the selection at the time the action is clicked.
  const showStatus = async () => {
    const hashes = [...TorrentStore.selectedTorrents];
    const close = [{content: 'Close', type: 'primary' as const, triggerDismiss: true}];
    try {
      const {autoRemovePlus} = await fetchClientExtensions(hashes);
      UIStore.setActiveModal({
        id: 'confirm',
        heading: 'AutoRemovePlus status',
        actions: close,
        content: autoRemovePlus ? (
          <AutoRemovePlusStatus status={autoRemovePlus} selectedCount={hashes.length} />
        ) : (
          <p>AutoRemovePlus is no longer available on this daemon.</p>
        ),
      });
    } catch {
      UIStore.setActiveModal({
        id: 'confirm',
        heading: 'AutoRemovePlus status',
        actions: close,
        content: <p>Could not retrieve AutoRemovePlus status.</p>,
      });
    }
  };

  return (
    <div className="action-bar__group">
      <Action
        label="AutoRemovePlus status"
        slug="autoremoveplus-status"
        icon={
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <text x="12" y="15.5" textAnchor="middle" fontSize="10" fontWeight="700">
              ARP
            </text>
          </svg>
        }
        clickHandler={() => void showStatus()}
      />
    </div>
  );
};

export default AutoRemovePlusAction;
