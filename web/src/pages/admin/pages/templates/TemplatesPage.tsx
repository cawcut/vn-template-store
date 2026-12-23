import { isTemplateSlug, normalizeTemplateSlug, slugify } from '../../../../../../src/showcase-routes'
import { QueryFailure } from '../../query/QueryFailure'
import { runAdminBatches } from '../../api/batch'
import { CategoryIcon } from '../../components/CategoryIcon'
import { SharedOverflowText } from '../../../../components/SharedOverflowText'
import { formatDate } from '../../../../utils/formatDate'
import { useDebouncedTableOrder } from '../../hooks/useDebouncedTableOrder'
import { useTableSwitchUpdates } from '../../hooks/useTableSwitchUpdates'
import { useTableRowMotion } from '../../hooks/useTableRowMotion'
import { usePanelRoute } from '../../hooks/usePanelRoute'
import { PanelRouteFallback } from '../../components/PanelRouteFallback'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { useTableSort, SortHeader } from '../../../../components/Table'
import { ContentSwitch } from '../content/ContentFields'
import { useUploadLimits } from './useUploadLimits'
import { useTemplateUploads } from './useTemplateUploads'
import { TemplateFilePicker } from './TemplateFilePicker'
import type { TemplateFileKind } from './templateFiles'
import { ButtonInline } from '../../../../components/ButtonInline'
import { useDebugEmpty } from '../../hooks/useDebugEmpty'
import { AdminListPage } from '../../components/AdminListPage'
import { AdminIcon } from '../../components/AdminIcon'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { inlineErrorMessage } from '../../../../api/networkError'
import { Image } from '../../../../components/Image'
import { pluralize } from '../../../../utils/pluralize'
import { moveContent } from '../content/contentOrder'
import { PointerSortHandle } from '../../components/SortMode/PointerSortHandle'
import { Breadcrumbs } from '../../../../components/Breadcrumbs'
import type { AdminCollection } from '../../api/content'
import { GripVertical } from 'lucide-react'
import { Button as AriaButton } from 'react-aria-components'
import { orderCollectionTemplates } from '../collections/collectionTemplateOrder'
import { TemplateBulkEditDialog } from './TemplateBulkEditDialog'
import {
  TemplateBulkActions,
  type TemplateBulkAction,
} from './TemplateBulkActions'
import { TableSkeleton } from '../../../../components/TableSkeleton'
import { useApiSearch } from '../../../../hooks/useApiSearch'
import { TextField } from '../../../../components/TextField'
import { InputError } from '../../../../components/InputError'
import {
  TemplateMetadataFields,
  type TemplateMetadata,
} from './TemplateMetadataFields'
import { Confirm } from '../../../../components/Confirm'
import { DeletePanelCard } from '../../components/DeletePanelCard'
import { TableSwitch } from '../../components/TableSwitch'
import { Button as AdminButton } from '../../../../components/Button'
import { InputTag } from '../../../../components/InputTag'
import '../categories/categories.css'
import { CategorySelect } from './CategorySelect'
import { PageSelector } from '../../../../components/PageSelector'
import { Select } from '../../../../components/Select'
import { FilterSelect } from '../../../../components/FilterSelect'
import { AdminModal } from '../../components/AdminModal'
import { SearchInput } from '../../../../components/SearchInput'
import '../../styles/list-page.css'
import EmptyResult from '../../../../components/EmptyResult'
import ActionDropdown from '../../../../components/ActionDropdown'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Checkbox, Input, Label, TextArea } from 'react-aria-components'
import { Outlet, useNavigate } from 'react-router-dom'
import { adminApi, json, type Category, type Template } from '../../api/client'
import { UploadTemplateDialog } from './UploadTemplateDialog'
type TemplateResult = {
  items: Template[]
  total: number
  page: number
  page_size: number
}
export function TemplatesPage({
  collection,
}: {
  collection?: AdminCollection
}) {
  const tr = useT()

  const debugEmpty = useDebugEmpty()
  const columns = [
    { id: 'title', label: tr('admin.templatesPage.template') },
    { id: 'category', label: tr('common.fields.category') },
    { id: 'publish', label: tr('admin.templatesPage.publish') },
    { id: 'created_at', label: tr('common.fields.created') },
  ]
  const sorting = useTableSort<Template>(columns)
  const detailBase = collection
    ? `/admin/collections/${collection.id}/templates`
    : '/admin/templates'
  const navigate = useNavigate()
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const bulkLock = useRef(false)
  const draggedIds = useRef<Set<number>>(new Set())
  const [bulkEdit, setBulkEdit] = useState<{
    field: 'tags' | 'category'
    items: Template[]
  } | null>(null)
  function selectAll() {
    setSelected(new Set(items.map((item) => item.id)))
  }
  async function bulkAction(action: TemplateBulkAction) {
    if (
      bulkLock.current ||
      switches.isSaving() ||
      order.isPending() ||
      !selected.size
    )
      return
    if (action === 'tags' || action === 'category') {
      setBulkEdit({
        field: action,
        items: items.filter((item) => selected.has(item.id)),
      })
      return
    }
    const ids = [...selected]
    bulkLock.current = true
    requestVersion.current++
    setBusy(true)
    try {
      if (
        action === 'delete' &&
        !(await Confirm({
          title: tr(
            'admin.templatesPage.deleteCountPluralOneTemplateOtherTemplates',
            { count: ids.length }
          ),
          body: tr(
            'admin.templatesPage.deleteCountSelectedCountPluralOneTemplateOtherTemplatesThisAction',
            { count: ids.length }
          ),
        }))
      )
        return
      const failed = await runAdminBatches(
        ids,
        action === 'delete' ? 1000 : 50,
        (batch) =>
          adminApi(
            action === 'delete' ? '/templates/bulk-delete' : '/templates',
            json(
              action === 'delete' ? 'POST' : 'PATCH',
              action === 'delete'
                ? { ids: batch }
                : {
                    ids: batch,
                    status: action === 'publish' ? 'listed' : 'unlisted',
                  }
            )
          )
      )
      setSelected(new Set(failed))
      setError(
        failed.length
          ? tr('admin.templatesPage.bulkUpdateFailure', {
              count: failed.length,
            })
          : ''
      )
      try {
        await load()
      } catch (cause) {
        setError(
          tr(
            'admin.templatesPage.changesProcessedButTheListCouldNotBeRefreshedStringCause',
            { stringCause: String(cause) }
          )
        )
      }
    } finally {
      bulkLock.current = false
      setBusy(false)
    }
  }
  const [items, setItems] = useState<Template[]>([])
  const allSelected =
    items.length > 0 && items.every((item) => selected.has(item.id))
  const [categories, setCategories] = useState<Category[]>([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [hasData, setHasData] = useState<boolean | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [search, setSearch] = useState('')
  const searchInput = useApiSearch(search, 'admin-templates', (value) => {
    if (value !== search) {
      setLoading(true)
      setSearch(value)
      setPage(1)
    }
  })
  const requestVersion = useRef(0)
  const [status, setStatus] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const canSort =
    !sorting.descriptor &&
    !!collection &&
    !search.trim() &&
    !searchInput.value.trim() &&
    !searchInput.pending &&
    status === 'all' &&
    categoryFilter === 'all'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [hasListData, setHasListData] = useState(false)
  const [listError, setListError] = useState<Error | null>(null)
  const switches = useTableSwitchUpdates({
    scope: `templates-${collection?.id ?? 'all'}`,
    items,
    setItems,
    load,
    requestVersion,
    setLoading,
    blocked: (): boolean => bulkLock.current || order.isPending(),
  })
  const order = useDebouncedTableOrder({
    scope: `collection-order-${collection?.id ?? 'none'}`,
    items,
    setItems,
    requestVersion,
    blocked: (): boolean => bulkLock.current || switches.isSaving(),
    write: (next) =>
      orderCollectionTemplates(
        collection!.id,
        next.map((item) => item.id)
      ),
    load,
    onSaved: () => setSelected(new Set()),
  })
  const { container: switchTableRef } = useTableRowMotion()

  useEffect(() => {
    setSelected(new Set())
  }, [
    page,
    pageSize,
    sorting.descriptor,
    status,
    search,
    categoryFilter,
    searchInput.pending,
    debugEmpty,
  ])

  const panel = usePanelRoute<Template>(detailBase, (id, signal) =>
    adminApi<Template>(`/templates/${id}`, { signal }, { silent: true })
  )
  const [editing, setEditSnapshot] = useState<Template | null>(null)
  const uploadOpen = panel.mode === 'add'
  const setUploadOpen = (value: boolean) =>
    value ? panel.openAdd() : panel.close()
  const setEditing = (item: Template | null) =>
    item ? panel.openEdit(item) : panel.close()
  const [editPublished, setEditPublished] = useState(false)
  useEffect(() => {
    if (!editing) return
    const saved = items.find((item) => item.id === editing.id)
    if (!saved || saved.status === editing.status) return
    setEditPublished((current) =>
      current === (editing.status === 'listed')
        ? saved.status === 'listed'
        : current
    )
    setEditSnapshot((current) =>
      current?.id === saved.id ? { ...current, status: saved.status } : current
    )
  }, [items, editing?.id, editing?.status])

  const mediaUploads = useTemplateUploads()
  const [mediaRemoved, setMediaRemoved] = useState({
    cover: false,
    preview: false,
  })
  const [mediaReading, setMediaReading] = useState(false)
  const mediaLimits = useUploadLimits(!!editing)
  const mediaRequired: TemplateFileKind[] =
    editing?.creation_type === 3 || editing?.creation_type === 4
      ? ['cover']
      : []
  const mediaChanged =
    !!mediaUploads.files.cover ||
    !!mediaUploads.files.preview ||
    (mediaRemoved.cover && !!editing?.cover_file_url) ||
    (mediaRemoved.preview && !!editing?.preview_file_url)
  const mediaReady =
    mediaUploads.ready &&
    !mediaReading &&
    mediaRequired.every((kind) =>
      kind === 'cover'
        ? !!mediaUploads.files.cover ||
          (!mediaRemoved.cover && !!editing?.cover_file_url)
        : !!mediaUploads.files.preview ||
          (!mediaRemoved.preview && !!editing?.preview_file_url)
    )
  useEffect(() => {
    if (!editing) {
      mediaUploads.reset()
      setMediaRemoved({ cover: false, preview: false })
      setMediaReading(false)
      return
    }
  }, [editing?.id])

  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugMode, setSlugMode] = useState<'unchanged' | 'title' | 'manual'>('unchanged')
  const normalizedSlug = normalizeTemplateSlug(slug)
  const slugIsValid = slugMode !== 'manual' || isTemplateSlug(normalizedSlug)
  const [description, setDescription] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [metadata, setMetadata] = useState<TemplateMetadata>({
    duration: '',
    clips: '',
  })
  const [categoryId, setCategoryId] = useState('none')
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
      setTotal(0)
      setHasData(false)
      return
    }
    const query = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    })
    if (sorting.descriptor) {
      query.set('sort_by', String(sorting.descriptor.column))
      query.set(
        'sort_direction',
        sorting.descriptor.direction === 'ascending' ? 'asc' : 'desc'
      )
    }
    if (search.trim()) query.set('q', search.trim())
    if (status !== 'all') query.set('status', status)
    if (categoryFilter !== 'all') query.set('category_id', categoryFilter)
    const data = await adminApi<TemplateResult>(
      `${collection ? `/collections/${collection.id}/templates` : '/templates'}?${query}`,
      undefined,
      {
        onCached: (cached) => {
          if (
            version !== requestVersion.current ||
            page > Math.max(1, Math.ceil(cached.total / pageSize))
          )
            return
          setHasListData(cached.items.length > 0)
          setItems(order.overlay(switches.overlay(cached.items)))
          setTotal(cached.total)
          if (cached.total > 0) setHasData(true)
          else if (
            !search.trim() &&
            status === 'all' &&
            categoryFilter === 'all'
          )
            setHasData(false)
          setLoading(false)
        },
      }
    )
    if (version !== requestVersion.current) return
    let hasAny = data.total > 0
    if (
      !hasAny &&
      (search.trim() || status !== 'all' || categoryFilter !== 'all')
    ) {
      const unfiltered = await adminApi<TemplateResult>(
        `${collection ? `/collections/${collection.id}/templates` : '/templates'}?page=1&page_size=1`
      )
      if (version !== requestVersion.current) return
      hasAny = unfiltered.total > 0
    }
    setHasData(hasAny)
    const lastPage = Math.max(1, Math.ceil(data.total / pageSize))
    if (page > lastPage) {
      setTotal(data.total)
      setPage(lastPage)
      return
    }
    setHasListData(data.items.length > 0)
    setItems(order.overlay(switches.overlay(data.items)))
    setTotal(data.total)
  }
  useEffect(() => {
    if (searchInput.pending) return
    setLoading(true)
    setError('')
    const pending = load()
    const version = requestVersion.current
    void pending
      .catch((cause) => {
        if (version === requestVersion.current)
          setError(inlineErrorMessage(cause))
      })
      .finally(() => {
        if (version === requestVersion.current) setLoading(false)
      })
    return () => {
      requestVersion.current++
    }
  }, [
    page,
    pageSize,
    sorting.descriptor,
    status,
    search,
    categoryFilter,
    searchInput.pending,
    debugEmpty,
  ])
  useEffect(() => {
    void adminApi<{ items: Category[] }>('/categories')
      .then((data) => setCategories(data.items))
      .catch(() => {})
      .finally(() => setCategoriesLoading(false))
  }, [])
  async function run(action: () => Promise<void>) {
    if (bulkLock.current || switches.isSaving() || order.isPending()) return
    bulkLock.current = true
    requestVersion.current++
    setBusy(true)
    setError('')
    try {
      await action()
      await load()
    } catch (cause) {
      setError(inlineErrorMessage(cause))
    } finally {
      bulkLock.current = false
      setBusy(false)
    }
  }
  function openEdit(item: Template) {
    if (busy || editing?.id === item.id) return
    mediaUploads.reset()
    setMediaRemoved({ cover: false, preview: false })
    setMetadata({
      duration: item.duration == null ? '' : String(item.duration / 1000),
      clips: item.clips == null ? '' : String(item.clips),
    })
    panel.openEdit(item)
    setEditSnapshot(item)
    setEditPublished(item.status === 'listed')
    setTitle(item.title)
    setSlug(item.slug ?? slugify(item.title))
    setSlugMode('unchanged')
    setDescription(item.description)
    setTags(item.tags)
    setCategoryId(item.category_id === null ? 'none' : String(item.category_id))
  }
  useEffect(() => {
    if (panel.mode !== 'edit') {
      setEditSnapshot(null)
      return
    }
    if (panel.item && editing?.id !== panel.item.id) openEdit(panel.item)
  }, [panel.mode, panel.item])
  const hasTemplateChanges =
    !!editing &&
    (editPublished !== (editing.status === 'listed') ||
      mediaChanged ||
      (metadata.duration === ''
        ? null
        : Math.round(Number(metadata.duration) * 1000)) !== editing.duration ||
      (metadata.clips === '' ? null : Number(metadata.clips)) !==
        editing.clips ||
      title.trim() !== editing.title ||
      (slugMode !== 'unchanged' && normalizedSlug !== (editing.slug ?? slugify(editing.title))) ||
      description.trim() !== editing.description ||
      JSON.stringify(tags) !== JSON.stringify(editing.tags) ||
      categoryId !==
        (editing.category_id === null ? 'none' : String(editing.category_id)))
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!editing || !hasTemplateChanges || busy || !mediaReady || !slugIsValid) return
    const mediaIds = mediaUploads.getIds()
    if (!mediaIds) return
    await run(async () => {
      await adminApi(
        `/templates/${editing.id}`,
        json('PATCH', {
          status: editPublished ? 'listed' : 'unlisted',
          ...(mediaUploads.files.cover
            ? { cover_file_id: mediaIds.cover }
            : mediaRemoved.cover
              ? { cover_file_id: null }
              : {}),
          ...(mediaUploads.files.preview
            ? { preview_file_id: mediaIds.preview }
            : mediaRemoved.preview
              ? { preview_file_id: null }
              : {}),
          title,
          ...(slugMode === 'title' ? { slug: null } :
            slugMode === 'manual' ? { slug: normalizedSlug } : {}),
          description,
          tags,
          duration:
            metadata.duration === ''
              ? null
              : Math.round(Number(metadata.duration) * 1000),
          clips: metadata.clips === '' ? null : Number(metadata.clips),
          category_id: categoryId === 'none' ? null : Number(categoryId),
        })
      )
      setEditing(null)
    })
  }
  async function reorderTemplates(
    ids: Set<number>,
    target: number,
    position: 'before' | 'after'
  ) {
    if (
      !collection ||
      !canSort ||
      busy ||
      switches.isSaving() ||
      bulkLock.current ||
      ids.has(target)
    )
      return
    const next = moveContent(items, ids, target, position)
    if (next !== items) await order.schedule(next).catch(() => {})
  }
  const loadFailed = Boolean(listError && !hasListData)
  const datasetEmpty = loadFailed || (!error && hasData === false)
  const showEmpty =
    loadFailed ||
    (!loading && !searchInput.pending && !error && items.length === 0)
  return (
    <AdminListPage data-empty={showEmpty || undefined}>
      <div className="admin-list-heading">
        <div className={collection ? 'admin-list-heading-stack' : undefined}>
          {collection && (
            <Breadcrumbs
              tone="emphasis"
              items={[
                {
                  id: 'collections',
                  label: tr('admin.templatesPage.collections'),
                  href: '/admin/collections',
                },
                { id: 'current', label: collection.name },
              ]}
            />
          )}
          <h1>{collection?.name ?? tr('admin.templatesPage.templates')}</h1>
        </div>
      </div>
      {collection && (
        <p className="admin-list-description">
          {tr(
            'admin.templatesPage.templatesMatchTheTagUnsortedNewTemplatesAppearBeforeManuallySortedTemplates',
            { keyword: collection.keyword }
          )}
        </p>
      )}
      <ErrorToast error={error} />
      {panel.mode === 'edit' && !panel.item && (
        <PanelRouteFallback
          title={tr('admin.templatesPage.editTemplate')}
          error={panel.error}
          onClose={panel.close}
        />
      )}
      {uploadOpen && (
        <UploadTemplateDialog
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onCreated={load}
          initialTags={collection ? [collection.keyword] : undefined}
        />
      )}
      {!datasetEmpty && (
        <div className="admin-list-toolbar">
          <div className="admin-list-filters">
            <SearchInput
              {...searchInput}
              maxLength={64}
              placeholder={tr('admin.templatesPage.searchTemplates')}
            />
            <FilterSelect
              label={tr('common.fields.status')}
              value={status}
              onChange={(key) => {
                setStatus(key)
                setPage(1)
              }}
              options={[
                { id: 'all', label: tr('admin.templatesPage.all') },
                { id: 'listed', label: tr('common.fields.published') },
                { id: 'unlisted', label: tr('common.fields.unpublished') },
              ]}
            />
            <FilterSelect
              label={tr('common.fields.category')}
              isLoading={categoriesLoading}
              value={categoryFilter}
              searchable
              onChange={(value) => {
                setCategoryFilter(value)
                setPage(1)
              }}
              options={[
                { id: 'all', label: tr('admin.templatesPage.all') },
                { id: 'none', label: tr('admin.templatesPage.noCategory') },
                ...categories.map((category) => ({
                  id: String(category.id),
                  label: category.name,
                  icon: <CategoryIcon icon={category.icon} />,
                })),
              ]}
            />
            {(status !== 'all' || categoryFilter !== 'all') && (
              <ButtonInline
                onPress={() => {
                  setStatus('all')
                  setCategoryFilter('all')
                  setPage(1)
                }}
              >
                {tr('common.actions.clearFilters')}{' '}
              </ButtonInline>
            )}
          </div>
          {!datasetEmpty && (
            <AdminButton onPress={() => setUploadOpen(true)}>
              {tr('admin.templatesPage.addTemplate')}{' '}
            </AdminButton>
          )}
        </div>
      )}
      <section
        className="admin-list-results"
        aria-label={tr('admin.templatesPage.templates')}
      >
        {listError && !hasListData ? (
          <QueryFailure error={listError} onRetry={() => void load()} />
        ) : loading || searchInput.pending ? (
          <TableSkeleton
            label={tr('admin.templatesPage.loadingTemplates')}
            tableClassName="admin-templates-table"
            columns={[
              ...(canSort
                ? [
                    {
                      label: tr('admin.templatesPage.order'),
                      className: 'admin-order-column',
                    },
                  ]
                : []),
              {
                label: tr('admin.templatesPage.select'),
                className: 'template-selection-column',
              },
              { label: tr('admin.templatesPage.template') },
              {
                label: tr('common.fields.category'),
                className: 'template-category-column',
              },
              {
                label: tr('admin.templatesPage.publish'),
                className: 'template-publish-column',
              },
              {
                label: tr('common.fields.created'),
                className: 'template-created-column',
              },
              {
                label: tr('admin.templatesPage.actions'),
                className: 'template-actions-column',
              },
            ]}
          />
        ) : items.length === 0 ? (
          <EmptyResult
            icon={<AdminIcon name="templates" />}
            noMatch={
              !error && !datasetEmpty
                ? {
                    itemsLabel: 'templates',
                    hasFilters: true,
                    onReset: () => {
                      searchInput.onClear()
                      setStatus('all')
                      setCategoryFilter('all')
                      setPage(1)
                    },
                  }
                : undefined
            }
            title={
              error
                ? tr('admin.templatesPage.couldNotLoadTemplates')
                : datasetEmpty
                  ? tr('admin.templatesPage.noTemplates')
                  : tr('common.empty.weCouldnTFindAMatch')
            }
            description={
              error
                ? undefined
                : datasetEmpty
                  ? tr('admin.templatesPage.addYourFirstTemplateToGetStarted')
                  : tr(
                      'admin.templatesPage.tryAdjustingTheFiltersOrUsingADifferentSearchTerm'
                    )
            }
            action={
              error
                ? undefined
                : datasetEmpty
                  ? {
                      label: tr('admin.templatesPage.addTemplate'),
                      variant: 'emphasis',
                      onPress: () => setUploadOpen(true),
                    }
                  : {
                      label: tr('common.actions.clearFilters'),
                      onPress: () => {
                        searchInput.onClear()
                        setStatus('all')
                        setCategoryFilter('all')
                        setPage(1)
                      },
                    }
            }
          />
        ) : (
          <div
            ref={switchTableRef}
            className="admin-table-wrap"
            role="region"
            aria-label={tr('admin.templatesPage.templatesTable')}
            tabIndex={0}
          >
            <table
              className={`admin-table admin-templates-table admin-actions-table ${canSort ? 'admin-has-sort-columns' : 'admin-has-selection-column'}`}
            >
              <colgroup>
                {canSort && <col className="admin-order-column" />}
                <col className="template-selection-column" />
                <col />
                <col className="template-category-column" />
                <col className="template-publish-column" />
                <col className="template-created-column" />
                <col className="template-actions-column" />
              </colgroup>
              <thead>
                <tr>
                  {canSort && (
                    <th
                      className="admin-order-column"
                      aria-label={tr('admin.templatesPage.order')}
                    />
                  )}
                  <th>
                    <Checkbox
                      aria-label={tr(
                        'admin.templatesPage.selectAllTemplatesOnThisPage'
                      )}
                      className="template-selection"
                      isSelected={allSelected}
                      isIndeterminate={selected.size > 0 && !allSelected}
                      isDisabled={busy}
                      onChange={(value) =>
                        value ? selectAll() : setSelected(new Set())
                      }
                    >
                      {({ isSelected, isIndeterminate }) => (
                        <span
                          className="template-selection-box"
                          aria-hidden="true"
                        >
                          <svg viewBox="0 0 16 16">
                            {isIndeterminate ? (
                              <path d="M4.5 8h7" />
                            ) : isSelected ? (
                              <path d="m4.5 8 2.3 2.3 4.7-4.6" />
                            ) : null}
                          </svg>
                        </span>
                      )}
                    </Checkbox>
                  </th>
                  {columns.map((column) => (
                    <SortHeader
                      key={column.id}
                      column={column}
                      descriptor={sorting.descriptor}
                      isDisabled={busy}
                      onSort={(id) => {
                        sorting.change(id)
                        setPage(1)
                      }}
                    />
                  ))}
                  <th>
                    <span className="admin-visually-hidden">
                      {tr('admin.templatesPage.actions')}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    data-key={item.id}
                    data-row-id={item.id}
                    draggable={canSort && !busy && !switches.saving}
                    onDragStart={(event) => {
                      if (!collection || !canSort || busy) {
                        event.preventDefault()
                        return
                      }
                      draggedIds.current = selected.has(item.id)
                        ? new Set(selected)
                        : new Set([item.id])
                      event.dataTransfer.setData(
                        'text/plain',
                        [...draggedIds.current].join(',')
                      )
                      event.dataTransfer.effectAllowed = 'move'
                    }}
                    onDragOver={(event) => {
                      if (canSort && !busy && draggedIds.current.size) {
                        event.preventDefault()
                        event.dataTransfer.dropEffect = 'move'
                      }
                    }}
                    onDrop={(event) => {
                      if (
                        !collection ||
                        !canSort ||
                        busy ||
                        !draggedIds.current.size
                      )
                        return
                      event.preventDefault()
                      const ids = new Set(draggedIds.current)
                      draggedIds.current.clear()
                      if (ids.has(item.id)) return
                      const bounds = event.currentTarget.getBoundingClientRect()
                      void reorderTemplates(
                        ids,
                        item.id,
                        event.clientY < bounds.top + bounds.height / 2
                          ? 'before'
                          : 'after'
                      )
                    }}
                    onDragEnd={() => draggedIds.current.clear()}
                    className="admin-template-row"
                    data-clickable={!busy || undefined}
                    data-editing={editing?.id === item.id || undefined}
                    data-selected={selected.has(item.id) || undefined}
                    onClick={() => {
                      if (!busy) openEdit(item)
                    }}
                  >
                    {canSort && collection && (
                      <td onClick={(event) => event.stopPropagation()}>
                        {collection && (
                          <PointerSortHandle
                            id={item.id}
                            selected={selected}
                            disabled={busy || switches.saving}
                            onMove={(ids, target, position) => {
                              void reorderTemplates(ids, target, position)
                            }}
                          >
                            <AriaButton
                              className="category-drag-handle"
                              aria-label={tr(
                                'admin.templatesPage.reorderTitle',
                                { title: item.title }
                              )}
                              isDisabled={busy}
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => {
                                if (
                                  !canSort ||
                                  busy ||
                                  !['ArrowUp', 'ArrowDown'].includes(event.key)
                                )
                                  return
                                event.preventDefault()
                                event.stopPropagation()
                                const ids = selected.has(item.id)
                                  ? selected
                                  : new Set([item.id])
                                const indexes = items
                                  .map((value, index) =>
                                    ids.has(value.id) ? index : -1
                                  )
                                  .filter((index) => index >= 0)
                                const up = event.key === 'ArrowUp'
                                const target =
                                  items[
                                    up
                                      ? Math.min(...indexes) - 1
                                      : Math.max(...indexes) + 1
                                  ]
                                if (target)
                                  void reorderTemplates(
                                    ids,
                                    target.id,
                                    up ? 'before' : 'after'
                                  )
                              }}
                            >
                              <GripVertical size={16} />
                            </AriaButton>
                          </PointerSortHandle>
                        )}
                      </td>
                    )}
                    <td onClick={(event) => event.stopPropagation()}>
                      <Checkbox
                        aria-label={tr('admin.templatesPage.selectTitle', {
                          title: item.title,
                        })}
                        className="template-selection"
                        isSelected={selected.has(item.id)}
                        isDisabled={busy}
                        onChange={(value) =>
                          setSelected((previous) => {
                            const next = new Set(previous)
                            if (value) next.add(item.id)
                            else next.delete(item.id)
                            return next
                          })
                        }
                      >
                        {({ isSelected }) => (
                          <span
                            className="template-selection-box"
                            aria-hidden="true"
                          >
                            <svg viewBox="0 0 16 16">
                              {isSelected && (
                                <path d="m4.5 8 2.3 2.3 4.7-4.6" />
                              )}
                            </svg>
                          </span>
                        )}
                      </Checkbox>
                    </td>
                    <td>
                      <div className="admin-template-cell">
                        <Image
                          src={item.cover_url ?? undefined}
                          alt=""
                          fallback={<AdminIcon name="templates" />}
                        />
                        <SharedOverflowText
                          className="admin-table-text"
                          onAction={() => openEdit(item)}
                          text={item.title}
                        />
                      </div>
                    </td>
                    <td>
                      <SharedOverflowText
                        onAction={() => openEdit(item)}
                        text={
                          categories.find(
                            (value) => value.id === item.category_id
                          )?.name || tr('admin.templatesPage.noCategory')
                        }
                      />
                    </td>
                    <td onClick={(event) => event.stopPropagation()}>
                      <TableSwitch
                        aria-label={tr('admin.templatesPage.publishTitle', {
                          title: item.title,
                        })}
                        onPendingChange={(pending, action) =>
                          switches.track(`${item.id}:status`, pending, action)
                        }
                        isSelected={item.status === 'listed'}
                        isDisabled={busy || order.pending}
                        onCommit={(value) =>
                          switches.commit(
                            item.id,
                            { status: value ? 'listed' : 'unlisted' },
                            () =>
                              adminApi(
                                `/templates/${item.id}`,
                                json('PATCH', {
                                  status: value ? 'listed' : 'unlisted',
                                })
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
                    </td>
                    <td className="template-created-cell">
                      {formatDate(item.created_at)}
                    </td>
                    <td onClick={(event) => event.stopPropagation()}>
                      <ActionDropdown
                        ariaLabel={tr('admin.templatesPage.actionsForTitle', {
                          title: item.title,
                        })}
                        isDisabled={busy || order.pending}
                        actions={[
                          {
                            key: 'edit',
                            label: tr('common.actions.edit'),
                            onAction: () => openEdit(item),
                          },
                          {
                            key: 'preview',
                            label: tr('admin.templatesPage.preview'),
                            onAction: () =>
                              navigate(`${detailBase}/${item.id}`, {
                                state: { fromList: true, template: item },
                              }),
                          },
                          {
                            key: 'delete',
                            label: tr('common.actions.delete'),
                            isDestructive: true,
                            onAction: async () => {
                              if (
                                !(await Confirm({
                                  title: tr(
                                    'admin.templatesPage.deleteTemplate'
                                  ),
                                  body: tr(
                                    'admin.templatesPage.deleteTitleThisActionCannotBeUndone',
                                    { title: item.title }
                                  ),
                                }))
                              )
                                return
                              void run(async () => {
                                await adminApi(`/templates/${item.id}`, {
                                  method: 'DELETE',
                                })
                              })
                            },
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {!searchInput.pending && !error && items.length > 0 && (
        <PageSelector
          page={page}
          pageSize={pageSize}
          total={total}
          itemLabel="templates"
          singularItemLabel="template"
          isDisabled={busy}
          isLoading={loading}
          onPageChange={(next) => {
            requestVersion.current++
            setLoading(true)
            setPage(next)
          }}
          onPageSizeChange={(size) => {
            if (size === pageSize) return
            requestVersion.current++
            setLoading(true)
            setPageSize(size)
            setPage(1)
          }}
        />
      )}
      <AdminModal
        title={tr('admin.templatesPage.editTemplate')}
        contentKey={editing?.id}
        busy={busy}
        onClose={() => setEditing(null)}
        onSubmit={save}
        size="side"
        isOpen={
          panel.mode === 'edit' && !!panel.item && editing?.id === panel.item.id
        }
        footer={
          hasTemplateChanges ? (
            <>
              <AdminButton
                type="submit"
                isDisabled={
                  busy ||
                  switches.saving ||
                  order.pending ||
                  !hasTemplateChanges ||
                  !title.trim() ||
                  !slugIsValid ||
                  !mediaReady
                }
                isPending={busy}
              >
                {tr('common.actions.saveChanges')}{' '}
              </AdminButton>
              <AdminButton
                tone="neutral"
                isDisabled={busy}
                onPress={() => setEditing(null)}
              >
                {tr('common.actions.cancel')}{' '}
              </AdminButton>
            </>
          ) : null
        }
      >
        <ErrorToast error={error} />
        <section
          className="category-panel-section"
          aria-labelledby="template-properties-title"
        >
          <h3 id="template-properties-title">
            {tr('admin.templatesPage.properties')}
          </h3>
          <div className="category-property-group">
            <TextField
              className="admin-field category-property-row"
              isRequired
              validate={(value) =>
                !value.trim()
                  ? tr('admin.templatesPage.templateNameIsRequired')
                  : null
              }
              isDisabled={busy}
              value={title}
              onChange={(value) => {
                setTitle(value)
                if (slugMode === 'manual') return
                setSlug(value.trim() === editing?.title ? editing.slug ?? slugify(value) : slugify(value))
                setSlugMode(value.trim() === editing?.title ? 'unchanged' : 'title')
              }}
            >
              <Label>{tr('common.fields.title')}</Label>
              <Input maxLength={128} autoFocus />
              <InputError
                label={tr('admin.templatesPage.templateName')}
                maxLength={128}
              />
            </TextField>
            <TextField
              className="admin-field category-property-row"
              isDisabled={busy}
              isRequired
              value={slug}
              validate={() => slugIsValid ? null : tr('admin.templatesPage.invalidUrlSlug')}
              onChange={(value) => {
                setSlug(value)
                setSlugMode('manual')
              }}
            >
              <Label>{tr('admin.templatesPage.urlSlug')}</Label>
              <div className="template-slug-controls">
                <Input />
                <ButtonInline
                  type="button"
                  isDisabled={!title.trim() || busy}
                  onPress={() => {
                    setSlug(slugify(title))
                    setSlugMode('title')
                  }}
                >
                  {tr('admin.templatesPage.useCurrentTitle')}
                </ButtonInline>
              </div>
              <InputError label={tr('admin.templatesPage.urlSlug')} />
            </TextField>
            <TextField
              className="admin-field category-property-row"
              isDisabled={busy}
              value={description}
              onChange={setDescription}
            >
              <Label>{tr('common.fields.description')}</Label>
              <TextArea rows={3} maxLength={512} />
              <InputError
                label={tr('common.fields.description')}
                maxLength={512}
              />
            </TextField>
            <InputTag value={tags} onChange={setTags} isDisabled={busy} />
          </div>
          <div className="category-property-group template-category-property">
            <Select
              label={tr('admin.uploadTemplateDialog.templateType')}
              selectedKey={String(editing?.creation_type ?? 3)}
              onSelectionChange={() => {}}
              isDisabled
              options={[
                { id: '3', label: tr('admin.uploadTemplateDialog.video') },
                { id: '4', label: tr('admin.uploadTemplateDialog.photo') },
              ]}
            />
          </div>
          <div className="category-property-group template-category-property">
            <CategorySelect
              value={categoryId}
              onChange={setCategoryId}
              isDisabled={busy}
            />
          </div>
          <ContentSwitch
            label={tr('admin.templatesPage.publish')}
            value={editPublished}
            onChange={setEditPublished}
            disabled={busy}
          />
          <TemplateMetadataFields
            hideDuration={editing?.creation_type === 4}
            value={metadata}
            isDisabled={busy}
            onChange={(patch) =>
              setMetadata((previous) => ({ ...previous, ...patch }))
            }
          />
        </section>
        {editing && (
          <section className="category-panel-section">
            <h3>{tr('admin.templatesPage.files')}</h3>

            <TemplateFilePicker
              kinds={
                editing.creation_type === 4 ? ['cover'] : ['cover', 'preview']
              }
              required={mediaRequired}
              files={mediaUploads.files}
              urls={{
                cover: mediaRemoved.cover ? '' : editing.cover_file_url,
                preview: mediaRemoved.preview ? '' : editing.preview_file_url,
              }}
              maxBytes={mediaLimits.maxBytes}
              busy={busy}
              progress={mediaUploads.progress}
              errors={mediaUploads.errors}
              onPendingChange={setMediaReading}
              onChange={(kind, file) => {
                if (kind === 'vnt') return
                setMediaRemoved((previous) => ({ ...previous, [kind]: !file }))
                mediaUploads.setFile(kind, file)
              }}
            />
          </section>
        )}

        {editing && (
          <DeletePanelCard
            kind="template"
            isDisabled={busy}
            onPendingChange={setBusy}
            onDelete={() =>
              adminApi(`/templates/${editing.id}`, { method: 'DELETE' })
            }
            onDeleted={async () => {
              try {
                await load()
              } finally {
                setEditing(null)
                setBusy(false)
              }
            }}
          />
        )}
      </AdminModal>
      {!loading && !searchInput.pending && (
        <TemplateBulkActions
          count={selected.size}
          allSelected={allSelected}
          busy={busy || switches.saving || order.pending}
          onSelectAll={selectAll}
          onClear={() => setSelected(new Set())}
          onAction={(action) => {
            void bulkAction(action)
          }}
        />
      )}
      {bulkEdit && (
        <TemplateBulkEditDialog
          field={bulkEdit.field}
          items={bulkEdit.items}
          onClose={() => setBulkEdit(null)}
          onSaved={async (failedIds) => {
            setSelected(new Set(failedIds))
            try {
              await load()
            } catch (cause) {
              setError(
                tr(
                  'admin.templatesPage.changesSavedButTheListCouldNotBeRefreshedStringCause',
                  { stringCause: String(cause) }
                )
              )
            }
          }}
        />
      )}
      <Outlet context={{ onTemplateChanged: load }} />
    </AdminListPage>
  )
}
