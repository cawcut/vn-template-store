import type { Plugin } from 'vite'

/** Omit upstream metadata and variants that the picker does not render. */
export function emojiData(): Plugin {
  return {
    name: 'vn-emoji-picker-data',
    enforce: 'pre',
    transform(code, id) {
      if (!id.split('?')[0].endsWith('/emojibase-data/en/compact.json')) return
      const entries = JSON.parse(code) as {
        label: string
        unicode: string
        tags?: string[]
      }[]
      return {
        code: JSON.stringify(
          entries.map(({ label, unicode, tags }) => ({ label, unicode, tags }))
        ),
        map: null,
      }
    },
  }
}
