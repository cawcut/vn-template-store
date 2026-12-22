import type { MessageKey } from '../i18n/types'
import { translate } from '../i18n/runtime'

/** ICU noun forms live alongside the full count messages in the shared catalog. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  const nouns = ['template', 'collection', 'use', 'clip', 'category', 'tag', 'character', 'item', 'file', 'token', 'image', 'video']
  const key = singular.toLowerCase()
  if (nouns.includes(key)) return translate(`common.nouns.${key}${singular[0] === singular[0].toUpperCase() ? 'Title' : ''}` as MessageKey, { count })
  return new Intl.PluralRules('en').select(count) === 'one' ? singular : plural
}
