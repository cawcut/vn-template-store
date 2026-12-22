import type { AbstractIntlMessages } from 'use-intl/core'

/** Missing/blank translations retain the English text, including nested namespaces. */
export function mergeMessages(
  base: AbstractIntlMessages,
  overrides: AbstractIntlMessages
): AbstractIntlMessages {
  const result = { ...base }
  for (const [key, value] of Object.entries(overrides)) {
    if (typeof value === 'string') {
      if (value !== '') result[key] = value
    } else
      result[key] = mergeMessages(
        typeof result[key] === 'object' ? result[key] : {},
        value
      )
  }
  return result
}
