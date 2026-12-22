import { formatDate } from '../../../../utils/formatDate'
import { QueryFailure } from '../../query/QueryFailure'
import { CategoryIcon } from '../../components/CategoryIcon'
import { SharedOverflowText } from '../../../../components/SharedOverflowText'
import {
  mergeTableOrder,
  useDebouncedTableOrder,
} from '../../hooks/useDebouncedTableOrder'
import { useTableSwitchUpdates } from '../../hooks/useTableSwitchUpdates'
import { useTableRowMotion } from '../../hooks/useTableRowMotion'
import { usePanelRoute } from '../../hooks/usePanelRoute'
import { PanelRouteFallback } from '../../components/PanelRouteFallback'
import { translate as tr, useT } from '../../../../i18n/runtime'
import {
  useTableSort,
  SortLabel,
  type TableColumn,
} from '../../../../components/Table'
import { useDebugEmpty } from '../../hooks/useDebugEmpty'
import { AdminListPage } from '../../components/AdminListPage'
import { AdminIcon } from '../../components/AdminIcon'
import { CategoryBulkActions } from './CategoryBulkActions'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { inlineErrorMessage } from '../../../../api/networkError'
import { pluralize } from '../../../../utils/pluralize'
import { PointerSortHandle } from '../../components/SortMode/PointerSortHandle'
import { GripVertical } from 'lucide-react'
import { TableSkeleton } from '../../../../components/TableSkeleton'
import { useApiSearch } from '../../../../hooks/useApiSearch'
import { Confirm } from '../../../../components/Confirm'
import { TableSwitch } from '../../components/TableSwitch'
import { Button as AdminButton } from '../../../../components/Button'
import EmptyResult from '../../../../components/EmptyResult'
import ActionDropdown from '../../../../components/ActionDropdown'
import { SearchInput } from '../../../../components/SearchInput'
import { useEffect, useRef, useState } from 'react'
import {
  Button,
  Table,
  TableHeader,
  TableBody,
  Column,
  Row,
  Cell,
  useDragAndDrop,
  Checkbox,
  type Selection,
} from 'react-aria-components'
import { reorderCategories } from './categoryOrder'
import './categories.css'
import { CategoryPanel } from './CategoryPanel'
import '../../styles/list-page.css'
import { adminApi, json, type Category } from '../../api/client'
type CategoryResult = { items: Category[] }
export function CategoriesPage() {
  const tr = useT()

  const [items, setItems] = useState<Category[]>([])
  const columns: TableColumn<Category>[] = [
    { id: 'name', label: tr('common.fields.name') },
    { id: 'template_count', label: tr('admin.categoriesPage.templates') },
    { id: 'visible', label: tr('admin.categoriesPage.visibility') },
    { id: 'created_at', label: tr('common.fields.created') },
  ]
  const sorting = useTableSort<Category>(columns)
  const [selection, setSelection] = useState<Selection>(new Set())
  const [search, setSearch] = useState('')
  const searchInput = useApiSearch(search, 'admin-categories', setSearch)
  const canSort =
    !sorting.descriptor &&
    !search.trim() &&
    !searchInput.value.trim() &&
    !searchInput.pending
  const [loading, setLoading] = useState(true)
  const filteredItems = sorting
    .sorted(items)
    .filter((item) =>
      item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
    )
  const selected = filteredItems.filter(
    (item) => selection === 'all' || selection.has(item.id)
  )
  useEffect(() => {
    setSelection(new Set())
  }, [search])
  const panel = usePanelRoute<Category>(
    '/admin/categories',
    async (id, signal) => {
      const data = await adminApi<CategoryResult>('/categories', { signal })
      const item = data.items.find((item) => item.id === id)
      if (!item) throw new Error(tr('admin.adminApplication.pageNotFound'))
      return item
    }
  )
  const editing = panel.item
  const adding = panel.mode === 'add'
  const setEditing = (item: Category | undefined) =>
    item ? panel.openEdit(item) : panel.close()
  const setAdding = (value: boolean) =>
    value ? panel.openAdd() : panel.close()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [hasListData, setHasListData] = useState(false)
  const [listError, setListError] = useState<Error | null>(null)
  const locked = useRef(false)
  const requestVersion = useRef(0)
  const switches = useTableSwitchUpdates({
    scope: 'categories',
    items,
    setItems,
    load,
    requestVersion,
    setLoading,
    blocked: (): boolean => locked.current || order.isPending(),
  })
  const order = useDebouncedTableOrder({
    scope: 'categories',
    items,
    setItems,
    requestVersion,
    blocked: (): boolean => locked.current || switches.isSaving(),
    write: async (next) => {
      const current = await adminApi<CategoryResult>('/categories')
      await adminApi(
        '/categories/order',
        json('PUT', {
          ids: mergeTableOrder(
            current.items,
            next.map((item) => item.id)
          ).map((item) => item.id),
        })
      )
    },
    load,
  })
  const ordering = order.pending
  const { container: switchTableRef } = useTableRowMotion()

  const debugEmpty = useDebugEmpty()
  async function load() {
    const pending = loadList()
    const version = requestVersion.current
    try {
      await pending
      if (version === requestVersion.current) {
        setListError(null)
      }
    } catch (cause) {
      if (version === requestVersion.current)
        setListError(cause instanceof Error ? cause : new Error(String(cause)))
    }
  }
  async function loadList() {
    const version = ++requestVersion.current
    if (debugEmpty) {
      setItems([])
      return
    }
    const value = await adminApi<CategoryResult>('/categories', undefined, {
      onCached: (cached) => {
        if (version !== requestVersion.current) return
        setHasListData(cached.items.length > 0)
        setItems(order.overlay(switches.overlay(cached.items)))
        setLoading(false)
      },
    })
    if (version === requestVersion.current) {
      setHasListData(value.items.length > 0)
      setItems(order.overlay(switches.overlay(value.items)))
    }
  }
  useEffect(() => {
    void load()
      .catch((cause) => setError(inlineErrorMessage(cause)))
      .finally(() => setLoading(false))
    return () => {
      requestVersion.current++
    }
  }, [debugEmpty])
  async function run(action: () => Promise<void>) {
    if (locked.current || switches.isSaving() || order.isPending()) return
    locked.current = true
    requestVersion.current++
    setBusy(true)
    setError('')

    try {
      await action()
      await load()
    } catch (cause) {
      setError(inlineErrorMessage(cause))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  const { dragAndDropHooks } = useDragAndDrop({
    isDisabled: busy || switches.saving || !canSort,
    getItems: (keys) =>
      [...keys].map((key) => ({
        'text/plain': items.find((item) => item.id === key)?.name ?? '',
      })),
    acceptedDragTypes: ['text/plain'],
    getAllowedDropOperations: () => ['move'],
    onReorder: (event) => {
      if (locked.current || switches.isSaving() || !canSort) return
      const next = reorderCategories(
        items,
        event.keys,
        event.target.key,
        event.target.dropPosition
      )
      if (next !== items) void order.schedule(next).catch(() => {})
    },
  })
  const datasetEmpty = !loading && !error && items.length === 0
  const showEmpty =
    !loading && !searchInput.pending && !error && filteredItems.length === 0
  return (
    <AdminListPage data-empty={showEmpty || undefined}>
      <div className="admin-list-heading">
        <div>
          <h1>{tr('admin.categoriesPage.categories')}</h1>
        </div>
      </div>
      {!datasetEmpty && (
        <div className="admin-list-toolbar">
          <SearchInput
            {...searchInput}
            maxLength={64}
            placeholder={tr('admin.categoriesPage.searchCategories')}
          />
          {!datasetEmpty && (
            <AdminButton onPress={() => setAdding(true)}>
              {tr('admin.categoriesPage.addCategory')}{' '}
            </AdminButton>
          )}
        </div>
      )}
      {panel.mode === 'edit' && !editing && (
        <PanelRouteFallback
          title={tr('admin.categoryPanel.editCategory')}
          error={panel.error}
          onClose={panel.close}
        />
      )}
      {(adding || editing) && (
        <CategoryPanel
          key={editing?.id ?? 'new'}
          category={
            editing
              ? {
                  ...editing,
                  visible:
                    items.find((item) => item.id === editing.id)?.visible ??
                    editing.visible,
                }
              : undefined
          }
          onClose={() => {
            panel.close()
          }}
          onSaved={async () => {
            setError('')

            try {
              await load()
            } catch (cause) {
              setError(inlineErrorMessage(cause))
            }
          }}
        />
      )}
      {!loading && !searchInput.pending && (
        <CategoryBulkActions
          selected={selected}
          items={items}
          moveDisabled={Boolean(search)}
          onMove={order.schedule}
          allSelected={
            filteredItems.length > 0 && selected.length === filteredItems.length
          }
          busy={busy || switches.saving || ordering}
          onBusyChange={setBusy}
          onSelectionChange={setSelection}
          onSelectAll={() =>
            setSelection(new Set(filteredItems.map((item) => item.id)))
          }
          onReload={load}
          onError={setError}
        />
      )}
      <ErrorToast error={error} />
      <section
        className="admin-list-results"
        aria-label={tr('admin.categoriesPage.categories')}
      >
        {listError && !hasListData ? (
          <QueryFailure error={listError} onRetry={() => void load()} />
        ) : loading || searchInput.pending ? (
          <TableSkeleton
            label={tr('admin.categoriesPage.loadingCategories')}
            tableClassName="admin-actions-table"
            columns={[
              ...(canSort
                ? [
                    {
                      label: tr('admin.categoriesPage.order'),
                      className: 'admin-order-column',
                    },
                  ]
                : []),
              {
                label: tr('admin.categoriesPage.select'),
                className: 'admin-select-column',
              },
              { label: tr('common.fields.name') },
              { label: tr('admin.categoriesPage.templates') },
              { label: tr('admin.categoriesPage.visibility') },
              { label: tr('common.fields.created') },
              {
                label: tr('admin.categoriesPage.actions'),
                className: 'admin-actions-column',
              },
            ]}
          />
        ) : filteredItems.length === 0 ? (
          <EmptyResult
            icon={<AdminIcon name="categories" />}
            noMatch={
              !error && !datasetEmpty
                ? { itemsLabel: 'categories', onReset: searchInput.onClear }
                : undefined
            }
            title={
              error
                ? tr('admin.categoriesPage.couldNotLoadCategories')
                : !datasetEmpty && search
                  ? tr('common.empty.weCouldnTFindAMatch')
                  : tr('admin.categoriesPage.noCategories')
            }
            description={
              error
                ? undefined
                : !datasetEmpty && search
                  ? tr(
                      'admin.categoriesPage.tryAdjustingTheFiltersOrUsingADifferentSearchTerm'
                    )
                  : tr(
                      'admin.categoriesPage.addACategoryToYourVnTemplatesStore'
                    )
            }
            action={
              error
                ? undefined
                : !datasetEmpty && search
                  ? {
                      label: tr('common.actions.clearSearchSentenceCase'),
                      onPress: searchInput.onClear,
                    }
                  : datasetEmpty
                    ? {
                        label: tr('admin.categoriesPage.addCategory'),
                        variant: 'emphasis',
                        onPress: () => setAdding(true),
                      }
                    : undefined
            }
          />
        ) : (
          <div
            ref={switchTableRef}
            className="admin-table-wrap"
            role="region"
            aria-label={tr('admin.categoriesPage.categoriesTable')}
            tabIndex={0}
            aria-busy={busy}
            data-ordering={ordering || undefined}
            onPointerDownCapture={(event) => {
              if (locked.current) {
                event.preventDefault()
                event.stopPropagation()
              }
            }}
            onClickCapture={(event) => {
              if (locked.current) {
                event.preventDefault()
                event.stopPropagation()
              }
            }}
            onKeyDownCapture={(event) => {
              if (locked.current && event.key !== 'Tab') {
                event.preventDefault()
                event.stopPropagation()
              }
            }}
          >
            <Table
              className={`admin-table admin-category-table admin-actions-table ${canSort ? 'admin-has-sort-columns' : 'admin-has-selection-column'}`}
              sortDescriptor={sorting.descriptor}
              onSortChange={(next) =>
                !busy && sorting.change(String(next.column))
              }
              selectionMode="multiple"
              selectionBehavior="toggle"
              selectedKeys={selection}
              onSelectionChange={setSelection}
              onRowAction={(key) => {
                const item = filteredItems.find(
                  (item) => item.id === Number(key)
                )
                if (item && !busy && !ordering && editing?.id !== item.id)
                  setEditing(item)
              }}
              aria-label={tr('admin.categoriesPage.categories')}
              dragAndDropHooks={dragAndDropHooks}
              disabledKeys={busy ? 'all' : []}
            >
              <TableHeader>
                {canSort && (
                  <Column
                    className="admin-order-column"
                    aria-label={tr('admin.categoriesPage.order')}
                  />
                )}
                <Column className="admin-select-column">
                  <Checkbox
                    slot="selection"
                    aria-label={tr('admin.categoriesPage.selectAllCategories')}
                    className="content-checkbox"
                  >
                    {({ isSelected, isIndeterminate }) => (
                      <span className="admin-login-checkbox">
                        {isIndeterminate ? '−' : isSelected ? '✓' : ''}
                      </span>
                    )}
                  </Checkbox>
                </Column>
                {columns.map((column, index) => (
                  <Column
                    key={column.id}
                    id={column.id}
                    className={`category-${column.id}-column`}
                    textValue={column.label}
                    isRowHeader={index === 0}
                    allowsSorting={column.sort}
                  >
                    <SortLabel
                      column={column}
                      descriptor={sorting.descriptor}
                    />
                  </Column>
                ))}
                <Column className="admin-actions-column">
                  <span className="admin-visually-hidden">
                    {tr('admin.categoriesPage.actions')}
                  </span>
                </Column>
              </TableHeader>
              <TableBody
                items={filteredItems}
                dependencies={[
                  items,
                  selection,
                  busy,
                  canSort,
                  editing?.id,
                  sorting.descriptor,
                ]}
              >
                {(item) => (
                  <Row
                    id={item.id}
                    data-row-id={item.id}
                    textValue={item.name}
                    data-clickable={!(busy || ordering) || undefined}
                    data-editing={editing?.id === item.id || undefined}
                  >
                    {canSort && (
                      <Cell>
                        <PointerSortHandle
                          id={item.id}
                          selected={
                            new Set(
                              selection === 'all'
                                ? filteredItems.map((value) => value.id)
                                : [...selection].map(Number)
                            )
                          }
                          disabled={busy || switches.saving}
                          onMove={(ids, target, position) => {
                            if (
                              locked.current ||
                              switches.isSaving() ||
                              !canSort
                            )
                              return
                            const next = reorderCategories(
                              items,
                              ids,
                              target,
                              position
                            )
                            if (next !== items)
                              void order.schedule(next).catch(() => {})
                          }}
                        >
                          <Button
                            slot="drag"
                            className="category-drag-handle"
                            aria-label={tr('admin.categoriesPage.reorderName', {
                              name: item.name,
                            })}
                          >
                            <GripVertical size={16} />
                          </Button>
                        </PointerSortHandle>
                      </Cell>
                    )}
                    <Cell>
                      <Checkbox
                        slot="selection"
                        aria-label={tr('admin.categoriesPage.selectName', {
                          name: item.name,
                        })}
                        className="content-checkbox"
                      >
                        {({ isSelected }) => (
                          <span className="admin-login-checkbox">
                            {isSelected ? '✓' : ''}
                          </span>
                        )}
                      </Checkbox>
                    </Cell>
                    <Cell>
                      <div className="admin-category-name">
                        <span className="admin-category-icon">
                          <CategoryIcon icon={item.icon} />
                        </span>
                        <SharedOverflowText
                          as="strong"
                          className="admin-table-text"
                          onAction={() => {
                            if (!busy && !ordering && editing?.id !== item.id)
                              setEditing(item)
                          }}
                          text={item.name}
                        />
                      </div>
                    </Cell>
                    <Cell>{item.template_count}</Cell>
                    <Cell>
                      <TableSwitch
                        aria-label={tr('admin.categoriesPage.showName', {
                          name: item.name,
                        })}
                        onPendingChange={(pending, action) =>
                          switches.track(`${item.id}:visible`, pending, action)
                        }
                        isSelected={item.visible}
                        isDisabled={busy || ordering}
                        onCommit={(value) =>
                          switches.commit(item.id, { visible: value }, () =>
                            adminApi(
                              `/categories/${item.id}`,
                              json('PATCH', { visible: value })
                            )
                          )
                        }
                        onError={(cause) =>
                          setError(
                            cause instanceof Error
                              ? cause.message
                              : String(cause)
                          )
                        }
                      />
                    </Cell>
                    <Cell className="admin-created-cell">
                      {formatDate(item.created_at)}
                    </Cell>
                    <Cell>
                      <ActionDropdown
                        ariaLabel={tr('admin.categoriesPage.actionsForName', {
                          name: item.name,
                        })}
                        isDisabled={busy || ordering}
                        actions={[
                          {
                            key: 'edit',
                            label: tr('common.actions.edit'),
                            onAction: () => {
                              if (!busy && editing?.id !== item.id)
                                setEditing(item)
                            },
                          },
                          {
                            key: 'delete',
                            label: tr('common.actions.delete'),
                            isDestructive: true,
                            onAction: async () => {
                              if (
                                !(await Confirm({
                                  title: tr(
                                    'admin.categoriesPage.deleteCategory'
                                  ),
                                  body: tr(
                                    'admin.categoriesPage.deleteNameItsCountPluralOneTemplateOtherTemplatesWillBecome',
                                    {
                                      name: item.name,
                                      count: item.template_count,
                                    }
                                  ),
                                }))
                              )
                                return
                              void run(async () => {
                                await adminApi(`/categories/${item.id}`, {
                                  method: 'DELETE',
                                })
                              })
                            },
                          },
                        ]}
                      />
                    </Cell>
                  </Row>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </AdminListPage>
  )
}
