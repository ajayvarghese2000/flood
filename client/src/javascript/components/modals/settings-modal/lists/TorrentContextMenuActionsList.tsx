import {FC, useState} from 'react';

import {useClientExtensions} from '@client/actions/DelugeActions';
import SettingStore from '@client/stores/SettingStore';
import ToggleList from '@client/components/general/ToggleList';
import TorrentContextMenuActions from '@client/constants/TorrentContextMenuActions';

import {defaultFloodSettings} from '@shared/schema/FloodSettings';

import type {TorrentContextMenuAction} from '@client/constants/TorrentContextMenuActions';

import type {FloodSettings} from '@shared/types/FloodSettings';

interface TorrentContextMenuActionsListProps {
  onSettingsChange: (changedSettings: Partial<FloodSettings>) => void;
}

const TorrentContextMenuActionsList: FC<TorrentContextMenuActionsListProps> = ({
  onSettingsChange,
}: TorrentContextMenuActionsListProps) => {
  const extensions = useClientExtensions();
  const arpAvailable = extensions?.autoRemovePlus != null;
  const [changedTorrentContextMenuActions, setChangedTorrentContextMenuActions] = useState<
    FloodSettings['torrentContextMenuActions']
  >(() =>
    defaultFloodSettings.torrentContextMenuActions.map(({id, visible: defaultVisible}) => ({
      id,
      visible:
        SettingStore.floodSettings.torrentContextMenuActions.find((setting) => setting.id === id)?.visible ??
        defaultVisible,
    })),
  );

  return (
    <ToggleList
      checkboxLabel="settings.ui.torrent.context.menu.items.show"
      items={Object.keys(TorrentContextMenuActions)
        .filter((action) => action !== 'arpUnexempt' && (arpAvailable || action !== 'arpExempt'))
        .map((action) => ({
          label:
            action === 'arpExempt'
              ? 'torrents.list.context.arp.toggle'
              : TorrentContextMenuActions[action as TorrentContextMenuAction],
          isLocked: action === 'start' || action === 'stop' || action === 'setTaxonomy' || action === 'torrentDetails',
          checked: changedTorrentContextMenuActions.some((setting) => setting.id === action && setting.visible),
          onClick: (visible) => {
            const nextSettings = changedTorrentContextMenuActions.map((setting) =>
              setting.id === action ? {...setting, visible} : setting,
            );
            setChangedTorrentContextMenuActions(nextSettings);
            onSettingsChange({torrentContextMenuActions: nextSettings});
          },
        }))}
    />
  );
};

export default TorrentContextMenuActionsList;
