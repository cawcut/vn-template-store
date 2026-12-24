import { CategoryIcon } from '../../components/CategoryIcon'
import { useT } from '../../../../i18n/runtime'
import { useEffect, useState } from 'react'
import { Select } from '../../../../components/Select'
import { adminApi, type Category } from '../../api/client'

export function CategorySelect({
  value,
  onChange,
  isDisabled = false,
  creationType,
}: {
  value: string
  onChange: (value: string) => void
  isDisabled?: boolean
  /** Lists only the categories that take this creation_type. */
  creationType?: number
}) {
  const tr = useT()

  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    void adminApi<{ items: Category[] }>('/categories', {
      signal: controller.signal,
    })
      .then(({ items }) => {
        if (!controller.signal.aborted) setCategories(items)
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])
  return (
    <div>
      <Select
        label={tr('common.fields.category')}
        selectedKey={value}
        onSelectionChange={onChange}
        isDisabled={isDisabled}
        isLoading={loading}
        placeholder={tr('admin.categorySelect.selectACategory')}
        options={[
          { id: 'none', label: tr('admin.categorySelect.noCategory') },
          ...categories
            .filter(
              (category) =>
                creationType === undefined ||
                category.creation_type == null ||
                category.creation_type === creationType
            )
            .map((category) => ({
              id: String(category.id),
              label: category.name,
              icon: <CategoryIcon icon={category.icon} />,
            })),
        ]}
      />
    </div>
  )
}
