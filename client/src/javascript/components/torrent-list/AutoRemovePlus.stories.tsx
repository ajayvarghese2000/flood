/**
 * @file AutoRemovePlus.stories.tsx
 * @brief Interaction tests for optional AutoRemovePlus controls.
 */

import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, spyOn, waitFor, within} from 'storybook/test';

import ClientActions from '@client/actions/ClientActions';
import Overview from '@client/routes/Overview';
import MockStateStore from '@client/storybook-mocks/MockStateStore';
import SettingStore from '@client/stores/SettingStore';
import TorrentStore from '@client/stores/TorrentStore';
import UIStore from '@client/stores/UIStore';

import type {AutoRemovePlusExemption} from '@shared/types/AutoRemovePlus';

const meta: Meta<typeof Overview> = {
  title: 'Routes/AutoRemovePlus',
  component: Overview,
  parameters: {layout: 'fullscreen'},
};

export default meta;
type Story = StoryObj<typeof meta>;

const setup = (manualExemption: boolean, status: 'configured' | 'unknown' | 'unavailable' = 'configured'): Story => ({
  loaders: [
    async () => {
      MockStateStore.reset();
      UIStore.setActiveModal(null);
      TorrentStore.handleTorrentListFullUpdate({});
      const {torrents, settings, clientCapabilities} = MockStateStore.getState();
      const examples: AutoRemovePlusExemption[] = ['Manually exempt', 'Rule exempt', 'Not exempt', 'Unknown'];
      const configured = Object.values(torrents).map((torrent, index) => ({
        ...torrent,
        autoRemovePlusStatus: examples[index % examples.length],
        autoRemovePlusCanSetIgnore: manualExemption,
      }));
      MockStateStore.setState({
        torrents: Object.fromEntries(configured.map((torrent) => [torrent.hash, torrent])),
        clientCapabilities: {...clientCapabilities, client: 'Deluge', tags: false, autoRemovePlus: {manualExemption}},
        settings: {
          ...settings,
          torrentListViewSize: 'condensed',
          torrentListColumns: [...settings.torrentListColumns, {id: 'autoRemovePlusStatus', visible: true}],
        },
        autoRemovePlusStatus:
          status === 'unavailable'
            ? null
            : {
                active: status === 'configured' ? false : null,
                rules:
                  status === 'configured'
                    ? {
                        exemptTrackers: ['archive.example', 'releases.example'],
                        exemptLabels: ['keep'],
                        useLabelPlus: false,
                        removalCriteria: {
                          filter: 'func_ratio',
                          min: 2,
                          filter2: 'func_seed_time',
                          min2: 72,
                          sel_func: 'and',
                          tracker_rules: {'archive.example': [['and', 'func_ratio', 3]]},
                          label_rules: {research: [['or', 'func_seed_time', 120]]},
                        },
                      }
                    : null,
                torrents: configured.map(({hash, name, autoRemovePlusStatus}) => ({
                  hash,
                  name,
                  exemption: autoRemovePlusStatus,
                  ignored: autoRemovePlusStatus === 'Unknown' ? null : autoRemovePlusStatus === 'Manually exempt',
                })),
              },
      });
    },
  ],
});

export const StatusAndTrackerSearch: Story = {
  ...setup(true),
  play: async ({canvas, userEvent}) => {
    const toolbar = await canvas.findByRole('button', {name: 'AutoRemovePlus status'});
    await waitFor(() => expect(canvas.getAllByTestId(/^torrent-/).length).toBeGreaterThan(0));
    TorrentStore.selectAllTorrents();
    await userEvent.click(toolbar);
    await expect(canvas.findByText('Automatic removal')).resolves.toBeInTheDocument();
    await expect(canvas.getByText('Disabled')).toBeInTheDocument();
    await expect(canvas.getByRole('columnheader', {name: 'Manual exemption'})).toBeInTheDocument();

    await userEvent.click(canvas.getByText('Exempt trackers', {exact: false}));
    await userEvent.type(canvas.getByRole('searchbox', {name: 'Search exempt tracker patterns'}), 'release');
    const trackers = canvas.getByRole('list', {name: 'Exempt tracker patterns'});
    await expect(within(trackers).getByText('releases.example')).toBeInTheDocument();
    await expect(within(trackers).queryByText('archive.example')).not.toBeInTheDocument();
    await userEvent.click(canvas.getByText('Configured removal rules'));
    await expect(canvas.getByText('Ratio ≥ 2', {exact: true})).toBeInTheDocument();
    await userEvent.click(canvas.getByText('Raw rule configuration'));
    await expect(canvas.getByText(/"func_ratio"/)).toBeVisible();
  },
};

