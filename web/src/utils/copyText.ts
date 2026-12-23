import { translate } from '../i18n/runtime'

/** Preserve the exact text, including indentation, on HTTP and HTTPS origins. */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // A denied Clipboard API can still permit copying during a user gesture.
    }
  }
  const active = document.activeElement as HTMLElement | null
  const selection = document.getSelection()
  const ranges = selection
    ? Array.from({ length: selection.rangeCount }, (_, i) =>
        selection.getRangeAt(i).cloneRange()
      )
    : []
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.readOnly = true
  textarea.style.cssText =
    'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
  const container = active?.closest('[role="dialog"]') ?? document.body
  container.appendChild(textarea)
  try {
    textarea.focus({ preventScroll: true })
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    if (!document.execCommand('copy'))
      throw new Error(translate('common.error.copyFailed'))
  } finally {
    textarea.remove()
    active?.focus({ preventScroll: true })
    if (selection) {
      selection.removeAllRanges()
      ranges.forEach((range) => selection.addRange(range))
    }
  }
}
