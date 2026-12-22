import { QueryFailure } from '../../query/QueryFailure'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { CategoryPickerDialog } from '../../components/CategoryPickerDialog'
import { isHot, moveCollections } from './contentOrder'
import { usePanelRoute } from '../../hooks/usePanelRoute'
import { PanelRouteFallback } from '../../components/PanelRouteFallback'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { ButtonInline } from '../../../../components/ButtonInline'
import { AdminListPage } from '../../components/AdminListPage'
import { AdminIcon } from '../../components/AdminIcon'
import { pluralize } from '../../../../utils/pluralize'
import { useEffect, useState } from 'react'
import { Button } from '../../../../components/Button'
import { Confirm } from '../../../../components/Confirm'
import EmptyResult from '../../../../components/EmptyResult'
import { FilterSelect } from '../../../../components/FilterSelect'
import { SearchInput } from '../../../../components/SearchInput'
import { TableSkeleton } from '../../../../components/TableSkeleton'
import { useApiSearch } from '../../../../hooks/useApiSearch'
import {
  contentApi,
  itemName,
  type ContentKind,
  type ManagedItem,
} from '../../api/content'
import { CollectionPanel } from '../collections/CollectionPanel'
import { BannerPanel } from '../banners/BannerPanel'
import { BulkContentActions } from './BulkContentActions'
import { ContentTable } from './ContentTable'
import { useContentList } from './useContentList'
import '../../styles/list-page.css'
import '../categories/categories.css'
import './content.css'

