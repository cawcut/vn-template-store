import { translate as tr, useT } from '../../i18n/runtime'
import { Smile, X } from 'lucide-react'
import { Icon } from '../Icon'
import { useMemo, useState } from 'react'
import {
  Button,
  ComboBox,
  GridLayout,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Size,
  Text,
  Virtualizer,
} from 'react-aria-components'
import { emojiByUnicode, searchEmojis } from './emojis'
import './styles.css'

export function EmojiPicker({
  value,
  onChange,
  label = tr('common.feedback.iconOptional'),
  isDisabled = false,
}: {
  value: string
  onChange: (value: string) => void
  label?: string
  isDisabled?: boolean
}) {
  const tr = useT()

  const [input, setInput] = useState(value)
  const items = useMemo(
    () => searchEmojis(value && input === value ? '' : input),
    [input, value]
  )
  return (
    <ComboBox
      className="admin-field admin-emoji-picker"
      selectedKey={value || null}
      inputValue={input}
      items={items}
      menuTrigger="focus"
      allowsEmptyCollection
      isDisabled={isDisabled}
      onInputChange={(text) => {
        setInput(text)
        onChange(emojiByUnicode.has(text) ? text : '')
      }}
      onSelectionChange={(key) => {
        if (key !== null) {
          const emoji = String(key)
          setInput(emoji)
          onChange(emoji)
        }
      }}
    >
      <Label>{label}</Label>
      <div className="admin-emoji-input-wrap">
        <Input placeholder={tr('common.emoji.searchEmoji')} />
        {input && (
          <Button
            slot={null}
            className="admin-emoji-clear"
            aria-label={tr('common.emoji.clearIcon')}
            onPress={() => {
              setInput('')
              onChange('')
            }}
          >
            <Icon icon={X} />
          </Button>
        )}
        <Button
          className="admin-emoji-toggle"
          aria-label={tr('common.emoji.chooseEmoji')}
        >
          <Icon icon={Smile} />
        </Button>
      </div>
      <Text slot="description" className="admin-emoji-description">
        {tr('common.emoji.searchByNameOrKeywordThenSelectAnEmoji')}{' '}
      </Text>
      <Popover
        className="admin-emoji-popover"
        placement="bottom start"
        offset={4}
      >
        <Virtualizer
          layout={GridLayout}
          layoutOptions={{
            minItemSize: new Size(32, 32),
            maxItemSize: new Size(32, 32),
            minSpace: new Size(4, 4),
            preserveAspectRatio: true,
          }}
        >
          <ListBox
            className="admin-emoji-list"
            items={items}
            aria-label={tr('common.emoji.emojiIcons')}
            layout="grid"
            renderEmptyState={() => (
              <div className="admin-emoji-empty">
                {tr('common.empty.noEmojiFoundTryAnotherKeyword')}{' '}
              </div>
            )}
          >
            {(item) => (
              <ListBoxItem
                id={item.id}
                textValue={item.id}
                aria-label={item.label}
                className="admin-emoji-item"
              >
                {item.id}
              </ListBoxItem>
            )}
          </ListBox>
        </Virtualizer>
      </Popover>
    </ComboBox>
  )
}
