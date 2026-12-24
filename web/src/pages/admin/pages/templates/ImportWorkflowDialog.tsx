import { useEffect, useRef, useState, type FormEvent } from 'react'
import { DropZone, Input, Label } from 'react-aria-components'
import { useT } from '../../../../i18n/runtime'
import { AdminModal } from '../../components/AdminModal'
import { UploadPrompt } from '../../components/UploadPrompt'
import { Button as AdminButton } from '../../../../components/Button'
import { ButtonInline } from '../../../../components/ButtonInline'
import { TextField } from '../../../../components/TextField'
import { InputTag } from '../../../../components/InputTag'
import { LoadingDots } from '../../../../components/LoadingDots'
import { Image } from '../../../../components/Image'
import { NetworkRequestError } from '../../../../api/networkError'
import type { Template } from '../../api/client'
import {
  importWorkflow,
  previewWorkflowImport,
  type WorkflowCounts,
  type WorkflowImportPreview,
} from '../../api/workflow'
import { CategorySelect } from './CategorySelect'
import { decodeQrImage } from './decodeQrImage'
import '../categories/categories.css'
import './template-upload.css'
import './workflow.css'

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

type ApiError = Error & { status?: number; code?: string }

export function ImportWorkflowDialog({
  onClose,
  onImported,
  initialTags = [],
}: {
  onClose: () => void
  onImported: (template: Template) => Promise<void>
  initialTags?: string[]
}) {
  const tr = useT()
  const [link, setLink] = useState('')
  const [preview, setPreview] = useState<WorkflowImportPreview | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [decoding, setDecoding] = useState(false)
  const [error, setError] = useState('')
  const [categoryId, setCategoryId] = useState('none')
  const [tags, setTags] = useState<string[]>(initialTags)
  const [busy, setBusy] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function message(cause: unknown) {
    const failure = cause as ApiError
    if (cause instanceof NetworkRequestError) return failure.message
    switch (failure?.code) {
      case 'invalid_link':
        return tr('admin.importWorkflowDialog.errors.invalidLink')
      case 'unsupported_template_type':
        return tr('admin.importWorkflowDialog.errors.notWorkflow')
      case 'source_not_found':
        return tr('admin.importWorkflowDialog.errors.notFound')
      case 'source_unavailable':
        return tr('admin.importWorkflowDialog.errors.unavailable')
      case 'template_exists':
        return tr('admin.importWorkflowDialog.alreadyImported')
      default:
        return failure instanceof Error
          ? failure.message
          : tr('common.error.somethingWentWrongPleaseTryAgain')
    }
  }

  async function lookUp(value: string) {
    const trimmed = value.trim()
    request.current?.abort()
    setPreview(null)
    setError('')
    if (!trimmed) return
    // A store QR code names its store; only CawCut codes have no host.
    if (/^vn:\/\/template\?/i.test(trimmed) && /[?&]host=/i.test(trimmed)) {
      setError(tr('admin.importWorkflowDialog.errors.otherStore'))
      return
    }
    const controller = new AbortController()
    request.current = controller
    setPreviewing(true)
    try {
      const result = await previewWorkflowImport(trimmed, controller.signal)
      if (!controller.signal.aborted) setPreview(result)
    } catch (cause) {
      if (!controller.signal.aborted) setError(message(cause))
    } finally {
      if (!controller.signal.aborted) setPreviewing(false)
    }
  }

  async function readImage(file: File) {
    if (!file.type.startsWith('image/')) {
      setError(tr('admin.importWorkflowDialog.errors.notAnImage'))
      return
    }
    setError('')
    setDecoding(true)
    try {
      const value = await decodeQrImage(file)
      if (!value) {
        setError(tr('admin.importWorkflowDialog.errors.noQrCode'))
        return
      }
      setLink(value)
      await lookUp(value)
    } catch {
      setError(tr('admin.importWorkflowDialog.errors.noQrCode'))
    } finally {
      setDecoding(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!preview || preview.already_imported || busy) return
    setBusy(true)
    setError('')
    let created: Template
    try {
      created = await importWorkflow({
        link: link.trim(),
        category_id: categoryId === 'none' ? null : Number(categoryId),
        ...(tags.length ? { tags } : {}),
      })
    } catch (cause) {
      setError(message(cause))
      if ((cause as ApiError).code === 'template_exists')
        setPreview((current) =>
          current ? { ...current, already_imported: true } : current
        )
      setBusy(false)
      return
    }
    try {
      await onImported(created)
    } catch {
      // The template exists; a failed refresh is reported elsewhere.
    } finally {
      onClose()
    }
  }

  const working = busy || previewing || decoding
  const counts = (value: WorkflowCounts) =>
    tr('admin.importWorkflowDialog.counts', {
      text: value.text_count,
      image: value.image_count,
      video: value.video_count,
    })
  return (
    <AdminModal
      title={tr('admin.importWorkflowDialog.title')}
      size="medium"
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <AdminButton tone="neutral" isDisabled={busy} onPress={onClose}>
            {tr('common.actions.cancel')}
          </AdminButton>
          <AdminButton
            type="submit"
            isDisabled={working || !preview || preview.already_imported}
            isPending={busy}
          >
            {tr('admin.importWorkflowDialog.import')}
          </AdminButton>
        </>
      }
    >
      <p className="category-property-hint">
        {tr('admin.importWorkflowDialog.description')}
      </p>
      <div className="category-property-group">
        <TextField
          className="admin-field category-property-row"
          value={link}
          onChange={(value) => {
            setLink(value)
            setPreview(null)
            setError('')
          }}
          isDisabled={busy}
        >
          <Label>{tr('admin.importWorkflowDialog.link')}</Label>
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
        <div className="workflow-import-actions">
          <ButtonInline
            isDisabled={working || !link.trim()}
            onPress={() => void lookUp(link)}
          >
            {tr('admin.importWorkflowDialog.lookUp')}
          </ButtonInline>
        </div>
        <DropZone
          className="admin-upload-dropzone"
          aria-label={tr('admin.importWorkflowDialog.qrImage')}
          isDisabled={working}
          onDrop={async (event) => {
            const files = event.items.filter((item) => item.kind === 'file')
            if (files.length !== 1) {
              setError(tr('admin.importWorkflowDialog.errors.notAnImage'))
              return
            }
            await readImage(await files[0].getFile())
          }}
        >
          <UploadPrompt
            subject={tr('admin.importWorkflowDialog.qrImage')}
            description={tr('admin.importWorkflowDialog.qrImageHelp')}
            acceptedFileTypes={IMAGE_TYPES}
            isDisabled={working}
            reading={decoding}
            browseLabel={tr('admin.importWorkflowDialog.chooseImage')}
            onSelect={(files) => {
              const file = files?.item(0)
              if (file) void readImage(file)
            }}
          />
        </DropZone>
      </div>
      {previewing && (
        <p className="category-property-hint" role="status">
          <LoadingDots />
        </p>
      )}
      {error && (
        <p className="template-file-error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <section
          className="workflow-import-preview"
          aria-label={tr('admin.importWorkflowDialog.preview')}
        >
          <div className="workflow-import-summary">
            {preview.cover_url && (
              <Image
                className="workflow-import-cover"
                src={preview.cover_url}
                alt=""
              />
            )}
            <div>
              <h3>{preview.title}</h3>
              {preview.description && <p>{preview.description}</p>}
            </div>
          </div>
          <dl className="workflow-import-facts">
            <dt>{tr('admin.importWorkflowDialog.price')}</dt>
            <dd>
              {preview.price > 0
                ? tr('admin.importWorkflowDialog.credits', {
                    count: preview.price,
                  })
                : tr('admin.importWorkflowDialog.free')}
            </dd>
            <dt>{tr('admin.importWorkflowDialog.inputs')}</dt>
            <dd>{counts(preview.inputs)}</dd>
            <dt>{tr('admin.importWorkflowDialog.outputs')}</dt>
            <dd>{counts(preview.outputs)}</dd>
            {preview.used_ai_kits.length > 0 && (
              <>
                <dt>{tr('admin.importWorkflowDialog.aiModels')}</dt>
                <dd>
                  {preview.used_ai_kits
                    .map((kit) => kit.model_name || kit.model_id)
                    .join(', ')}
                </dd>
              </>
            )}
            <dt>{tr('admin.importWorkflowDialog.workflowId')}</dt>
            <dd>
              <code>{preview.public_workflow_id}</code>
            </dd>
          </dl>
          {preview.already_imported ? (
            <p className="template-file-error" role="alert">
              {tr('admin.importWorkflowDialog.alreadyImported')}
            </p>
          ) : (
            <div className="category-property-group">
              <CategorySelect
                value={categoryId}
                onChange={setCategoryId}
                isDisabled={busy}
                creationType={7}
              />
              <InputTag value={tags} onChange={setTags} isDisabled={busy} />
              <p className="category-property-hint">
                {tr('admin.importWorkflowDialog.importedUnlisted')}
              </p>
            </div>
          )}
        </section>
      )}
    </AdminModal>
  )
}