export function ManagedContentPage({ kind }: { kind: ContentKind }) {
  const tr = useT()

  const [query, setQuery] = useState('')
  const search = useApiSearch(query, kind, setQuery)
  const [status, setStatus] = useState('all')
  const [featured, setFeatured] = useState('all')
  const [moveOpen, setMoveOpen] = useState(false)
  const canSort =
    !query.trim() &&
    !search.value.trim() &&
    !search.pending &&
    status === 'all' &&
    featured === 'all'
  const panel = usePanelRoute<ManagedItem>(
    `/admin/${kind}`,
    async (id, signal) => {
      const data = await contentApi.list(kind, signal)
      const item = data.items.find((item) => item.id === id)
      if (!item) throw new Error(tr('admin.adminApplication.pageNotFound'))
      return item
    }
  )
  const list = useContentList(kind, panel.mode !== null)
  const editing = panel.mode === 'add' ? 'new' : panel.item
  const setEditing = (item: ManagedItem | 'new' | undefined) =>
    item === 'new'
      ? panel.openAdd()
      : item
        ? panel.openEdit(item)
        : panel.close()
  const collections = kind === 'collections'
  const title = collections
    ? tr('admin.managedContentPage.collections')
    : tr('admin.managedContentPage.banners')
  const singular = collections
    ? tr('admin.managedContentPage.collection')
    : tr('admin.managedContentPage.banner')
  const items = list.items.filter(
    (item) =>
      `${itemName(item)} ${'keyword' in item ? item.keyword : ''}`
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()) &&
      (status === 'all' || item.visible === (status === 'published')) &&
      (!collections ||
        featured === 'all' ||
        ('featured' in item && item.featured === (featured === 'featured')))
  )
  const selected = new Set(
    list.selection === 'all'
      ? items.map((item) => item.id)
      : [...list.selection].map(Number)
  )
  const selectedItems = list.items.filter((item) => selected.has(item.id))
  const mixedHot = selectedItems.some(
    (item) => isHot(item) !== isHot(selectedItems[0])
  )
  const moveTargets =
    selectedItems.length && !mixedHot
      ? list.items.filter(
          (item) =>
            !selected.has(item.id) && isHot(item) === isHot(selectedItems[0])
        )
      : []
  const moveDisabledReason = mixedHot
    ? tr('admin.collections.mixedMoveHint')
    : !moveTargets.length
      ? tr('admin.collections.noMoveTargetHint')
      : undefined
  const moveBusy =
    list.busy ||
    list.switchSaving ||
    list.ordering ||
    list.loading ||
    search.pending
  async function moveSelected(target: number | 'top' | 'bottom') {
    if (moveBusy || !canSort || mixedHot || !moveTargets.length) return
    try {
      await list.reorder(moveCollections(list.items, selected, target))
      setMoveOpen(false)
    } catch {
      /* The shared ordering hook reports failures and keeps the selection. */
    }
  }
  useEffect(() => {
    list.setSelection(new Set())
  }, [query, status, featured])
  const remove = async (ids: number[]) => {
    await Confirm({
      title: tr('admin.managedContentPage.deleteLengthSingularTitle', {
        lengthSingularTitle: pluralize(ids.length, singular, title),
      }),
      body: tr(
        'admin.managedContentPage.deleteCountSelectedToLowerCaseMessage',
        {
          count: ids.length,
          toLowerCase: pluralize(
            ids.length,
            singular.toLowerCase(),
            title.toLowerCase()
          ),
          message: collections ? ' Templates will not be deleted.' : '',
        }
      ),
      confirmText: tr('common.actions.delete'),
      onConfirm: () =>
        list.run(
          () => contentApi.remove(kind, ids),
          (current) => current.filter((item) => !ids.includes(item.id))
        ),
    })
  }
  const change = (id: number, changes: Record<string, unknown>) =>
    list.changeSwitch(id, changes as Record<string, boolean>)
  const loadFailed = Boolean(collections && list.loadError && !list.hasData)
  const datasetEmpty =
    loadFailed ||
    (!list.loading && (!list.error || list.hasData) && list.items.length === 0)
  const showEmpty =
    loadFailed ||
    (!list.loading &&
      !search.pending &&
      (!list.error || list.hasData) &&
      items.length === 0)
  return (
    <AdminListPage data-empty={showEmpty || undefined}>
      <header className="admin-list-heading">
        <h1>{title}</h1>
      </header>
      {!datasetEmpty && (
        <div className="admin-list-toolbar">
          <div className="admin-list-filters">
            <SearchInput
              {...search}
              maxLength={64}
              placeholder={tr('common.feedback.searchToLowerCase', {
                toLowerCase: title.toLowerCase(),
              })}
            />
            <FilterSelect
              label={tr('common.fields.status')}
              value={status}
              onChange={setStatus}
              options={[
                { id: 'all', label: tr('admin.managedContentPage.all') },
                { id: 'published', label: tr('common.fields.published') },
                { id: 'unpublished', label: tr('common.fields.unpublished') },
              ]}
            />
            {collections && (
              <FilterSelect
                label={tr('admin.collections.hot')}
                value={featured}
                onChange={setFeatured}
                options={[
                  { id: 'all', label: tr('admin.managedContentPage.all') },
                  { id: 'featured', label: tr('admin.collections.hot') },
                  {
                    id: 'not-featured',
                    label: tr('admin.collections.notHot'),
                  },
                ]}
              />
            )}
            {(status !== 'all' || (collections && featured !== 'all')) && (
              <ButtonInline
                onPress={() => {
                  setStatus('all')
                  setFeatured('all')
                }}
              >
                {tr('common.actions.clearFilters')}{' '}
              </ButtonInline>
            )}
          </div>
          {list.items.length > 0 && (
            <Button onPress={() => setEditing('new')}>
              {tr('admin.managedContentPage.add', { singular: singular })}
            </Button>
          )}
        </div>
      )}
      <BulkContentActions
        count={selected.size}
        allSelected={
          items.length > 0 && items.every((item) => selected.has(item.id))
        }
        onSelectAll={() =>
          list.setSelection(new Set(items.map((item) => item.id)))
        }
        busy={
          list.busy ||
          list.switchSaving ||
          list.ordering ||
          list.loading ||
          search.pending
        }
        collections={collections}
        moveActions={
          collections && canSort
            ? [
                {
                  key: 'move-top',
                  separatorBefore: true,
                  label: tr('admin.categoryBulkActions.moveToTop'),
                  isDisabled: mixedHot || !moveTargets.length,
                  disabledReason: moveDisabledReason,
                  onAction: () => {
                    void moveSelected('top')
                  },
                },
                {
                  key: 'move-bottom',
                  label: tr('admin.categoryBulkActions.moveToBottom'),
                  isDisabled: mixedHot || !moveTargets.length,
                  disabledReason: moveDisabledReason,
                  onAction: () => {
                    void moveSelected('bottom')
                  },
                },
                {
                  key: 'move-position',
                  label: tr('admin.categoryBulkActions.moveToPosition'),
                  isDisabled: mixedHot || !moveTargets.length,
                  disabledReason: moveDisabledReason,
                  onAction: () =>
                    requestAnimationFrame(() => setMoveOpen(true)),
                },
              ]
            : []
        }
        onChange={(changes) => {
          void list
            .run(
              () => contentApi.batch(kind, [...selected], changes),
              (current) =>
                current.map((item) =>
                  selected.has(item.id) ? { ...item, ...changes } : item
                )
            )
            .catch(() => {})
        }}
        onDelete={() => {
          void remove([...selected])
        }}
        onClear={() => list.setSelection(new Set())}
      />
      {moveOpen && (
        <CategoryPickerDialog
          items={moveTargets.map((item) => ({
            id: item.id,
            name: itemName(item),
            icon: '',
          }))}
          title={tr('admin.collections.moveCollections')}
          submitLabel={tr('admin.categoryBulkActions.move')}
          searchLabel={tr('admin.collections.searchCollections')}
          listLabel={tr('admin.collections.targetCollection')}
          itemIcon={() => <AdminIcon name="collections" />}
          busy={moveBusy}
          onClose={() => setMoveOpen(false)}
          onPick={(id) => {
            void moveSelected(id)
          }}
        />
      )}
      {!collections && list.error && list.items.length > 0 && (
        <ErrorToast error={list.error} />
      )}
      <section
        className="admin-list-results"
        aria-busy={list.loading || search.pending}
      >
        {collections && list.loadError && !list.hasData ? (
          <QueryFailure
            error={list.loadError}
            onRetry={() => void list.load()}
          />
        ) : !collections && list.error && !list.items.length ? (
          <p role="alert">{list.error}</p>
        ) : list.loading || search.pending ? (
          <TableSkeleton
            label={tr('admin.managedContentPage.loadingToLowerCase', {
              toLowerCase: title.toLowerCase(),
            })}
            tableClassName="admin-actions-table"
            columns={[
              ...(canSort ? [tr('admin.managedContentPage.order')] : []),
              tr('admin.managedContentPage.select'),
              collections
                ? tr('admin.collections.collection')
                : tr('common.fields.name'),
              collections
                ? tr('admin.managedContentPage.templates')
                : tr('admin.managedContentPage.target'),
              tr('admin.managedContentPage.published'),
              ...(collections
                ? [tr('admin.collections.hot'), tr('common.fields.created')]
                : []),
              tr('common.feedback.actions'),
            ].map((label) => ({
              label,
              className:
                label === tr('common.feedback.actions')
                  ? 'admin-actions-column'
                  : undefined,
            }))}
          />
        ) : items.length ? (
          <ContentTable
            kind={kind}
            motion={list.motion}
            editingId={editing && editing !== 'new' ? editing.id : undefined}
            items={items}
            allItems={list.items}
            canSort={canSort}
            selection={list.selection}
            onSelectionChange={list.setSelection}
            busy={list.busy}
            switchSaving={list.switchSaving}
            ordering={list.ordering}
            onEdit={(item) => {
              if (
                !list.busy &&
                !list.switchSaving &&
                !list.ordering &&
                (editing === 'new' || editing?.id !== item.id)
              )
                setEditing(item)
            }}
            onDelete={(ids) => {
              void remove(ids)
            }}
            onChange={change}
            onSwitchPendingChange={list.trackSwitch}
            onReorder={async (next) => {
              if (!canSort) return
              await list.reorder(next)
            }}
          />
        ) : (
          <EmptyResult
            icon={<AdminIcon name={collections ? 'collections' : 'banners'} />}
            noMatch={
              !datasetEmpty
                ? {
                    itemsLabel: title.toLowerCase(),
                    hasFilters: true,
                    onReset: () => {
                      search.onClear()
                      setStatus('all')
                      setFeatured('all')
                    },
                  }
                : undefined
            }
            description={
              !datasetEmpty && (query || status !== 'all' || featured !== 'all')
                ? tr(
                    'admin.managedContentPage.tryAdjustingTheFiltersOrUsingADifferentSearchTerm'
                  )
                : collections
                  ? tr(
                      'admin.managedContentPage.addACollectionToGroupTemplatesByKeyword'
                    )
                  : undefined
            }
            action={
              !datasetEmpty && (query || status !== 'all' || featured !== 'all')
                ? {
                    label: tr('common.actions.clearFilters'),
                    onPress: () => {
                      search.onClear()
                      setStatus('all')
                      setFeatured('all')
                    },
                  }
                : {
                    label: tr('admin.managedContentPage.addSingular', {
                      singular: singular,
                    }),
                    variant: 'emphasis',
                    onPress: () => setEditing('new'),
                  }
            }
            title={
              !datasetEmpty && (query || status !== 'all' || featured !== 'all')
                ? tr('common.empty.weCouldnTFindAMatch')
                : tr('admin.managedContentPage.noTitle', { title: title })
            }
          />
        )}
      </section>
      {panel.mode === 'edit' && !editing && (
        <PanelRouteFallback
          title={
            collections
              ? tr('admin.collectionPanel.editCollection')
              : tr('admin.bannerPanel.editBanner')
          }
          error={panel.error}
          onClose={panel.close}
        />
      )}
      {editing &&
        (collections ? (
          <CollectionPanel
            key={editing === 'new' ? 'new' : editing.id}
            collection={
              editing !== 'new' && 'keyword' in editing
                ? {
                    ...editing,
                    visible:
                      list.items.find((item) => item.id === editing.id)
                        ?.visible ?? editing.visible,
                    featured:
                      list.items.find((item) => item.id === editing.id)
                        ?.featured ?? editing.featured,
                  }
                : undefined
            }
            onClose={() => setEditing(undefined)}
            onHotChange={list.changeHot}
            onHotPendingChange={list.trackSwitch}
            onSaved={list.load}
          />
        ) : (
          <BannerPanel
            key={editing === 'new' ? 'new' : editing.id}
            banner={
              editing !== 'new' && 'target_type' in editing
                ? {
                    ...editing,
                    visible:
                      list.items.find((item) => item.id === editing.id)
                        ?.visible ?? editing.visible,
                  }
                : undefined
            }
            onClose={() => setEditing(undefined)}
            onSaved={list.load}
          />
        ))}
    </AdminListPage>
  )
}
