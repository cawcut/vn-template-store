import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form } from 'react-aria-components'
import {
  coverSizes,
  previewSizes,
  previewQualities,
} from '../../../../../../src/media-optimization-options'
import type { MediaOptimizationSettings as Settings } from '../../../../../../src/media-optimization-settings'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { Select } from '../../../../components/Select'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { useT } from '../../../../i18n/runtime'
import { adminApi, json } from '../../api/client'
import { SettingsRow, SettingsSection } from '../../components/SettingsForm'
import { useAdminQueryScope } from '../../query/AdminQueryProvider'
import { QueryFailure } from '../../query/QueryFailure'
import { queryKeys } from '../../query/queryKeys'
import { useServerDraft } from '../../query/useServerDraft'
import { SettingsFormFooter } from './SettingsFormState'

const endpoint = '/media-optimization'
const sizes = (values: readonly number[]) =>
  values.map((value) => ({ id: String(value), label: `${value} px` }))

export function MediaOptimizationSettings() {
  const tr = useT()
  const scope = useAdminQueryScope()
  const client = useQueryClient()
  const queryKey = queryKeys.mediaOptimization.detail(scope)
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => adminApi<Settings>(endpoint, { signal }),
  })
  const save = useMutation({
    mutationFn: (value: Settings) => adminApi<Settings>(endpoint, json('PUT', value)),
    onSuccess: (settings) => client.setQueryData(queryKey, settings),
  })
  const { draft, baseline, setDraft, accept, cancel } = useServerDraft(query.data)
  const dirty = Boolean(draft && baseline && (
    draft.cover_max_edge !== baseline.cover_max_edge ||
    draft.preview_max_edge !== baseline.preview_max_edge ||
    draft.preview_quality !== baseline.preview_quality
  ))
  if (!draft) {
    return query.error
      ? <QueryFailure error={query.error} onRetry={() => { void query.refetch() }} />
      : <LoadingSkeleton layout="form" rows={3} />
  }
  const coverLabel = tr('admin.settings.mediaCoverMaxEdge')
  const previewLabel = tr('admin.settings.mediaPreviewMaxEdge')
  const qualityLabel = tr('admin.settings.mediaPreviewQuality')
  const qualityLabels = {
    balanced: tr('admin.settings.mediaQualityBalanced'),
    high: tr('admin.settings.mediaQualityHigh'),
    original: tr('admin.settings.mediaQualityOriginal'),
  }
  const change = (details: Partial<Settings>) =>
    setDraft((current) => current && { ...current, ...details })
  return (
    <Form className="settings-edit-form" onSubmit={(event) => {
      event.preventDefault()
      if (dirty && !save.isPending) save.mutate(draft, { onSuccess: accept })
    }}>
      <ErrorToast error={save.error?.message ?? ''} />
      <SettingsSection title={tr('admin.settings.mediaOptimization')} hideHeading
        description={tr('admin.settings.mediaOptimizationDescription')}>
        <SettingsRow label={coverLabel}>
          <Select ariaLabel={coverLabel} selectedKey={String(draft.cover_max_edge)}
            options={sizes(coverSizes)} isDisabled={save.isPending}
            onSelectionChange={(key) => change({ cover_max_edge: coverSizes.find((size) => String(size) === key) })} />
        </SettingsRow>
        <SettingsRow label={previewLabel}>
          <Select ariaLabel={previewLabel} selectedKey={String(draft.preview_max_edge)}
            options={sizes(previewSizes)} isDisabled={save.isPending || draft.preview_quality === 'original'}
            onSelectionChange={(key) => change({ preview_max_edge: previewSizes.find((size) => String(size) === key) })} />
        </SettingsRow>
        <SettingsRow label={qualityLabel}>
          <Select ariaLabel={qualityLabel} selectedKey={draft.preview_quality}
            options={previewQualities.map((id) => ({ id, label: qualityLabels[id] }))}
            isDisabled={save.isPending}
            onSelectionChange={(key) => change({ preview_quality: previewQualities.find((quality) => quality === key) })} />
        </SettingsRow>
      </SettingsSection>
      <SettingsFormFooter dirty={dirty} busy={save.isPending} onCancel={() => { save.reset(); cancel() }} />
    </Form>
  )
}
