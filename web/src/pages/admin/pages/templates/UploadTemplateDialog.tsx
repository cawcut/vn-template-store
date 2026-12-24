import { ButtonInline } from '../../../../components/ButtonInline'
import { LoadingDots } from '../../../../components/LoadingDots'
import { translate as tr, useT, useRichT } from '../../../../i18n/runtime'
import { useUploadLimits } from './useUploadLimits'
import { Select } from '../../../../components/Select'
import { useTemplateUploads } from './useTemplateUploads'
import { FieldLabel } from '../../../../components/FieldLabel'
import { TextField } from '../../../../components/TextField'
import { InputError } from '../../../../components/InputError'
import {
  TemplateMetadataFields,
  metadataPayload,
  type TemplateMetadata,
} from './TemplateMetadataFields'
import { usePreviewDuration } from './usePreviewDuration'
import { Button as AdminButton } from '../../../../components/Button'
import '../categories/categories.css'
import { InputTag } from '../../../../components/InputTag'
import { useRef, useState, type FormEvent } from 'react'
import { Input, Label, TextArea, Switch } from 'react-aria-components'
import { CategorySelect } from './CategorySelect'
import { AdminModal } from '../../components/AdminModal'
import { adminApi, json } from '../../api/client'
import { TemplateFilePicker } from './TemplateFilePicker'
import { importWorkflow } from '../../api/workflow'
import {
  WorkflowSource,
  workflowErrorMessage,
  type WorkflowSourceValue,
} from './WorkflowFields'
import {
  isPhotoVntFileName,
  type TemplateFileKind,
  vntBaseName,
} from './templateFiles'

