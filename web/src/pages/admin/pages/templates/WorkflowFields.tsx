import { useEffect, useRef, useState } from 'react'
import { FileTrigger, Input, Label } from 'react-aria-components'
import { useT } from '../../../../i18n/runtime'
import { ButtonInline } from '../../../../components/ButtonInline'
import { FieldLabel } from '../../../../components/FieldLabel'
import { TextField } from '../../../../components/TextField'
import { InputError } from '../../../../components/InputError'
import { LoadingDots } from '../../../../components/LoadingDots'
import { uploadFile } from '../../api/uploads'
import type { AdminWorkflow, WorkflowCounts } from '../../api/workflow'
import { formatFileSize } from './templateFiles'
import './workflow.css'

export const WORKFLOW_INPUTS_MAX_BYTES = 1024 * 1024
const COUNT_FIELDS = ['text_count', 'image_count', 'video_count'] as const

export type CountDraft = Record<(typeof COUNT_FIELDS)[number], string>
export const EMPTY_COUNTS: CountDraft = {
  text_count: '',
  image_count: '',
  video_count: '',
}
export function countsPayload(draft: CountDraft): WorkflowCounts {
  return {
    text_count: Number(draft.text_count || 0),
    image_count: Number(draft.image_count || 0),
    video_count: Number(draft.video_count || 0),
  }
}

/** Counts the inputs a 10033 workflow inputs file defines, as the server does. */
export function countWorkflowInputs(text: string): WorkflowCounts | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  const inputs =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as { inputs?: unknown }).inputs
      : undefined
  if (!Array.isArray(inputs)) return null
  const counts = { text_count: 0, image_count: 0, video_count: 0 }
  for (const input of inputs) {
    const type =
      input && typeof input === 'object' && typeof input.data_type === 'string'
        ? input.data_type.toLowerCase()
        : ''
    if (type === 'text') counts.text_count++
    else if (type === 'image') counts.image_count++
    else if (type === 'video') counts.video_count++
  }
  return counts
}

function useCountsLabel() {
  const tr = useT()
  return (value: WorkflowCounts) =>
    tr('admin.importWorkflowDialog.counts', {
      text: value.text_count,
      image: value.image_count,
      video: value.video_count,
    })
}

function WorkflowIdField({
  value,
  onChange,
  isDisabled,
}: {
  value: string
  onChange: (value: string) => void
  isDisabled: boolean
}) {
  const tr = useT()
  return (
    <TextField
      className="admin-field category-property-row"
      isRequired
      value={value}
      onChange={onChange}
      isDisabled={isDisabled}
      validate={(text) =>
        !text.trim() ? tr('admin.workflowFields.workflowIdRequired') : null
      }
    >
      <FieldLabel description={tr('admin.workflowFields.workflowIdHelp')}>
        {tr('admin.importWorkflowDialog.workflowId')}
      </FieldLabel>
      <Input maxLength={128} />
      <InputError
        label={tr('admin.importWorkflowDialog.workflowId')}
        maxLength={128}
      />
    </TextField>
  )
}

/** The Workflow part of the edit panel: the workflow id and what VN set. */
export function WorkflowEditFields({
  workflow,
  workflowId,
  onWorkflowIdChange,
  isDisabled,
}: {
  workflow: AdminWorkflow
  workflowId: string
  onWorkflowIdChange: (value: string) => void
  isDisabled: boolean
}) {
  const tr = useT()
  const counts = useCountsLabel()
  return (
    <div className="category-property-group">
      <WorkflowIdField
        value={workflowId}
        onChange={onWorkflowIdChange}
        isDisabled={isDisabled}
      />
      <dl className="workflow-import-facts">
        <dt>{tr('admin.importWorkflowDialog.price')}</dt>
        <dd>
          {workflow.price > 0
            ? tr('admin.importWorkflowDialog.credits', {
                count: workflow.price,
              })
            : tr('admin.importWorkflowDialog.free')}
        </dd>
        <dt>{tr('admin.importWorkflowDialog.inputs')}</dt>
        <dd>{counts(workflow.inputs)}</dd>
        <dt>{tr('admin.importWorkflowDialog.outputs')}</dt>
        <dd>{counts(workflow.outputs)}</dd>
        <dt>{tr('admin.workflowFields.inputsFile')}</dt>
        <dd>
          {workflow.workflow_inputs_url ? (
            <a
              href={workflow.workflow_inputs_url}
              target="_blank"
              rel="noreferrer"
            >
              {tr('admin.workflowFields.download')}
            </a>
          ) : (
            tr('admin.workflowFields.none')
          )}
        </dd>
        <dt>{tr('admin.workflowFields.introFiles')}</dt>
        <dd>{workflow.intro_files.length}</dd>
      </dl>
    </div>
  )
}

export type WorkflowDraft = {
  publicWorkflowId: string
  price: string
  inputs: CountDraft
  outputs: CountDraft
}
export const EMPTY_WORKFLOW_DRAFT: WorkflowDraft = {
  publicWorkflowId: '',
  price: '',
  inputs: EMPTY_COUNTS,
  outputs: EMPTY_COUNTS,
}

