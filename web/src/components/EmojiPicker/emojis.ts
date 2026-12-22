import english from 'emojibase-data/en/compact.json'

export const emojis = english
  .filter(
    (emoji) =>
      typeof emoji.label === 'string' &&
      !emoji.label.startsWith('regional indicator') &&
      [...emoji.unicode].length <= 16
  )
  .map((emoji) => {
    return {
      id: emoji.unicode,
      label: emoji.label,
      keywords: [emoji.unicode, emoji.label, ...(emoji.tags ?? [])]
        .join(' ')
        .toLocaleLowerCase(),
    }
  })
export const emojiByUnicode = new Map(emojis.map((emoji) => [emoji.id, emoji]))
export function searchEmojis(query: string) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return emojis.filter((emoji) =>
    words.every((word) => emoji.keywords.includes(word))
  )
}
