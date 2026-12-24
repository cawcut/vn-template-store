import { validateTemplateSize } from './imageUploadLimit'
import { translate as tr } from '../../../i18n/runtime'
import { apiFetch } from './request'
import { adminApi, json } from './client'
export type UploadKind =
  | 'graphic_vnt'
  | 'vnt'
  | 'cover'
  | 'preview'
  | 'workflow_inputs'
export async function uploadFile(
  kind: UploadKind,
  file: File,
  onProgress?: (percentage: number) => void,
  signal?: AbortSignal,
  silent = false,
  onComplete?: (result: { file_id: string; file_url?: string }) => void
): Promise<string> {
  if (
    kind !== 'workflow_inputs' &&
    !validateTemplateSize(file, kind === 'graphic_vnt' ? 'vnt' : kind)
  ) {
    throw new Error(
      kind === 'cover'
        ? tr('admin.imageUploadLimit.tooLarge')
        : tr('admin.imageUploadLimit.fileTooLarge', {
            limit: /\.flow$/i.test(file.name) ? 50 : 500,
          })
    )
  }
  onProgress?.(0)
  const started = await adminApi<{
    upload_id: string
    part_size: number
    part_count: number
  }>(
    '/uploads',
    {
      ...json('POST', { kind, file_size: file.size, file_name: file.name }),
      signal,
    },
    { silent }
  )
  for (let part = 1; part <= started.part_count; part++) {
    const start = (part - 1) * started.part_size
    await apiFetch(
      `/api/admin/uploads/${started.upload_id}/parts/${part}`,
      {
        method: 'PUT',
        signal,
        body: file.slice(start, start + started.part_size),
        credentials: 'same-origin',
      },
      { silent }
    )
    onProgress?.(
      Math.min(
        99,
        Math.round(
          (Math.min(part * started.part_size, file.size) / file.size) * 100
        )
      )
    )
  }
  const finished = await adminApi<{ file_id: string; file_url?: string }>(
    `/uploads/${started.upload_id}/complete`,
    { ...json('POST', {}), signal },
    { silent }
  )
  onProgress?.(100)
  onComplete?.(finished)
  return finished.file_id
}
