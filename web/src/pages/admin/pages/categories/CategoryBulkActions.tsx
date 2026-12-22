import { runAdminBatches } from '../../api/batch'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { useRef, useState } from 'react'
import { BulkActions } from '../../../../components/BulkActions'
import { CategoryMoveDialog } from './CategoryMoveDialog'
import { CategoryMoveMenu } from './CategoryMoveMenu'
import { Confirm } from '../../../../components/Confirm'
import { adminApi, json, type Category } from '../../api/client'

export function CategoryBulkActions({
  selected,
  items,
  onMove,
  moveDisabled,
  allSelected,
  busy,
  onBusyChange,
  onSelectionChange,
  onSelectAll,
  onReload,
  onError,
}: {
  items: Category[]
  onMove: (next: Category[]) => Promise<void>
  moveDisabled: boolean
  selected: Category[]
  allSelected: boolean
  busy: boolean
  onBusyChange: (busy: boolean) => void
  onSelectionChange: (ids: Set<number>) => void
  onSelectAll: () => void
  onReload: () => Promise<void>
  onError: (message: string) => void
}) {
  const tr = useT()

  const [moving, setMoving] = useState(false)
  const locked = useRef(false)
  const selectedIds = new Set(selected.map((item) => item.id))
  const targets = items.filter((item) => !selectedIds.has(item.id))
  async function move(target: 'top' | 'bottom' | number) {
    if (locked.current || busy || moveDisabled) return
    locked.current = true
    const moved = items.filter((item) => selectedIds.has(item.id))
    const next = [...targets]
    const index =
      target === 'top'
        ? 0
        : target === 'bottom'
          ? next.length
          : next.findIndex((item) => item.id === target)
    if (index < 0) {
      locked.current = false
      return
    }
    next.splice(index, 0, ...moved)
    try {
      await onMove(next)
      setMoving(false)
      onSelectionChange(new Set())
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      locked.current = false
    }
  }
  async function act(action: 'show' | 'hide' | 'delete') {
    if (locked.current || busy || !selected.length) return
    locked.current = true
    onBusyChange(true)
    onError('')
    let remaining = selected.map((item) => item.id)
    async function apply() {
      remaining = await runAdminBatches(remaining, 1000, (ids) =>
        adminApi(
          action === 'delete' ? '/categories/bulk-delete' : '/categories/bulk',
          json(
            action === 'delete' ? 'POST' : 'PATCH',
            action === 'delete' ? { ids } : { ids, visible: action === 'show' }
          )
        )
      )
      onSelectionChange(new Set(remaining))
      try {
        await onReload()
      } catch {
        onError(
          tr(
            'admin.categoryBulkActions.changesProcessedButCategoriesCouldNotBeRefreshedPleaseRetryLoadingThe'
          )
        )
      }
      if (remaining.length)
        throw new Error(
          tr(
            'admin.categoryBulkActions.countCategoriesCouldNotBeUpdatedRetryTheSelectedCategories',
            { count: remaining.length }
          )
        )
    }
    try {
      if (action === 'delete')
        await Confirm({
          title: tr('admin.categoryBulkActions.deleteCategories'),
          body: tr(
            'admin.categoryBulkActions.deleteCountSelectedCategoriesTheirTemplatesWillBecomeUncategorizedThisAction',
            { count: selected.length }
          ),
          onConfirm: apply,
        })
      else await apply()
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      locked.current = false
      onBusyChange(false)
    }
  }
  return (
    <>
      <BulkActions
        ariaLabel={tr('admin.categoryBulkActions.selectedCategoryActions')}
        count={selected.length}
        allSelected={allSelected}
        busy={busy}
        onSelectAll={onSelectAll}
        onClear={() => onSelectionChange(new Set())}
        actions={[
          {
            key: 'show',
            label: tr('admin.categoryBulkActions.showVisibility'),
            inline: true,
            onAction: () => {
              void act('show')
            },
          },
          {
            key: 'hide',
            label: tr('admin.categoryBulkActions.hiddenVisibility'),
            inline: true,
            onAction: () => {
              void act('hide')
            },
          },
          {
            key: 'move',
            label: tr('admin.categoryBulkActions.move'),
            inline: true,
            onAction: () => {},
            content: (
              <CategoryMoveMenu
                busy={busy || moveDisabled || !targets.length}
                onMove={(target) => {
                  void move(target)
                }}
                onPosition={() => setMoving(true)}
              />
            ),
          },
          {
            key: 'delete',
            variant: 'tertiary',
            label: tr('common.actions.delete'),
            inline: true,
            isDestructive: true,
            onAction: () => {
              void act('delete')
            },
          },
        ]}
      />
      {moving && (
        <CategoryMoveDialog
          items={targets}
          busy={busy}
          onClose={() => setMoving(false)}
          onMove={(id) => {
            void move(id)
          }}
        />
      )}
    </>
  )
}
