import { useSynchronizedDraft } from '../../hooks/useSynchronizedDraft'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { inlineErrorMessage } from '../../../../api/networkError'
import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../../../components/Button'
import { AdminModal } from '../../components/AdminModal'
import { DeletePanelCard } from '../../components/DeletePanelCard'
import { adminApi, json } from '../../api/client'
import type { AdminBanner } from '../../api/content'
import { ContentTextField, ContentSwitch } from '../content/ContentFields'
import {
  ContentImageField,
  imageDraft,
  useImageUploads,
} from '../content/ContentImageField'
import { BannerTargetPicker } from './BannerTargetPicker'

export function BannerPanel({
  banner,
  onSaved,
  onClose,
}: {
  banner?: AdminBanner
  onSaved: () => Promise<void>
  onClose: () => void
}) {
  const tr = useT()

  const [title, setTitle] = useState(banner?.title ?? '')
  const [description, setDescription] = useState(banner?.description ?? '')
  const [buttonText, setButtonText] = useState(banner?.button_text ?? '')
  const [visible, setVisible] = useSynchronizedDraft(banner?.visible ?? true)
  const [image, setImage] = useState(
    imageDraft(banner?.image_file_id, banner?.image_url)
  )
  const [targetType, setTargetType] = useState<'collection' | 'template'>(
    banner?.target_type ?? 'collection'
  )
  const [targetId, setTargetId] = useState<number | null>(
    banner?.target_id ?? null
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const uploads = useImageUploads()
  const locked = useRef(false)
  const dirty =
    !banner ||
    title.trim() !== banner.title ||
    description.trim() !== banner.description ||
    buttonText.trim() !== banner.button_text ||
    visible !== banner.visible ||
    targetId !== banner.target_id ||
    targetType !== banner.target_type ||
    !!image.file ||
    image.id !== banner.image_file_id
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (locked.current || busy || reading || !dirty) return
    if (!title.trim() || !targetId || (!image.id && !image.file)) {
      setError(tr('admin.bannerPanel.titleImageAndTargetAreRequired'))
      return
    }
    locked.current = true
    setBusy(true)
    setError('')
    try {
      const imageId = await uploads.resolve('image', image)
      await adminApi(
        banner ? `/banners/${banner.id}` : '/banners',
        json(banner ? 'PATCH' : 'POST', {
          title: title.trim(),
          description: description.trim(),
          button_text: buttonText.trim(),
          visible,
          image_file_id: imageId,
          target_type: targetType,
          target_id: targetId,
        })
      )
    } catch (cause) {
      setError(inlineErrorMessage(cause))
      setBusy(false)
      locked.current = false
      return
    }
    try {
      await onSaved()
    } finally {
      onClose()
    }
  }
  return (
    <AdminModal
      title={
        banner
          ? tr('admin.bannerPanel.editBanner')
          : tr('admin.bannerPanel.addBanner')
      }
      size="side"
      busy={busy || reading}
      onClose={onClose}
      onSubmit={submit}
      footer={
        dirty ? (
          <>
            <Button
              tone="neutral"
              isDisabled={busy || reading}
              onPress={onClose}
            >
              {tr('common.actions.cancel')}
            </Button>
            <Button
              type="submit"
              isDisabled={
                busy ||
                reading ||
                !title.trim() ||
                !targetId ||
                (!image.file && !image.id)
              }
              isPending={busy}
            >
              {banner
                ? tr('admin.bannerPanel.applyChanges')
                : tr('common.actions.add')}
            </Button>
          </>
        ) : null
      }
    >
      {error && <ErrorToast error={error} />}
      <section className="category-panel-section">
        <h3>{tr('admin.bannerPanel.properties')}</h3>
        <div className="content-panel-fields">
          <ContentTextField
            label={tr('common.fields.title')}
            value={title}
            onChange={setTitle}
            maxLength={128}
            required
            disabled={busy}
          />
          <ContentTextField
            label={tr('common.fields.description')}
            value={description}
            onChange={setDescription}
            maxLength={512}
            multiline
            disabled={busy}
          />
          <ContentTextField
            label={tr('admin.bannerPanel.buttonText')}
            value={buttonText}
            onChange={setButtonText}
            maxLength={64}
            disabled={busy}
          />
          <ContentSwitch
            label={tr('admin.bulkContentActions.publish')}
            value={visible}
            onChange={setVisible}
            disabled={busy}
          />
          <BannerTargetPicker
            type={targetType}
            id={targetId}
            onTypeChange={(value) => {
              setTargetType(value)
              setTargetId(null)
            }}
            onChange={setTargetId}
            disabled={busy}
          />
        </div>
      </section>
      <section className="category-panel-section">
        <h3>{tr('admin.bannerPanel.files')}</h3>

        <ContentImageField
          label={tr('admin.bannerPanel.bannerImage')}
          value={image}
          onChange={setImage}
          busy={busy || reading}
          onReadingChange={setReading}
          maxBytes={uploads.maxBytes}
          progress={busy ? uploads.progress.image : undefined}
        />
      </section>
      {banner && (
        <DeletePanelCard
          kind="banner"
          isDisabled={busy || reading}
          onPendingChange={setBusy}
          onDelete={() =>
            adminApi(`/banners/${banner.id}`, { method: 'DELETE' })
          }
          onDeleted={async () => {
            try {
              await onSaved()
            } finally {
              onClose()
            }
          }}
        />
      )}
    </AdminModal>
  )
}
