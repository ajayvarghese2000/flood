import type {FC} from 'react';
import {useLingui} from '@lingui/react';
import {observer} from 'mobx-react-lite';

import ClientActions from '@client/actions/ClientActions';
import SettingStore from '@client/stores/SettingStore';
import TorrentStore from '@client/stores/TorrentStore';
import UIStore from '@client/stores/UIStore';

import Modal from '../modals/Modal';
import Action from './Action';
import AutoRemovePlusStatus from './AutoRemovePlusStatus';

export const AutoRemovePlusStatusModal: FC = observer(() => {
  const {i18n} = useLingui();
  const modal = UIStore.activeModal;
  if (modal?.id !== 'autoremoveplus-status') {
    return null;
  }

  const {status, selectedCount} = modal;
  return (
    <Modal
      heading={i18n._('arp.status.title')}
      actions={[{content: i18n._('button.close'), type: 'primary', triggerDismiss: true}]}
      content={
        <div className="modal__content">
          {status ? (
            <AutoRemovePlusStatus status={status} selectedCount={selectedCount} />
          ) : (
            <p>{i18n._(status === null ? 'arp.status.unavailable' : 'arp.status.failed')}</p>
          )}
        </div>
      }
    />
  );
});

const AutoRemovePlusAction: FC = observer(() => {
  const {i18n} = useLingui();
  if (SettingStore.clientCapabilities?.autoRemovePlus == null) {
    return null;
  }

  return (
    <div className="action-bar__group">
      <Action
        label={i18n._('arp.status.title')}
        slug="autoremoveplus-status"
        icon={
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <text x="12" y="15.5" textAnchor="middle" fontSize="10" fontWeight="700">
              ARP
            </text>
          </svg>
        }
        clickHandler={async () => {
          const hashes = [...TorrentStore.selectedTorrents];
          const status = await ClientActions.fetchAutoRemovePlusStatus(hashes).catch(() => undefined);
          UIStore.setActiveModal({id: 'autoremoveplus-status', status, selectedCount: hashes.length});
          if (!status) {
            void ClientActions.fetchCapabilities();
          }
        }}
      />
    </div>
  );
});

export default AutoRemovePlusAction;