function CountFields({
  label,
  value,
  onChange,
  isDisabled,
}: {
  label: string
  value: CountDraft
  onChange: (value: CountDraft) => void
  isDisabled: boolean
}) {
  const tr = useT()
  const names = {
    text_count: tr('admin.workflowFields.text'),
    image_count: tr('admin.workflowFields.images'),
    video_count: tr('admin.workflowFields.videos'),
  }
  return (
    <fieldset className="workflow-count-fields" disabled={isDisabled}>
      <legend>{label}</legend>
      {COUNT_FIELDS.map((field) => (
        <TextField
          key={field}
          className="admin-field"
          value={value[field]}
          onChange={(text) => onChange({ ...value, [field]: text })}
          isDisabled={isDisabled}
        >
          <Label>{names[field]}</Label>
          <Input type="number" min={0} max={100} step={1} placeholder="0" />
          <InputError label={names[field]} />
        </TextField>
      ))}
    </fieldset>
  )
}

/**
 * The Workflow fields of the add dialog. The inputs file uploads as soon as
 * it is chosen; onInputsFile reports its file id, or null while there is
 * none, and onPendingChange whether it is still uploading.
 */
export function WorkflowCreateFields({
  value,
  onChange,
  onInputsFile,
  onPendingChange,
  isDisabled,
}: {
  value: WorkflowDraft
  onChange: (value: WorkflowDraft) => void
  onInputsFile: (fileId: string | null) => void
  onPendingChange: (pending: boolean) => void
  isDisabled: boolean
}) {
  const tr = useT()
  const counts = useCountsLabel()
  const [file, setFile] = useState<File | null>(null)
  const [fileCounts, setFileCounts] = useState<WorkflowCounts | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const upload = useRef<AbortController | null>(null)
  useEffect(() => () => upload.current?.abort(), [])

  function clear() {
    upload.current?.abort()
    setFile(null)
    setFileCounts(null)
    setUploading(false)
    setError('')
    onInputsFile(null)
    onPendingChange(false)
  }

  async function choose(next: File) {
    clear()
    if (!/\.json$/i.test(next.name) || next.size > WORKFLOW_INPUTS_MAX_BYTES) {
      setError(tr('admin.workflowFields.inputsFileInvalid'))
      return
    }
    const parsed = countWorkflowInputs(await next.text())
    if (!parsed) {
      setError(tr('admin.workflowFields.inputsFileInvalid'))
      return
    }
    const controller = new AbortController()
    upload.current = controller
    setFile(next)
    setFileCounts(parsed)
    setUploading(true)
    onPendingChange(true)
    try {
      const id = await uploadFile(
        'workflow_inputs',
        next,
        undefined,
        controller.signal,
        true
      )
      if (controller.signal.aborted) return
      onInputsFile(id)
    } catch (cause) {
      if (controller.signal.aborted) return
      setError(
        cause instanceof Error
          ? cause.message
          : tr('admin.useTemplateUploads.uploadFailedPleaseTryAgain')
      )
    } finally {
      if (!controller.signal.aborted) {
        setUploading(false)
        onPendingChange(false)
      }
    }
  }

  return (
    <div className="category-property-group">
      <WorkflowIdField
        value={value.publicWorkflowId}
        onChange={(publicWorkflowId) =>
          onChange({ ...value, publicWorkflowId })
        }
        isDisabled={isDisabled}
      />
      <TextField
        className="admin-field category-property-row"
        value={value.price}
        onChange={(price) => onChange({ ...value, price })}
        isDisabled={isDisabled}
      >
        <FieldLabel description={tr('admin.workflowFields.priceHelp')}>
          {tr('admin.importWorkflowDialog.price')}
        </FieldLabel>
        <Input type="number" min={0} step="any" placeholder="0" />
        <InputError label={tr('admin.importWorkflowDialog.price')} />
      </TextField>
      <div className="category-property-row">
        <FieldLabel
          isStatic
          description={tr('admin.workflowFields.inputsFileHelp')}
        >
          {tr('admin.workflowFields.inputsFile')}
        </FieldLabel>
        <div className="category-property-control workflow-inputs-file">
          {file && (
            <span>
              {file.name} · {formatFileSize(file.size)}
              {uploading && <LoadingDots />}
            </span>
          )}
          <FileTrigger
            acceptedFileTypes={['.json', 'application/json']}
            onSelect={(files) => {
              const next = files?.item(0)
              if (next) void choose(next)
            }}
          >
            <ButtonInline isDisabled={isDisabled}>
              {file
                ? tr('admin.sampleMetadataImport.change')
                : tr('admin.workflowFields.chooseFile')}
            </ButtonInline>
          </FileTrigger>
          {file && (
            <ButtonInline
              tone="destructive"
              isDisabled={isDisabled}
              onPress={clear}
            >
              {tr('common.actions.remove')}
            </ButtonInline>
          )}
        </div>
      </div>
      {error && (
        <p className="template-file-error" role="alert">
          {error}
        </p>
      )}
      {fileCounts ? (
        <p className="category-property-hint" role="status">
          {tr('admin.importWorkflowDialog.inputs')}: {counts(fileCounts)}
        </p>
      ) : (
        <CountFields
          label={tr('admin.importWorkflowDialog.inputs')}
          value={value.inputs}
          onChange={(inputs) => onChange({ ...value, inputs })}
          isDisabled={isDisabled}
        />
      )}
      <CountFields
        label={tr('admin.importWorkflowDialog.outputs')}
        value={value.outputs}
        onChange={(outputs) => onChange({ ...value, outputs })}
        isDisabled={isDisabled}
      />
    </div>
  )
}