export function UploadTemplateDialog({
  open,
  onClose,
  onCreated,
  initialTags = [],
}: {
  initialTags?: string[]
  open: boolean
  onClose: () => void
  onCreated: () => Promise<void>
}) {
  const tr = useT()
  const richT = useRichT()
  const addButtonRef = useRef<HTMLButtonElement>(null)

  const { maxBytes } = useUploadLimits()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [tags, setTags] = useState<string[]>(initialTags)
  const [categoryId, setCategoryId] = useState('none')
  const [published, setPublished] = useState(true)
  const uploads = useTemplateUploads()
  const { files, progress, errors } = uploads
  const [creationType, setCreationType] = useState('3')
  const isWorkflow = creationType === '7'
  const required: TemplateFileKind[] = ['vnt', 'cover']
  // A Workflow template comes whole from CawCut: no files are uploaded.
  const [source, setSource] = useState<WorkflowSourceValue | null>(null)
  const [sourcePending, setSourcePending] = useState(false)
  const [importError, setImportError] = useState('')
  const [metadata, setMetadata] = useState<TemplateMetadata>({
    duration: '',
    clips: '',
  })
  const metadataPriority = useRef({ duration: 0, clips: 0 })
  const { status: durationStatus, isReading: durationReading } =
    usePreviewDuration(files.preview, (duration) => {
      if (metadataPriority.current.duration < 2) {
        metadataPriority.current.duration = 1
        setMetadata((previous) => ({ ...previous, duration }))
      }
    })
  const readingDuration =
    metadataPriority.current.duration < 2 && durationReading
  const [pending, setPending] = useState(false)
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const canSubmit = isWorkflow
    ? !!source && !!title.trim() && !sourcePending
    : uploads.ready &&
      required.every((kind) => !!files[kind]) &&
      !!title.trim() &&
      !pending &&
      !readingDuration &&
      !!maxBytes
  const vntUploadKind = (type: string) => (type === '4' ? 'graphic_vnt' : 'vnt')
  function changeFile(kind: TemplateFileKind, file: File | null) {
    if (locked.current) return
    if (kind === 'preview' && metadataPriority.current.duration < 2) {
      metadataPriority.current.duration = 0
      setMetadata((previous) => ({ ...previous, duration: '' }))
    }
    if (kind !== 'vnt') {
      uploads.setFile(kind, file)
      return
    }
    // A .flow file is always a photo VNT.
    const type = file && isPhotoVntFileName(file.name) ? '4' : creationType
    if (type !== creationType) setType(type)
    uploads.setFile('vnt', file, vntUploadKind(type))
    if (file)
      setTitle((previous) =>
        previous.trim() ? previous : vntBaseName(file.name).slice(0, 128)
      )
  }
  // A photo VNT has no preview video.
  function setType(type: string) {
    setCreationType(type)
    if (type === '4') changeFile('preview', null)
  }
  // The chosen VNT uploads again as the new kind; a .flow file cannot be a
  // video VNT, so it is dropped.
  function changeType(type: string) {
    setType(type)
    if (type === '7') {
      uploads.reset()
      return
    }
    const vnt = files.vnt
    if (!vnt) return
    if ((type === '4') !== isPhotoVntFileName(vnt.name))
      uploads.setFile('vnt', null)
    else uploads.setFile('vnt', vnt, vntUploadKind(type))
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (locked.current || !canSubmit) return
    if (isWorkflow) {
      await submitWorkflow()
      return
    }
    const ids = uploads.getIds()
    if (!ids || !required.every((kind) => ids[kind])) return
    locked.current = true
    setBusy(true)
    try {
      await adminApi(
        '/templates',
        json('POST', {
          title: title.trim(),
          status: published ? 'listed' : 'unlisted',
          description,
          tags,
          ...metadataPayload(metadata),
          category_id: categoryId === 'none' ? null : Number(categoryId),
          vnt_file_id: ids.vnt,
          ...(ids.cover && { cover_file_id: ids.cover }),
          ...(ids.preview && { preview_file_id: ids.preview }),
        })
      )
    } catch {
      setBusy(false)
      locked.current = false
      return
    }
    await finish()
  }
  async function finish() {
    // Creation succeeded. A refresh failure must not lead to a duplicate template.
    try {
      await onCreated()
    } catch {
      // API failures are already reported by the shared request layer.
    } finally {
      onClose()
    }
  }
  async function submitWorkflow() {
    if (!source) return
    locked.current = true
    setBusy(true)
    setImportError('')
    try {
      await importWorkflow({
        link: source.link,
        title: title.trim(),
        description,
        tags,
        status: published ? 'listed' : 'unlisted',
        category_id: categoryId === 'none' ? null : Number(categoryId),
      })
    } catch (cause) {
      setImportError(workflowErrorMessage(tr, cause))
      setBusy(false)
      locked.current = false
      return
    }
    await finish()
  }
  // VN's title and description fill the fields while they are empty or
  // still hold what the previous template filled in.
  function changeSource(next: WorkflowSourceValue | null) {
    setImportError('')
    const previous = source?.template
    setSource(next)
    if (!next) return
    setTitle((current) =>
      !current.trim() || current === previous?.title
        ? next.template.title.slice(0, 128)
        : current
    )
    setDescription((current) =>
      !current.trim() || current === previous?.description
        ? next.template.description.slice(0, 512)
        : current
    )
  }
  const dirty = Boolean(
    source ||
      metadata.duration ||
      metadata.clips ||
      title.trim() ||
      description ||
      JSON.stringify(tags) !== JSON.stringify(initialTags) ||
      categoryId !== 'none' ||
      !published ||
      creationType !== '3' ||
      Object.values(files).some(Boolean)
  )
  return (
    <AdminModal
      title={tr('admin.uploadTemplateDialog.addTemplate')}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      size="side"
      isOpen={open}
      footer={
        dirty ? (
          <>
            <AdminButton tone="neutral" isDisabled={busy} onPress={onClose}>
              {tr('common.actions.cancel')}{' '}
            </AdminButton>
            <AdminButton
              ref={addButtonRef}
              type="submit"
              isDisabled={busy || !canSubmit}
              isPending={busy}
            >
              {tr('common.actions.add')}{' '}
            </AdminButton>
          </>
        ) : null
      }
    >
      <section
        className="category-panel-section"
        aria-labelledby="upload-properties-title"
      >
        <h3 id="upload-properties-title">
          {tr('admin.uploadTemplateDialog.properties')}
        </h3>
        <div className="category-property-group template-category-property">
          <Select
            label={tr('admin.uploadTemplateDialog.templateType')}
            isRequired
            selectedKey={creationType}
            isDisabled={busy}
            options={[
              { id: '3', label: tr('admin.uploadTemplateDialog.video') },
              { id: '4', label: tr('admin.uploadTemplateDialog.photo') },
              { id: '7', label: tr('admin.uploadTemplateDialog.workflow') },
            ]}
            onSelectionChange={changeType}
          />
        </div>
        {isWorkflow && (
          <WorkflowSource
            value={source}
            onChange={changeSource}
            onPendingChange={setSourcePending}
            error={importError}
            isDisabled={busy}
          />
        )}
        <div className="category-property-group">
          <TextField
            className="admin-field category-property-row"
            isRequired
            validate={(value) =>
              !value.trim()
                ? tr('admin.uploadTemplateDialog.templateNameIsRequired')
                : null
            }
            value={title}
            onChange={setTitle}
            isDisabled={busy || (isWorkflow && !source)}
          >
            <Label>{tr('common.fields.title')}</Label>
            <Input maxLength={128} />
            <InputError
              label={tr('admin.uploadTemplateDialog.templateName')}
              maxLength={128}
            />
          </TextField>
          <TextField
            className="admin-field category-property-row"
            value={description}
            onChange={setDescription}
            isDisabled={busy || (isWorkflow && !source)}
          >
            <Label>{tr('common.fields.description')}</Label>
            <TextArea rows={3} maxLength={512} />
            <InputError
              label={tr('common.fields.description')}
              maxLength={512}
            />
          </TextField>
          <InputTag value={tags} onChange={setTags} isDisabled={busy} />
        </div>
        <div className="category-property-group template-category-property">
          <CategorySelect
            value={categoryId}
            onChange={setCategoryId}
            isDisabled={busy}
            creationType={Number(creationType)}
          />
        </div>
        {!isWorkflow && (
          <TemplateMetadataFields
            hideDuration={creationType === '4'}
            value={metadata}
            isDisabled={busy}
            onChange={(patch) => {
              for (const field of ['duration', 'clips'] as const) {
                if (patch[field] !== undefined)
                  metadataPriority.current[field] = 3
              }
              setMetadata((previous) => ({ ...previous, ...patch }))
            }}
          />
        )}
        {metadataPriority.current.duration < 2 &&
          (durationStatus || readingDuration) && (
            <p className="category-property-hint" role="status">
              {readingDuration ? <LoadingDots /> : durationStatus}
            </p>
          )}
        <div className="category-property-row">
          <FieldLabel
            id="upload-publish-label"
            isStatic
            description={tr('admin.uploadTemplateDialog.publishHelp')}
          >
            {tr('admin.templatesPage.publish')}
          </FieldLabel>
          <Switch
            className="category-switch category-property-value"
            aria-labelledby="upload-publish-label"
            isSelected={published}
            onChange={setPublished}
            isDisabled={busy}
          >
            <span className="category-switch-track">
              <span />
            </span>
          </Switch>
        </div>
      </section>
      {!isWorkflow && (
        <section
          className="category-panel-section"
          aria-labelledby="upload-files-title"
        >
          <h3 id="upload-files-title">
            <FieldLabel
              fontSize="inherit"
              color="inherit"
              isStatic
              interactiveDescription
              description={richT('admin.uploadTemplateDialog.filesUploadHelp', {
                add: () => (
                  <ButtonInline
                    isDisabled={busy || !canSubmit}
                    onPress={() => addButtonRef.current?.click()}
                  >
                    {tr('common.actions.add')}
                  </ButtonInline>
                ),
              })}
            >
              {tr('admin.uploadTemplateDialog.files')}
            </FieldLabel>
          </h3>

          <TemplateFilePicker
            isPhoto={creationType === '4'}
            maxBytes={maxBytes}
            files={files}
            onChange={changeFile}
            busy={busy}
            progress={progress}
            errors={errors}
            onPendingChange={setPending}
            required={required}
            kinds={creationType === '4' ? ['vnt', 'cover'] : undefined}
          />
        </section>
      )}
    </AdminModal>
  )
}
