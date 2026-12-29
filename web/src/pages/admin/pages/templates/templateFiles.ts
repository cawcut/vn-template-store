import { translate as tr, useT } from '../../../../i18n/runtime'
export type TemplateFileKind = 'vnt' | 'cover' | 'preview'
export type TemplateFiles = Record<TemplateFileKind, File | null>
export const fileKinds: TemplateFileKind[] = ['vnt', 'cover', 'preview']
export const fileLabels: Record<TemplateFileKind, string> = {
  get vnt() {
    return tr('common.files.labels.vNTFile')
  },
  get cover() {
    return tr('common.files.labels.coverImage')
  },
  get preview() {
    return tr('common.files.labels.previewVideo')
  },
}
export const acceptedTypes: Record<TemplateFileKind, string[]> = {
  vnt: ['.vnt', '.flow'],
  cover: ['image/*'],
  preview: ['video/*'],
}
// VN names a photo VNT .flow; older ones are .vnt like video VNTs.
export function isVntFileName(name: string) {
  return /\.(vnt|flow)$/i.test(name)
}
export function isPhotoVntFileName(name: string) {
  return /\.flow$/i.test(name)
}
export function vntBaseName(name: string) {
  return name.replace(/\.(vnt|flow|zip)$/i, '')
}
export function identifyFile(
  file: Pick<File, 'name' | 'type'>
): TemplateFileKind | null {
  if (isVntFileName(file.name)) return 'vnt'
  if (
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|avif|bmp|svg|heic|heif)$/i.test(file.name)
  )
    return 'cover'
  if (
    file.type.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(file.name)
  )
    return 'preview'
  return null
}
export {
  formatFileSize,
  formatUploadLimit,
} from '../../components/FileUpload/fileUtils'
export function fileKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`
}
