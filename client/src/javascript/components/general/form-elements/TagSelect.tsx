import classnames from 'classnames';
import {FC, ReactElement, ReactNode, useEffect, useRef, useState} from 'react';
import {sort} from 'fast-sort';
import {Trans} from '@lingui/react';
import {useKeyPressEvent} from 'react-use';

import {ContextMenu, FormElementAddon, FormRowItem, Portal, SelectItem, Textbox} from '@client/ui';
import {Chevron} from '@client/ui/icons';
import {useClientExtensions} from '@client/actions/DelugeActions';
import SettingStore from '@client/stores/SettingStore';
import TorrentFilterStore from '@client/stores/TorrentFilterStore';

import type {TorrentProperties} from '@shared/types/Torrent';

interface TagSelectProps {
  id?: string;
  label?: ReactNode;
  defaultValue?: TorrentProperties['tags'];
  placeholder?: string;
  onTagSelected?: (tags: TorrentProperties['tags']) => void;
}

const TagSelect: FC<TagSelectProps> = ({
  defaultValue,
  placeholder,
  id = 'tags',
  label,
  onTagSelected,
}: TagSelectProps) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [selectedTags, setSelectedTags] = useState<Array<string>>(defaultValue ?? []);
  // Refresh native labels when the selector opens, including labels without torrents.
  const extensions = useClientExtensions(isOpen, true);
  const singleLabel = extensions?.singleLabel === true;
  const canEdit = !singleLabel || extensions?.labelPluginEnabled === true;
  const formRowRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const textboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (singleLabel) {
      setSelectedTags((tags) => (tags.length > 1 ? tags.slice(0, 1) : tags));
    }
  }, [singleLabel]);

  const classes = classnames('select form__element', {
    'select--is-open': isOpen,
  });

  useKeyPressEvent('Escape', (e) => {
    e.preventDefault();
    setIsOpen(false);
  });

  useEffect(() => {
    const handleDocumentClick = (e: Event) => {
      if (!formRowRef.current?.contains(e.target as unknown as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('click', handleDocumentClick);

    return () => {
      document.removeEventListener('click', handleDocumentClick);
    };
  }, []);

  useEffect(() => {
    if (textboxRef.current != null) {
      textboxRef.current.value = selectedTags.join();
    }
    if (onTagSelected) {
      onTagSelected(selectedTags);
    }
  }, [selectedTags, onTagSelected]);

  return (
    <FormRowItem ref={formRowRef}>
      <div className={classes}>
        <Textbox
          autoComplete={isOpen ? 'off' : undefined}
          id={id || 'tags'}
          addonPlacement="after"
          defaultValue={defaultValue}
          label={label}
          readOnly={!canEdit}
          onChange={() => {
            if (textboxRef.current != null && canEdit) {
              // Deluge supports one label; discard additional comma-separated input.
              if (singleLabel) {
                const value = textboxRef.current.value.split(',')[0].trim();
                textboxRef.current.value = value;
                setSelectedTags(value ? [value] : []);
                return;
              }
              let selectedTagsArray = textboxRef.current.value
                .split(',')
                .map((tag) => tag.trim())
                .filter((tag) => tag.length > 0);

              if (textboxRef.current.value.trimEnd().endsWith(',')) {
                // Ensures that the trailing ',' does not get removed automatically.
                selectedTagsArray.push('');

                // Deduplicate
                selectedTagsArray = [...new Set(selectedTagsArray)];
              }

              setSelectedTags(selectedTagsArray);
            }
          }}
          placeholder={
            singleLabel && !extensions?.labelPluginEnabled ? 'Enable the Label plugin in Deluge' : placeholder
          }
          ref={textboxRef}
        >
          <FormElementAddon
            onClick={() => {
              setIsOpen(!isOpen);
            }}
            className="select__indicator"
          >
            <Chevron />
          </FormElementAddon>
          <Portal>
            <ContextMenu
              isIn={isOpen}
              onClick={(event) => {
                if (!singleLabel && SettingStore.floodSettings.UITagSelectorMode !== 'single') {
                  event.nativeEvent.stopImmediatePropagation();
                }
              }}
              overlayProps={{isInteractive: false}}
              ref={menuRef}
              triggerRef={textboxRef}
            >
              {singleLabel && canEdit && (
                <SelectItem
                  id="deluge:clear-label"
                  key="deluge-clear-label"
                  isSelected={selectedTags.length === 0}
                  onClick={() => {
                    setSelectedTags([]);
                    setIsOpen(false);
                  }}
                >
                  <Trans id="filter.untagged" />
                </SelectItem>
              )}
              {[
                ...new Set([
                  ...(singleLabel ? [] : ['untagged']),
                  ...sort(
                    singleLabel ? (extensions?.labels ?? []) : Object.keys(TorrentFilterStore.taxonomy.tagCounts),
                  ).asc(),
                  ...selectedTags,
                ]),
              ].reduce((accumulator: Array<ReactElement>, tag) => {
                if (tag === '' || !canEdit) {
                  return accumulator;
                }

                accumulator.push(
                  <SelectItem
                    id={tag}
                    key={tag}
                    isSelected={selectedTags.includes(tag)}
                    onClick={() => {
                      if (singleLabel) {
                        setSelectedTags([tag]);
                        setIsOpen(false);
                      } else if (tag === 'untagged') {
                        setSelectedTags([]);
                      } else if (selectedTags.includes(tag)) {
                        setSelectedTags(selectedTags.filter((key) => key !== tag && key !== ''));
                      } else {
                        setSelectedTags([...selectedTags.filter((key) => key !== ''), tag]);
                      }
                    }}
                  >
                    {!singleLabel && tag === 'untagged' ? <Trans id="filter.untagged" /> : tag}
                  </SelectItem>,
                );
                return accumulator;
              }, [])}
            </ContextMenu>
          </Portal>
        </Textbox>
      </div>
    </FormRowItem>
  );
};

export default TagSelect;
