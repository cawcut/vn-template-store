import { FieldLabel } from '../../../../components/FieldLabel'
import { useSynchronizedDraft } from '../../hooks/useSynchronizedDraft'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { TableSwitch } from '../../components/TableSwitch'
import { KeywordField } from '../content/KeywordField'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { inlineErrorMessage } from '../../../../api/networkError'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../../../components/Button'
import { AdminModal } from '../../components/AdminModal'
import { DeletePanelCard } from '../../components/DeletePanelCard'
import { adminApi, json } from '../../api/client'
import type { AdminCollection } from '../../api/content'
import { ContentTextField, ContentSwitch } from '../content/ContentFields'
import {
  ContentImageField,
  imageDraft,
  useImageUploads,
} from '../content/ContentImageField'

export function CollectionPanel({
  collection,
  onSaved,
  onHotChange,
  onHotPendingChange,
  onClose,
}: {
  collection?: AdminCollection
  onHotPendingChange: (key: string, pending: boolean, action: boolean) => void
  onHotChange: (id: number, value: boolean) => Promise<void>
  onSaved: () => Promise<void>
  onClose: () => void
}) {
  const tr = useT()

  const [name, setName] = useState(collection?.name ?? '')
  const [keyword, setKeyword] = useState(collection?.keyword ?? '')
  const [longDescription, setLongDescription] = useState(
    collection?.long_description ?? ''
  )
  const [description, setDescription] = useState(collection?.description ?? '')
  const [visible, setVisible] = useSynchronizedDraft(
    collection?.visible ?? true
  )
  const [featured, setFeatured] = useState(collection?.featured ?? false)
  const [savedFeatured, setSavedFeatured] = useState(
    collection?.featured ?? false
  )
  const [hotBusy, setHotBusy] = useState(false)
  useEffect(() => {
    if (!collection) return
    setFeatured(collection.featured)
    setSavedFeatured(collection.featured)
  }, [collection?.featured])
  const initialCoverId = collection?.cover_file_id ?? null
  const initialBannerId = collection?.banner_file_id ?? null
  const [cover, setCover] = useState(
    imageDraft(initialCoverId, collection?.cover_url ?? '')
  )
  const [banner, setBanner] = useState(
    imageDraft(initialBannerId, collection?.banner_url ?? '')
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [nameError, setNameError] = useState('')
  const [readingFields, setReadingFields] = useState({
    cover: false,
    banner: false,
  })
  const reading = readingFields.cover || readingFields.banner
  const locked = useRef(false)
  const uploads = useImageUploads()
  const dirty = collection
    ? name.trim() !== collection.name ||
      keyword.trim() !== collection.keyword ||
      description.trim() !== collection.description ||
      longDescription.trim() !== (collection.long_description ?? '') ||
      visible !== collection.visible ||
      featured !== savedFeatured ||
      !!cover.file ||
      cover.id !== initialCoverId ||
      !!banner.file ||
      banner.id !== initialBannerId
    : Boolean(
        name.trim() ||
          keyword.trim() ||
          description.trim() ||
          longDescription.trim() ||
          !visible ||
          featured ||
          cover.file ||
          banner.file
      )
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (locked.current || busy || hotBusy || reading || !dirty) return
    if (!name.trim() || !keyword.trim() || keyword.includes(',')) {
      setError(
        tr(
          'admin.collectionPanel.nameAndKeywordAreRequiredTheKeywordCannotContainAComma'
        )
      )
      return
    }
    locked.current = true
    setBusy(true)
    setError('')
    setNameError('')
    try {
      const coverId = await uploads.resolve('cover', cover)
      const bannerId = await uploads.resolve('banner', banner)
      await adminApi(
        collection ? `/collections/${collection.id}` : '/collections',
        json(collection ? 'PATCH' : 'POST', {
          name: name.trim(),
          keyword: keyword.trim(),
          description: description.trim(),
          long_description: longDescription.trim(),
          visible,
          ...(collection ? {} : { featured }),
          cover_file_id: coverId,
          banner_file_id: bannerId,
        })
      )
    } catch (cause) {
      if (
        cause instanceof Error &&
        'code' in cause &&
        cause.code === 'duplicate_collection'
      )
        setNameError(cause.message)
      else setError(inlineErrorMessage(cause))
      setBusy(false)
      locked.current = false
      return
    }
    try {
      await onSaved()
    } catch {
      // A successful write must not be repeated after a refresh failure.
    } finally {
      onClose()
    }
  }
  return (
    <AdminModal
      title={
        collection
          ? tr('admin.collectionPanel.editCollection')
          : tr('admin.collectionPanel.addCollection')
      }
      size="side"
      busy={busy || reading || hotBusy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        dirty ? (
          <>
            <Button
              type="submit"
              isDisabled={
                busy ||
                hotBusy ||
                !!!dirty ||
                reading ||
                !name.trim() ||
                !keyword.trim() ||
                ((!!cover.file || !!banner.file) && !uploads.maxBytes)
              }
              isPending={busy}
            >
              {collection
                ? tr('common.actions.saveChanges')
                : tr('common.actions.add')}
            </Button>
            <Button
              tone="neutral"
              isDisabled={busy || reading || hotBusy}
              onPress={onClose}
            >
              {tr('common.actions.cancel')}
            </Button>
          </>
        ) : null
      }
    >
      {error && <ErrorToast error={error} />}
      <section className="category-panel-section">
        <h3>{tr('admin.collectionPanel.properties')}</h3>
        <div className="content-panel-fields">
          <ContentTextField
            label={tr('common.fields.name')}
            value={name}
            onChange={(value) => {
              setName(value)
              setNameError('')
              setError('')
            }}
            errorMessage={nameError}
            maxLength={32}
            required
            disabled={busy}
          />
          <KeywordField
            value={keyword}
            onChange={(value) => {
              setKeyword(value)
              setError('')
            }}
            description={tr(
              'admin.collectionPanel.templatesBelongToThisCollectionWhenOneOfTheirTagsMatches'
            )}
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
            label={tr('admin.collectionPanel.longDescription')}
            value={longDescription}
            onChange={setLongDescription}
            maxLength={4096}
            multiline
            showCount
            disabled={busy}
          />
          <ContentSwitch
            label={tr('admin.bulkContentActions.publish')}
            description={tr('admin.collectionPanel.publishHelp')}
            value={visible}
            onChange={setVisible}
            disabled={busy}
          />
          {collection ? (
            <div className="category-property-row collection-hot-field">
              <FieldLabel
                isStatic
                description={tr('admin.collectionPanel.hotHelp')}
              >
                {tr('admin.collections.hot')}
              </FieldLabel>
              <TableSwitch
                aria-label={tr('admin.collections.hot')}
                onPendingChange={(pending, action) =>
                  onHotPendingChange(
                    `${collection.id}:featured:panel`,
                    pending,
                    action
                  )
                }
                isSelected={savedFeatured}
                isDisabled={busy || reading}
                onCommit={async (value) => {
                  setHotBusy(true)
                  try {
                    await onHotChange(collection.id, value)
                    setFeatured(value)
                    setSavedFeatured(value)
                  } finally {
                    setHotBusy(false)
                  }
                }}
                onError={() => {}}
              />
            </div>
          ) : (
            <ContentSwitch
              label={tr('admin.collections.hot')}
              description={tr('admin.collectionPanel.hotHelp')}
              value={featured}
              onChange={setFeatured}
              disabled={busy}
            />
          )}
        </div>
      </section>
      <section className="category-panel-section">
        <h3>{tr('admin.collectionPanel.files')}</h3>
        <div className="content-panel-fields">
          <ContentImageField
            label={tr('admin.collectionPanel.coverImage')}
            description={tr('admin.collectionPanel.coverImageDescription')}
            showUploadHelp={false}
            preview="wide"
            cropPreset="collection-banner"
            value={cover}
            onChange={setCover}
            busy={busy || reading || hotBusy}
            onReadingChange={(value) =>
              setReadingFields((previous) => ({ ...previous, cover: value }))
            }
            maxBytes={uploads.maxBytes}
            progress={busy ? uploads.progress.cover : undefined}
          />
          <ContentImageField
            label={tr('admin.collectionPanel.bannerImage')}
            description={tr('admin.collectionPanel.bannerImageDescription')}
            showUploadHelp={false}
            preview="wide"
            cropPreset="collection-detail-banner"
            value={banner}
            onChange={setBanner}
            busy={busy || reading || hotBusy}
            onReadingChange={(value) =>
              setReadingFields((previous) => ({ ...previous, banner: value }))
            }
            maxBytes={uploads.maxBytes}
            progress={busy ? uploads.progress.banner : undefined}
          />
        </div>
      </section>

      {collection && (
        <DeletePanelCard
          kind="collection"
          isDisabled={busy || reading || hotBusy}
          onPendingChange={setBusy}
          onDelete={() =>
            adminApi(`/collections/${collection.id}`, { method: 'DELETE' })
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
