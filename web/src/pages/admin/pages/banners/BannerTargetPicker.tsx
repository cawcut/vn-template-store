import { translate as tr, useT } from '../../../../i18n/runtime'
import { useEffect, useState } from 'react'
import { Select } from '../../../../components/Select'
import { adminApi, type Template } from '../../api/client'
import type { AdminCollection } from '../../api/content'

export function BannerTargetPicker({
  type,
  id,
  onTypeChange,
  onChange,
  disabled,
}: {
  type: 'collection' | 'template'
  id: number | null
  onTypeChange: (type: 'collection' | 'template') => void
  onChange: (id: number) => void
  disabled: boolean
}) {
  const tr = useT()

  const [options, setOptions] = useState<{ id: string; label: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setFailed(false)
    setOptions([])
    void (async () => {
      if (type === 'collection') {
        const data = await adminApi<{ items: AdminCollection[] }>(
          '/collections',
          { signal: controller.signal }
        )
        return data.items.map((item) => ({
          id: String(item.id),
          label: item.name,
        }))
      }
      const result: { id: string; label: string }[] = []
      let page = 1
      while (true) {
        const data = await adminApi<{ items: Template[]; total: number }>(
          `/templates?page=${page}&page_size=100`,
          { signal: controller.signal }
        )
        result.push(
          ...data.items.map((item) => ({
            id: String(item.id),
            label: item.title,
          }))
        )
        if (!data.items.length || result.length >= data.total) break
        page++
      }
      return result
    })()
      .then((items) => {
        if (!controller.signal.aborted) setOptions(items)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [type])
  const missing =
    !loading &&
    !failed &&
    id !== null &&
    !options.some((option) => option.id === String(id))
  const targetOptions = missing
    ? [
        {
          id: String(id),
          label: tr('admin.bannerTargetPicker.unavailableTargetId', { id: id }),
          isDisabled: true,
        },
        ...options,
      ]
    : options
  return (
    <div className="content-targets">
      <Select
        label={tr('admin.bannerTargetPicker.targetType')}
        selectedKey={type}
        onSelectionChange={(value) =>
          onTypeChange(value as 'collection' | 'template')
        }
        options={[
          {
            id: 'collection',
            label: tr('admin.bannerTargetPicker.collection'),
          },
          { id: 'template', label: tr('admin.bannerTargetPicker.template') },
        ]}
        isDisabled={disabled}
      />
      <Select
        label={tr('admin.bannerTargetPicker.target')}
        description={tr(
          'admin.bannerTargetPicker.onlyPublishedTargetsAvailableToVisitorsWillAppearInThePublic'
        )}
        selectedKey={id ? String(id) : null}
        onSelectionChange={(value) => onChange(Number(value))}
        options={targetOptions}
        placeholder={tr('admin.bannerTargetPicker.selectATarget')}
        isDisabled={disabled || failed}
        isLoading={loading}
      />
      {missing && (
        <p className="admin-input-error" role="alert">
          {tr(
            'admin.bannerTargetPicker.theSavedTargetIsUnavailableChooseAnotherTargetBeforeSaving'
          )}{' '}
        </p>
      )}
    </div>
  )
}
