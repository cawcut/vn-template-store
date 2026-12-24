import { translate as tr } from '../../../i18n/runtime'
import { showErrorToast } from '../../../components/Toast/queue'

export const ADMIN_IMAGE_MAX_BYTES = 10 * 1024 * 1024

export function imageUploadLimit(maxBytes: number | null) {
  return maxBytes === null ? null : ADMIN_IMAGE_MAX_BYTES
}

export function validateImageSize(file: File) {
  if (file.size <= ADMIN_IMAGE_MAX_BYTES) return true
  showErrorToast(tr('admin.imageUploadLimit.tooLarge'))
  return false
}

export function templateUploadLimit(
  kind: 'vnt' | 'cover' | 'preview',
  isPhoto = false
) {
  return (
    (kind === 'cover' ? 10 : kind === 'vnt' && isPhoto ? 50 : 500) * 1024 * 1024
  )
}

export function validateTemplateSize(
  file: File,
  kind: 'vnt' | 'cover' | 'preview'
) {
  if (kind === 'cover') return validateImageSize(file)
  const flow = kind === 'vnt' && /\.flow$/i.test(file.name)
  const limit = flow ? 50 : 500
  if (file.size <= limit * 1024 * 1024) return true
  showErrorToast(tr('admin.imageUploadLimit.fileTooLarge', { limit }))
  return false
}
