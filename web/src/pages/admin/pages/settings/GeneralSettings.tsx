import { useMemo } from 'react'
import {
  useSettingsQuery,
  useSettingsUploadLimits,
  usePresentationQuery,
} from '../../query/settingsQueries'
import {
  useSaveSettings,
  useSavePresentation,
} from '../../query/settingsMutations'
import { useServerDraft } from '../../query/useServerDraft'
import { QueryFailure } from '../../query/QueryFailure'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { useT } from '../../../../i18n/runtime'

import { useState } from 'react'
import { Form } from 'react-aria-components'
import { SettingsField, SettingsSection } from '../../components/SettingsForm'
import { SettingsFormFooter } from './SettingsFormState'
import { LogoPicker } from '../seo/LogoPicker'
import { uploadFile } from '../../api/uploads'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import {
  StoreInformationFields,
  informationKeys,
  type StoreInformation,
} from './StoreInformationFields'
type General = StoreInformation & {
  name: string
  description: string
  logo: string
}
export function GeneralSettings() {
  const tr = useT()
  const settings = useSettingsQuery()
  const presentation = usePresentationQuery()
  const server = useMemo(
    () =>
      settings.data && presentation.data
        ? {
            name: settings.data.store_name,
            description: presentation.data.description,
            logo: presentation.data.logo ?? '',
            operator: presentation.data.operator ?? '',
            terms: presentation.data.terms ?? '',
            privacy: presentation.data.privacy ?? '',
            contact: presentation.data.contact ?? '',
          }
        : undefined,
    [settings.data, presentation.data]
  )
  const { draft, baseline, setDraft, accept, cancel } =
    useServerDraft<General>(server)
  const saveSettings = useSaveSettings(),
    savePresentation = useSavePresentation()
  const [busy, setBusy] = useState(false)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const limits = useSettingsUploadLimits()
  const [error, setError] = useState('')
  const dirty =
    Boolean(logoFile) ||
    Boolean(
      draft &&
        baseline &&
        (draft.name.trim() !== baseline.name ||
          draft.description !== baseline.description ||
          draft.logo !== baseline.logo ||
          informationKeys.some(
            (key) => draft[key].trim() !== baseline[key].trim()
          ))
    )
  const update = (field: keyof General, value: string) =>
    setDraft((previous) => previous && { ...previous, [field]: value })
  const loadError = settings.error ?? presentation.error
  if (!draft && loadError)
    return (
      <QueryFailure
        error={loadError}
        onRetry={() => {
          void settings.refetch()
          void presentation.refetch()
        }}
      />
    )
  if (!draft)
    return <LoadingSkeleton layout="form" rows={2} heights={[32, 32]} />
  return (
    <Form
      className="settings-edit-form"
      aria-busy={busy || undefined}
      onSubmit={(event) => {
        event.preventDefault()
        if (!draft || !baseline || !dirty || busy) return
        const trimmedName = draft.name.trim()
        if (baseline.name && !trimmedName) return
        setBusy(true)
        setError('')
        void (async () => {
          let logo = draft.logo
          if (logoFile) {
            await uploadFile(
              'cover',
              logoFile,
              undefined,
              undefined,
              true,
              (result) => {
                logo = result.file_url ?? ''
              }
            )
            if (!logo)
              throw new Error(
                tr(
                  'admin.settings.theServerDidNotReturnAPublicImageAddressRetryThe'
                )
              )
            update('logo', logo)
            setLogoFile(null)
          }
          if (trimmedName !== baseline.name) {
            const saved = await saveSettings.mutateAsync({
              store_name: trimmedName,
            })
            accept({ name: saved.store_name })
          }
          if (
            draft.description !== baseline.description ||
            logo !== baseline.logo ||
            informationKeys.some(
              (key) => draft[key].trim() !== baseline[key].trim()
            )
          ) {
            const saved = await savePresentation.mutateAsync({
              ...Object.fromEntries(
                informationKeys
                  .filter((key) => draft[key].trim() !== baseline[key].trim())
                  .map((key) => [key, draft[key].trim()])
              ),
              ...(draft.description !== baseline.description
                ? { description: draft.description }
                : {}),
              ...(logo !== baseline.logo ? { logo } : {}),
            })
            accept({
              description: saved.description,
              logo: saved.logo ?? '',
              operator: saved.operator ?? '',
              terms: saved.terms ?? '',
              privacy: saved.privacy ?? '',
              contact: saved.contact ?? '',
            })
          }
        })()
          .catch((cause) => setError(cause.message))
          .finally(() => setBusy(false))
      }}
    >
      <ErrorToast error={error} />
      <div className="settings-form-fields" inert={busy}>
        <SettingsSection
          title={tr('admin.settings.storeInformation')}
          hideHeading
        >
          <LogoPicker
            value={{ id: null, url: draft?.logo ?? '', file: logoFile }}
            onChange={(value) => {
              setLogoFile(value.file)
              if (!value.file) update('logo', value.url)
            }}
            busy={!draft}
            maxBytes={limits.maxBytes}
            uploading={false}
          />

          <SettingsField
            label={tr('common.fields.name')}
            validate={(value) =>
              baseline?.name && !value.trim()
                ? tr('admin.settings.storeNameIsRequired')
                : null
            }
            value={draft?.name ?? ''}
            onChange={(value) => update('name', value)}
            isRequired={Boolean(baseline?.name)}
            isDisabled={!draft}
            maxLength={64}
          />
        </SettingsSection>
        <StoreInformationFields
          value={draft}
          baseline={baseline}
          onChange={update}
        />
      </div>
      <SettingsFormFooter
        dirty={dirty}
        busy={busy}
        onCancel={() => {
          cancel()
          setLogoFile(null)
          setError('')
        }}
      />
    </Form>
  )
}
