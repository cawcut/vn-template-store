import { adminApi, json, type Template } from './client'

export type WorkflowCounts = {
  text_count: number
  image_count: number
  video_count: number
}

export type UsedAiKit = {
  vendor: string
  app_id: string
  model_id: string
  model_name: string
  icon: string
}

export type WorkflowImportPreview = {
  uuid: string
  title: string
  description: string
  cover_url: string
  intro_urls: string[]
  public_workflow_id: string
  inputs: WorkflowCounts
  outputs: WorkflowCounts
  has_inputs_definition: boolean
  price: number
  payment_type: string
  used_ai_kits: UsedAiKit[]
  already_imported: boolean
  template_id: number | null
}

export type AdminWorkflow = {
  public_workflow_id: string
  inputs: WorkflowCounts
  outputs: WorkflowCounts
  skip_background: boolean
  intro_files: { file_id: string; url: string; kind: 'image' | 'video' }[]
  workflow_inputs_file_id: string | null
  workflow_inputs_url: string
  price: number
  payment_type: string
  used_ai_kits: Record<string, unknown>[]
}

// Errors come back as thrown Errors carrying the API's status and code; the
// dialog shows them inline, so the shared toast stays quiet.
export function previewWorkflowImport(link: string, signal?: AbortSignal) {
  return adminApi<WorkflowImportPreview>(
    '/templates/import/preview',
    { ...json('POST', { link }), signal },
    { silent: true, timeoutMs: 30_000 }
  )
}

export function importWorkflow(body: {
  link: string
  category_id: number | null
  tags?: string[]
}) {
  return adminApi<Template>('/templates/import', json('POST', body), {
    silent: true,
    timeoutMs: 120_000,
  })
}

export function createWorkflowTemplate(body: {
  title: string
  description: string
  tags: string[]
  category_id: number | null
  status: 'listed' | 'unlisted'
  public_workflow_id: string
  cover_file_id: string
  intro_file_ids?: string[]
  workflow_inputs_file_id?: string
  inputs?: WorkflowCounts
  outputs: WorkflowCounts
  price: number
}) {
  return adminApi<Template>('/templates/workflow', json('POST', body))
}
