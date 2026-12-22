import { Image } from '../../../../components/Image'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { useEffect, useState } from 'react'
import { contentSeo } from '../../../../../../src/content-seo'
import { useT } from '../../../../i18n/runtime'
import { adminApi, type Settings } from '../../api/client'
import { SettingsRow, SettingsSection } from '../../components/SettingsForm'
import type { Presentation } from './presentationApi'

type Store = { name: string; description: string; logo: string }
export function ContentSearchPreview({
  name,
  description = '',
  image = '',
  file,
  store,
}: {
  name: string
  description?: string
  image?: string
  file?: File | null
  store?: Store
}) {
  const tr = useT()
  const [identity, setIdentity] = useState<Store>()
  const [error, setError] = useState(false)
  const [localImage, setLocalImage] = useState('')
  useEffect(() => {
    if (!file) {
      setLocalImage('')
      return
    }
    const url = URL.createObjectURL(file)
    setLocalImage(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  useEffect(() => {
    if (store) return
    const controller = new AbortController()
    void Promise.all([
      adminApi<Settings>('/settings', { signal: controller.signal }),
      adminApi<Presentation>('/presentation', { signal: controller.signal }),
    ])
      .then(([settings, presentation]) => {
        if (!controller.signal.aborted)
          setIdentity({
            name: settings.store_name,
            description: presentation.description,
            logo: presentation.logo ?? '',
          })
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [store])
  const current = store ?? identity
  const meta =
    current &&
    contentSeo({
      name,
      description,
      image: localImage || image,
      storeName: current.name,
      storeDescription: current.description,
      storeLogo: current.logo,
    })
  return (
    <SettingsSection title={tr('admin.settings.searchPreview')} hideHeading>
      <SettingsRow
        multiline
        label={tr('admin.settings.searchPreview')}
        description={tr('admin.seo.contentPreviewHelp')}
      >
        {meta ? (
          <article
            className="settings-search-preview"
            aria-label={tr('admin.settings.searchPreview')}
          >
            <div className="settings-search-preview-heading">
              {meta.image && (
                <span className="settings-identity-image">
                  <Image src={meta.image} alt="" />
                </span>
              )}
              <strong>{meta.title}</strong>
            </div>
            <p>{meta.description}</p>
          </article>
        ) : (
          <div role="status">
            {error ? (
              tr('admin.seo.contentPreviewUnavailable')
            ) : (
              <LoadingSkeleton rows={3} />
            )}
          </div>
        )}
      </SettingsRow>
    </SettingsSection>
  )
}
