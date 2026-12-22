import { usePresentationQuery } from '../../query/settingsQueries'
import { useSavePresentation } from '../../query/settingsMutations'
import { useServerDraft } from '../../query/useServerDraft'
import { QueryFailure } from '../../query/QueryFailure'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { translate as tr, useT } from '../../../../i18n/runtime'

import { useState } from 'react'
import { Form } from 'react-aria-components'
import { SettingsField, SettingsSection } from '../../components/SettingsForm'
import { SettingsFormFooter } from './SettingsFormState'
import type { Presentation } from '../seo/presentationApi'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
export function PresentationSettings({ kind }: { kind: 'footer' }) {
  const tr = useT()

  const query = usePresentationQuery()
  const save = useSavePresentation()
  const {
    draft: data,
    setDraft: setData,
    baseline,
    accept,
    cancel,
  } = useServerDraft<Presentation>(query.data)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = !!data && JSON.stringify(data) !== JSON.stringify(baseline)
  const fields = [
    ['contact', tr('admin.settings.contactLink')],
    ['terms', tr('admin.settings.termsOfServiceURL')],
    ['privacy', tr('admin.settings.privacyPolicyURL')],
    ['copyright', tr('admin.settings.copyrightText')],
  ] as const
  if (!data && query.error)
    return (
      <QueryFailure error={query.error} onRetry={() => void query.refetch()} />
    )
  if (!data) return <LoadingSkeleton layout="form" rows={4} />
  return (
    <Form
      className="settings-edit-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (!data || !dirty || busy) return
        setBusy(true)
        setError('')
        const patch = Object.fromEntries(
          fields
            .filter(([field]) => data[field] !== baseline?.[field])
            .map(([field]) => [field, data[field] ?? ''])
        )
        void save
          .mutateAsync(patch)
          .then((value) => {
            accept(value)
          })
          .catch((cause) => setError(cause.message))
          .finally(() => setBusy(false))
      }}
    >
      <ErrorToast error={error} />
      <SettingsSection
        title={
          kind === 'footer'
            ? tr('admin.settings.identityContact')
            : tr('admin.settings.store')
        }
      >
        {fields.slice(0, 1).map(([field, label]) => (
          <SettingsField
            key={field}
            label={label}
            value={data?.[field] ?? ''}
            onChange={(value) =>
              setData((previous) => previous && { ...previous, [field]: value })
            }
            isDisabled={!data || busy}
            description={
              field === 'contact'
                ? tr('admin.settings.useAnHTTPSOrMailtoLinkLeaveBlankToHide')
                : tr('admin.settings.useAnHTTPSLinkLeaveBlankToHide')
            }
          />
        ))}
      </SettingsSection>
      <SettingsSection title={tr('admin.settings.legalCopyright')}>
        {fields.slice(1).map(([field, label]) => (
          <SettingsField
            key={field}
            label={label}
            value={data?.[field] ?? ''}
            onChange={(value) =>
              setData((previous) => previous && { ...previous, [field]: value })
            }
            isDisabled={!data || busy}
            description={
              field === 'copyright'
                ? tr(
                    'admin.settings.optionalCopyrightTextDisplayedInTheStoreFooter'
                  )
                : tr('admin.settings.optionalHTTPSURLLeaveBlankToHide')
            }
            maxLength={field === 'copyright' ? 300 : 2048}
            validate={
              field === 'copyright'
                ? (value) =>
                    /^https?:\/\/\S+$/i.test(value.trim())
                      ? tr('admin.settings.enterCopyrightTextInsteadOfAURL')
                      : null
                : undefined
            }
          />
        ))}
      </SettingsSection>
      <SettingsFormFooter
        dirty={dirty}
        busy={busy}
        onCancel={() => {
          cancel()
          setError('')
        }}
      />
    </Form>
  )
}
