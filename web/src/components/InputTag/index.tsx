import { translate as tr, useT } from '../../i18n/runtime'
import { OverlayScrollArea } from '../OverlayScrollArea'
import { TagSuggestions, normalizeTag } from '../TagSuggestions'
import { pluralize } from '../../utils/pluralize'
import { CircleX, X } from 'lucide-react'
import { Icon } from '../Icon'
import { useRef, useState } from 'react'
import { Button, Input, Label, TextField } from 'react-aria-components'
import './styles.css'

export function InputTag({
  value,
  onChange,
  label = tr('common.fields.tags'),
  isDisabled = false,
  maxTags = 30,
  maxLength = 30,
  expanded = false,
}: {
  expanded?: boolean
  value: string[]
  onChange: (value: string[]) => void
  label?: string
  isDisabled?: boolean
  maxTags?: number
  maxLength?: number
}) {
  const tr = useT()

  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const anchor = useRef<HTMLDivElement>(null)
  function add(raw = draft) {
    if (isDisabled || composing.current) return
    const tag = normalizeTag(raw)
    const includes = value.some(
      (item) =>
        normalizeTag(item).toLocaleLowerCase() === tag.toLocaleLowerCase()
    )
    if (tag === '#') {
      setDraft('')
      return
    }
    const message =
      [...tag].length > maxLength
        ? tr(
            'common.validation.eachTagCanContainUpToMaxLengthMaxLengthPluralOneCharacter',
            { maxLength: maxLength }
          )
        : !includes && value.length >= maxTags
          ? tr(
              'common.validation.youCanAddUpToMaxTagsMaxTagsPluralOneTagOther',
              { maxTags: maxTags }
            )
          : ''
    input.current?.setCustomValidity(message)
    setError(message)
    if (message) return
    if (!includes) onChange([...value, tag])
    setDraft('')
  }
  const control = (
    <div className="admin-input-tag-control">
      {value.map((tag, index) => (
        <span className="admin-input-tag-chip" key={`${index}-${tag}`}>
          <span>{tag}</span>
          <Button
            aria-label={tr('common.feedback.removeTag', { tag: tag })}
            isDisabled={isDisabled}
            onPress={() => {
              onChange(value.filter((_, i) => i !== index))
              input.current?.focus()
            }}
          >
            <Icon icon={X} size={12} />
          </Button>
        </span>
      ))}
      <Input
        ref={input}
        value={draft}
        placeholder={tr('common.feedback.typeToSearchEnterToCreate')}
        onChange={(event) => {
          setDraft(event.target.value)
          setError('')
          event.target.setCustomValidity('')
        }}
        onCompositionStart={() => {
          composing.current = true
        }}
        onCompositionEnd={() => {
          composing.current = false
        }}
        onBlur={(event) => {
          if (
            event.relatedTarget instanceof Element &&
            event.relatedTarget.closest('.tag-suggestions')
          )
            return
          add()
        }}
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
            composing.current ||
            event.keyCode === 229
          )
            return
          if (event.key === 'Enter') {
            event.preventDefault()
            add()
          }
          if (event.key === 'Backspace' && !draft && value.length) {
            event.preventDefault()
            onChange(value.slice(0, -1))
          }
        }}
      />
      {(value.length > 0 || draft) && (
        <Button
          className="admin-input-tag-clear"
          aria-label={tr('common.actions.clearTags')}
          isDisabled={isDisabled}
          onPress={() => {
            onChange([])
            setDraft('')
            setError('')
            input.current?.setCustomValidity('')
            input.current?.focus()
          }}
        >
          <Icon icon={CircleX} />
        </Button>
      )}
    </div>
  )
  return (
    <TextField
      className={`admin-input-tag${expanded ? ' admin-input-tag-expanded' : ''}`}
      isDisabled={isDisabled}
      isInvalid={!!error}
    >
      <Label>{label}</Label>
      {expanded ? (
        <div ref={anchor} className="admin-input-tag-expanded-anchor">
          <OverlayScrollArea
            className="admin-input-tag-scroll"
            label={label}
            tabIndex={-1}
          >
            {control}
          </OverlayScrollArea>
        </div>
      ) : (
        control
      )}
      <TagSuggestions
        value={draft}
        fixedAnchor={expanded ? anchor : undefined}
        inputRef={input}
        selected={value}
        admin
        onSelect={add}
      />
      {error && (
        <span className="admin-input-tag-error" role="alert">
          {error}
        </span>
      )}
    </TextField>
  )
}
