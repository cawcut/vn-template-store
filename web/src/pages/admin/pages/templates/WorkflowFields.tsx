import { useEffect, useRef, useState } from 'react'
import { DropZone, Input, Label, Link } from 'react-aria-components'
import { useT } from '../../../../i18n/runtime'
import { ButtonInline } from '../../../../components/ButtonInline'
import { FieldLabel } from '../../../../components/FieldLabel'
import { TextField } from '../../../../components/TextField'
import { LoadingDots } from '../../../../components/LoadingDots'
import { Image } from '../../../../components/Image'
import { NetworkRequestError } from '../../../../api/networkError'
import { UploadPrompt } from '../../components/UploadPrompt'
import {
  previewWorkflowImport,
  type AdminWorkflow,
  type UsedAiKit,
  type WorkflowCounts,
  type WorkflowImportPreview,
} from '../../api/workflow'
import { decodeQrImage } from './decodeQrImage'
import './template-upload.css'
import './workflow.css'

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

type Translate = ReturnType<typeof useT>
type ApiError = Error & { status?: number; code?: string }

/** The message for a failed Workflow lookup or import, by its API error. */
export function workflowErrorMessage(tr: Translate, cause: unknown) {
  const failure = cause as ApiError
  if (cause instanceof NetworkRequestError) return failure.message
  switch (failure?.code) {
    case 'invalid_link':
      return tr('admin.workflowSource.errors.invalidLink')
    case 'unsupported_template_type':
      return tr('admin.workflowSource.errors.notWorkflow')
    case 'source_not_found':
      return tr('admin.workflowSource.errors.notFound')
    case 'source_unavailable':
      return tr('admin.workflowSource.errors.unavailable')
    case 'template_exists':
      return tr('admin.workflowSource.alreadyImported')
    default:
      return failure instanceof Error
        ? failure.message
        : tr('common.error.somethingWentWrongPleaseTryAgain')
  }
}

/** What VN decides about a Workflow template, shown read-only. */
function WorkflowFacts({
  price,
  inputs,
  outputs,
  usedAiKits,
  workflowId,
  children,
}: {
  price: number
  inputs: WorkflowCounts
  outputs: WorkflowCounts
  usedAiKits: Pick<UsedAiKit, 'model_id' | 'model_name'>[]
  workflowId: string
  children?: React.ReactNode
}) {
  const tr = useT()
  const counts = (value: WorkflowCounts) =>
    tr('admin.workflowSource.counts', {
      text: value.text_count,
      image: value.image_count,
      video: value.video_count,
    })
  return (
    <dl className="workflow-import-facts">
      <dt>{tr('admin.workflowSource.price')}</dt>
      <dd>
        {price > 0
          ? tr('admin.workflowSource.credits', { count: price })
          : tr('admin.workflowSource.free')}
      </dd>
      <dt>{tr('admin.workflowSource.inputs')}</dt>
      <dd>{counts(inputs)}</dd>
      <dt>{tr('admin.workflowSource.outputs')}</dt>
      <dd>{counts(outputs)}</dd>
      {usedAiKits.length > 0 && (
        <>
          <dt>{tr('admin.workflowSource.aiModels')}</dt>
          <dd>
            {usedAiKits.map((kit) => kit.model_name || kit.model_id).join(', ')}
          </dd>
        </>
      )}
      <dt>{tr('admin.workflowSource.workflowId')}</dt>
      <dd>
        <code>{workflowId}</code>
      </dd>
      {children}
    </dl>
  )
}

/** The Workflow part of the edit panel: what VN set, read-only. */
export function WorkflowEditFields({ workflow }: { workflow: AdminWorkflow }) {
  const tr = useT()
  return (
    <div className="category-property-group">
      <WorkflowFacts
        price={workflow.price}
        inputs={workflow.inputs}
        outputs={workflow.outputs}
        usedAiKits={workflow.used_ai_kits.map((kit) => ({
          model_id: String(kit.model_id ?? ''),
          model_name: String(kit.model_name ?? ''),
        }))}
        workflowId={workflow.public_workflow_id}
      >
        <dt>{tr('admin.workflowSource.inputsFile')}</dt>
        <dd>
          {workflow.workflow_inputs_url ? (
            <a
              href={workflow.workflow_inputs_url}
              target="_blank"
              rel="noreferrer"
            >
              {tr('admin.workflowSource.download')}
            </a>
          ) : (
            tr('admin.workflowSource.none')
          )}
        </dd>
        <dt>{tr('admin.workflowSource.introFiles')}</dt>
        <dd>{workflow.intro_files.length}</dd>
      </WorkflowFacts>
    </div>
  )
}

export type WorkflowSourceValue = {
  link: string
  template: WorkflowImportPreview
}

/**
 * Picks the CawCut template a Workflow template is imported from: its share
 * image (the QR code is read in the browser) or its link. Reports the
 * template VN has under it, or null while there is none.
 */