export const MixedSelectionAndRemovalConfirmation: Story = {
  ...setup(true),
  play: async ({canvas, canvasElement, userEvent}) => {
    const global = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(canvas.getAllByTestId(/^torrent-/).length).toBeGreaterThan(1));
    TorrentStore.selectAllTorrents();
    const row = canvas.getAllByTestId(/^torrent-/)[0];
    const hashes = [...TorrentStore.selectedTorrents];
    const open = () => userEvent.pointer({keys: '[MouseRight]', target: row});
    const setIgnore = spyOn(ClientActions, 'setAutoRemovePlusIgnore');
    const confirm = spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    try {
      await open();
      await userEvent.click(await global.findByText('AutoRemovePlus: manually exempt'));
      await expect(setIgnore).toHaveBeenCalledWith(hashes, true);

      await open();
      await userEvent.click(await global.findByText('AutoRemovePlus: remove manual exemption'));
      await expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Matching tracker or label rules'));
      await expect(setIgnore).toHaveBeenCalledTimes(1);

      await open();
      await userEvent.click(await global.findByText('AutoRemovePlus: remove manual exemption'));
      await expect(setIgnore).toHaveBeenCalledWith(hashes, false);
    } finally {
      setIgnore.mockRestore();
      confirm.mockRestore();
    }
  },
};

export const ReadOnlyAndCapabilityRefresh: Story = {
  ...setup(false, 'unknown'),
  play: async ({canvas, canvasElement, userEvent}) => {
    const global = within(canvasElement.ownerDocument.body);
    const toolbar = await canvas.findByRole('button', {name: 'AutoRemovePlus status'});
    await waitFor(() => expect(canvas.getAllByTestId(/^torrent-/).length).toBeGreaterThan(0));
    await userEvent.pointer({keys: '[MouseRight]', target: canvas.getAllByTestId(/^torrent-/)[0]});
    await expect(global.findByText('Start', {exact: true})).resolves.toBeInTheDocument();
    await expect(global.queryByText('AutoRemovePlus: manually exempt')).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(toolbar);
    await expect(canvas.findByText('AutoRemovePlus rules are unavailable.')).resolves.toBeInTheDocument();
    await waitFor(() =>
      expect(canvas.getByText('Unknown', {selector: '.arp-status__overview .arp-status__pill'})).toBeVisible(),
    );
    await userEvent.click(canvas.getByRole('button', {name: 'Close'}));

    const {clientCapabilities} = MockStateStore.getState();
    MockStateStore.setState({clientCapabilities: {...clientCapabilities, autoRemovePlus: undefined}});
    await ClientActions.fetchCapabilities();
    await waitFor(() => expect(canvas.queryByRole('button', {name: 'AutoRemovePlus status'})).not.toBeInTheDocument());
    await expect(canvas.queryByText('AutoRemovePlus', {exact: true})).not.toBeInTheDocument();
    await expect(SettingStore.floodSettings.torrentListColumns).toContainEqual({
      id: 'autoRemovePlusStatus',
      visible: true,
    });
  },
};

export const DisappearedBeforeStatusRequest: Story = {
  ...setup(false, 'unavailable'),
  play: async ({canvas, userEvent}) => {
    await userEvent.click(await canvas.findByRole('button', {name: 'AutoRemovePlus status'}));
    await expect(
      canvas.findByText('AutoRemovePlus is no longer available on this daemon.'),
    ).resolves.toBeInTheDocument();
  },
};
