import { translate as tr, useT } from '../../../../i18n/runtime'
export type ImportedMetadata = Partial<{ duration: string; clips: string }>

/** Sample API durations are integer milliseconds; the form displays seconds. */
export function parseSampleMetadata(text: string): ImportedMetadata {
  const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(tr('common.files.metadata.expectedAJSONObject'))
  }
  const root = parsed as Record<string, unknown>
  const data = 'template' in root ? root.template : root
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(tr('common.files.metadata.theTemplateFieldMustBeAnObject'))
  }
  const fields = data as Record<string, unknown>
  const result: ImportedMetadata = {}
  for (const field of ['duration', 'clips'] as const) {
    const value = fields[field]
    if (value === undefined || value === null) continue
    if (
      typeof value !== 'number' ||
      !Number.isSafeInteger(value) ||
      value < 0
    ) {
      throw new Error(
        tr('common.files.metadata.fieldMustBeANonNegativeWholeNumber', {
          field:
            field === 'clips'
              ? tr('common.nouns.clipTitle', { count: 2 })
              : field,
        })
      )
    }
    result[field] = String(field === 'duration' ? value / 1000 : value)
  }
  if (Object.keys(result).length === 0) {
    throw new Error(
      tr('common.files.metadata.noDurationOrClipsFoundInThisFile')
    )
  }
  return result
}