export function WorkflowSource({
  value,
  onChange,
  onPendingChange,
  error: submitError,
  isDisabled,
}: {
  value: WorkflowSourceValue | null
  onChange: (value: WorkflowSourceValue | null) => void
  onPendingChange: (pending: boolean) => void
  /** A failed import, shown in place of the lookup's own errors. */
  error?: string
  isDisabled: boolean
}) {
  const tr = useT()
  const [link, setLink] = useState('')
  const [looking, setLooking] = useState(false)
  const [decoding, setDecoding] = useState(false)
  const [error, setError] = useState('')
  const [existingId, setExistingId] = useState<number | null>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const working = isDisabled || looking || decoding

  function setPending(next: boolean) {
    setLooking(next)
    onPendingChange(next)
  }

  async function lookUp(text: string) {
    const trimmed = text.trim()
    request.current?.abort()
    setError('')
    setExistingId(null)
    onChange(null)
    if (!trimmed) return
    // A store QR code names its store; only CawCut codes have no host.
    if (/^vn:\/\/template\?/i.test(trimmed) && /[?&]host=/i.test(trimmed)) {
      setError(tr('admin.workflowSource.errors.otherStore'))
      return
    }
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    try {
      const template = await previewWorkflowImport(trimmed, controller.signal)
      if (controller.signal.aborted) return
      if (template.already_imported) {
        setError(tr('admin.workflowSource.alreadyImported'))
        setExistingId(template.template_id)
        return
      }
      onChange({ link: trimmed, template })
    } catch (cause) {
      if (!controller.signal.aborted) setError(workflowErrorMessage(tr, cause))
    } finally {
      if (!controller.signal.aborted) setPending(false)
    }
  }

  async function readImage(file: File) {
    if (!file.type.startsWith('image/')) {
      setError(tr('admin.workflowSource.errors.notAnImage'))
      return
    }
    setError('')
    setDecoding(true)
    onPendingChange(true)
    try {
      const text = await decodeQrImage(file)
      if (!text) {
        setError(tr('admin.workflowSource.errors.noQrCode'))
        return
      }
      setLink(text)
      await lookUp(text)
    } catch {
      setError(tr('admin.workflowSource.errors.noQrCode'))
    } finally {
      setDecoding(false)
      onPendingChange(false)
    }
  }

  function clear() {
    request.current?.abort()
    setLink('')
    setError('')
    setExistingId(null)
    onChange(null)
  }

  const shownError = submitError || error
  return (
    <div className="category-property-group workflow-source">
      <FieldLabel
        id="workflow-source-label"
        isStatic
        isRequired
        description={tr('admin.workflowSource.help')}
      >
        {tr('admin.workflowSource.title')}
      </FieldLabel>
      {value ? (
        <div className="workflow-source-card">
          {value.template.cover_url && (
            <Image
              className="workflow-import-cover"
              src={value.template.cover_url}
              alt=""
            />
          )}
          <div className="workflow-source-card-body">
            <p className="content-image-filename">{value.template.title}</p>
            <p className="template-file-hint">uuid {value.template.uuid}</p>
            <div className="content-image-actions">
              <ButtonInline isDisabled={isDisabled} onPress={clear}>
                {tr('admin.sampleMetadataImport.change')}
              </ButtonInline>
            </div>
          </div>
        </div>
      ) : (
        <>
          <DropZone
            className="admin-upload-dropzone"
            aria-labelledby="workflow-source-label"
            isDisabled={working}
            onDrop={async (event) => {
              const files = event.items.filter((item) => item.kind === 'file')
              if (files.length !== 1) {
                setError(tr('admin.workflowSource.errors.notAnImage'))
                return
              }
              await readImage(await files[0].getFile())
            }}
          >
            <UploadPrompt
              subject={tr('admin.workflowSource.qrImage')}
              description={tr('admin.workflowSource.qrImageHelp')}
              acceptedFileTypes={IMAGE_TYPES}
              isDisabled={working}
              reading={decoding}
              browseLabel={tr('admin.workflowSource.chooseImage')}
              onSelect={(files) => {
                const file = files?.item(0)
                if (file) void readImage(file)
              }}
            />
          </DropZone>
          <div className="workflow-source-link">
            <TextField
              className="admin-field"
              value={link}
              onChange={(text) => {
                setLink(text)
                setError('')
                setExistingId(null)
              }}
              isDisabled={isDisabled}
            >
              <Label>{tr('admin.workflowSource.link')}</Label>
              <Input
                placeholder="VN://template?uuid=…"
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void lookUp(link)
                  }
                }}
              />
            </TextField>
            <ButtonInline
              isDisabled={working || !link.trim()}
              onPress={() => void lookUp(link)}
            >
              {tr('admin.workflowSource.lookUp')}
            </ButtonInline>
          </div>
        </>
      )}
      {looking && (
        <p className="template-file-hint" role="status">
          <LoadingDots />
        </p>
      )}
      {shownError && (
        <p className="template-file-error" role="alert">
          {shownError}
          {existingId !== null && !submitError && (
            <>
              {' '}
              <Link href={`/admin/templates/${existingId}/edit`}>
                {tr('admin.workflowSource.openTemplate')}
              </Link>
            </>
          )}
        </p>
      )}
      {value && (
        <WorkflowFacts
          price={value.template.price}
          inputs={value.template.inputs}
          outputs={value.template.outputs}
          usedAiKits={value.template.used_ai_kits}
          workflowId={value.template.public_workflow_id}
        />
      )}
    </div>
  )
}
