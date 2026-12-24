import { formatDate } from '../../../../utils/formatDate'
import { SharedOverflowText } from '../../../../components/SharedOverflowText'
import { useNavigate } from 'react-router-dom'
import { ButtonInline } from '../../../../components/ButtonInline'
import { useTableRowMotion } from '../../hooks/useTableRowMotion'
import { showErrorToast } from '../../../../components/Toast/queue'
import { translate as tr, useT } from '../../../../i18n/runtime'
import {
  useTableSort,
  SortLabel,
  type TableColumn,
} from '../../../../components/Table'
import { AdminIcon } from '../../components/AdminIcon'
import { Image } from '../../../../components/Image'
import { PointerSortHandle } from '../../components/SortMode/PointerSortHandle'
import { GripVertical } from 'lucide-react'
import {
  Button as AriaButton,
  Cell,
  Column,
  Row,
  Table,
  TableBody,
  TableHeader,
  useDragAndDrop,
  type Selection,
} from 'react-aria-components'
import ActionDropdown from '../../../../components/ActionDropdown'
import { ImagePreview } from '../../../../components/ImagePreview'
import { TableSwitch } from '../../components/TableSwitch'
import {
  itemImage,
  itemName,
  type ContentKind,
  type ManagedItem,
} from '../../api/content'
import { ContentSelectionCheckbox } from './ContentSelectionCheckbox'
import { moveContent, validHotOrder } from './contentOrder'

export function ContentTable({
  kind,
  motion,
  canSort = true,
  items,
  allItems,
  selection,
  onSelectionChange,
  busy,
  switchSaving,
  ordering,
  onEdit,
  editingId,
  onDelete,
  onChange,
  onSwitchPendingChange,
  onReorder,
}: {
  motion: { ids: number[]; version: number }
  editingId?: number
  canSort?: boolean
  kind: ContentKind
  items: ManagedItem[]
  allItems: ManagedItem[]
  selection: Selection
  onSelectionChange: (value: Selection) => void
  ordering: boolean
  switchSaving: boolean
  busy: boolean
  onEdit: (item: ManagedItem) => void
  onDelete: (ids: number[]) => void
  onSwitchPendingChange: (
    key: string,
    pending: boolean,
    action: boolean
  ) => void
  onChange: (id: number, changes: Record<string, unknown>) => Promise<void>
  onReorder: (items: ManagedItem[]) => Promise<void>
}) {
  const tr = useT()
  const navigate = useNavigate()

  const interactionsLocked = busy || switchSaving
  const collections = kind === 'collections'
  const columns: TableColumn<ManagedItem>[] = [
    {
      id: 'name',
      label: collections
        ? tr('admin.collections.collection')
        : tr('common.fields.name'),
      value: itemName,
    },
    {
      id: 'count',
      label: collections
        ? tr('admin.contentTable.templates')
        : tr('admin.contentTable.target'),
      value: (item) => ('template_count' in item ? item.template_count : ''),
    },
    { id: 'visible', label: tr('admin.bulkContentActions.publish') },
    ...(collections
      ? [
          { id: 'featured', label: tr('admin.collections.hot') },
          { id: 'created_at', label: tr('common.fields.created') },
        ]
      : []),
  ]
  const sorting = useTableSort(columns)
  const displayItems = sorting.sorted(items)
  canSort = canSort && !sorting.descriptor
  const { container: tableRef, highlighted } = useTableRowMotion(motion)
  const commitOrder = async (next: ManagedItem[]) => {
    if (collections && !validHotOrder(next)) {
      showErrorToast(tr('admin.collections.invalidHotOrder'))
      return
    }
    await onReorder(next)
  }
  const { dragAndDropHooks } = useDragAndDrop({
    isDisabled: interactionsLocked || !canSort,
    getItems: (keys) =>
      [...keys].map((key) => ({
        'text/plain': itemName(allItems.find((item) => item.id === key)!),
      })),
    acceptedDragTypes: ['text/plain'],
    getAllowedDropOperations: () => ['move'],
    onReorder: (event) => {
      if (event.target.dropPosition === 'on' || interactionsLocked || !canSort)
        return
      void commitOrder(
        moveContent(
          allItems,
          event.keys,
          Number(event.target.key),
          event.target.dropPosition
        )
      ).catch(() => {})
    },
  })
  return (
    <div
      ref={tableRef}
      className="admin-table-wrap"
      data-ordering={interactionsLocked || undefined}
      role="region"
      aria-label={
        collections
          ? tr('admin.contentTable.collections')
          : tr('admin.contentTable.banners')
      }
      tabIndex={0}
    >
      <Table
        className={`admin-table content-table admin-actions-table ${collections ? 'collections-table' : ''} ${canSort ? 'admin-has-sort-columns' : 'admin-has-selection-column'}`}
        aria-label={
          collections
            ? tr('admin.contentTable.collections')
            : tr('admin.contentTable.banners')
        }
        sortDescriptor={sorting.descriptor}
        onSortChange={(next) =>
          !interactionsLocked && sorting.change(String(next.column))
        }
        selectionMode="multiple"
        selectionBehavior="toggle"
        selectedKeys={selection}
        onSelectionChange={onSelectionChange}
        onRowAction={(key) => {
          const item = items.find((item) => item.id === Number(key))
          if (item && !interactionsLocked && !ordering) onEdit(item)
        }}
        dragAndDropHooks={dragAndDropHooks}
        disabledKeys={busy ? items.map((item) => item.id) : []}
      >
        <TableHeader>
          {canSort && (
            <Column
              className="admin-order-column"
              aria-label={tr('admin.contentTable.order')}
            />
          )}
          <Column className="admin-select-column">
            <ContentSelectionCheckbox
              label={tr('admin.contentTable.selectAllFilteredItems')}
            />
          </Column>
          {columns.map((column, index) => (
            <Column
              key={column.id}
              id={column.id}
              className={`content-${column.id}-column`}
              textValue={column.label}
              isRowHeader={index === 0}
              allowsSorting={column.sort}
            >
              <SortLabel column={column} descriptor={sorting.descriptor} />
            </Column>
          ))}
          <Column className="admin-actions-column">
            <span className="admin-visually-hidden">
              {tr('admin.contentTable.actions')}
            </span>
          </Column>
        </TableHeader>
        <TableBody
          items={displayItems}
          dependencies={[
            allItems,
            selection,
            busy,
            switchSaving,
            ordering,
            canSort,
            editingId,
            highlighted,
            sorting.descriptor,
          ]}
        >
          {(item) => (
            <Row
              id={item.id}
              data-row-id={item.id}
              data-switch-highlight={highlighted.includes(item.id) || undefined}
              textValue={itemName(item)}
              data-clickable={!(interactionsLocked || ordering) || undefined}
              data-editing={editingId === item.id || undefined}
            >
              {canSort && (
                <Cell>
                  <PointerSortHandle
                    id={item.id}
                    disabled={interactionsLocked}
                    selected={
                      new Set(
                        selection === 'all'
                          ? items.map((value) => value.id)
                          : [...selection].map(Number)
                      )
                    }
                    onMove={(ids, target, position) => {
                      void commitOrder(
                        moveContent(allItems, ids, target, position)
                      ).catch(() => {})
                    }}
                  >
                    <AriaButton
                      slot="drag"
                      className="category-drag-handle"
                      aria-label={tr('admin.contentTable.reorderItemNameItem', {
                        itemNameItem: itemName(item),
                      })}
                    >
                      <GripVertical size={16} />
                    </AriaButton>
                  </PointerSortHandle>
                </Cell>
              )}
              <Cell>
                <ContentSelectionCheckbox
                  label={tr('admin.contentTable.selectItemNameItem', {
                    itemNameItem: itemName(item),
                  })}
                />
              </Cell>
              <Cell>
                <div className="admin-template-cell">
                  {collections && (
                    <>
                      <div
                        className="content-table-image content-table-banner"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {itemImage(item) ? (
                          <ImagePreview
                            src={itemImage(item)}
                            alt={itemName(item)}
                            fallback={<AdminIcon name="collections" />}
                          />
                        ) : (
                          <Image
                            className="template-file-media collection-image-placeholder"
                            alt={tr('admin.contentTable.noBannerImage')}
                            fallback={<AdminIcon name="collections" />}
                          />
                        )}
                      </div>
                    </>
                  )}
                  {!collections && itemImage(item) && (
                    <Image src={itemImage(item)} alt="" />
                  )}
                  <span className="content-collection-name">
                    {collections ? (
                      <span className="content-collection-heading">
                        <span
                          className="collection-hot-slot"
                          aria-hidden={!item.featured || undefined}
                        >
                          {item.featured && (
                            <span
                              className="collection-hot-star"
                              aria-label={tr('admin.collections.hot')}
                            >
                              ★
                            </span>
                          )}
                        </span>
                        <SharedOverflowText
                          as="strong"
                          className="admin-table-text"
                          onAction={() => {
                            if (!interactionsLocked && !ordering) onEdit(item)
                          }}
                          text={itemName(item)}
                        />
                      </span>
                    ) : (
                      <SharedOverflowText
                        as="strong"
                        className="admin-table-text"
                        onAction={() => {
                          if (!interactionsLocked && !ordering) onEdit(item)
                        }}
                        text={itemName(item)}
                      />
                    )}
                    {'keyword' in item && (
                      <SharedOverflowText
                        className="content-keyword"
                        onAction={() => {
                          if (!interactionsLocked && !ordering) onEdit(item)
                        }}
                        text={item.keyword}
                      />
                    )}
                  </span>
                </div>
              </Cell>
              <Cell>
                {'template_count' in item ? (
                  item.template_count > 0 ? (
                    <ButtonInline
                      tone="emphasis"
                      onClick={(event) => event.stopPropagation()}
                      onPress={() =>
                        navigate(`/admin/collections/${item.id}/templates`)
                      }
                      aria-label={tr(
                        'admin.contentTable.templateCountTemplatesInItemNameItem',
                        {
                          templateCount: item.template_count,
                          itemNameItem: itemName(item),
                        }
                      )}
                    >
                      {item.template_count}
                    </ButtonInline>
                  ) : (
                    item.template_count
                  )
                ) : (
                  <SharedOverflowText
                    onAction={() => {
                      if (!interactionsLocked && !ordering) onEdit(item)
                    }}
                    text={`${item.target_name} (${item.target_type})`}
                  />
                )}
              </Cell>
              <Cell onClick={(event) => event.stopPropagation()}>
                <TableSwitch
                  aria-label={tr('admin.contentTable.publishItemNameItem', {
                    itemNameItem: itemName(item),
                  })}
                  onPendingChange={(pending, action) =>
                    onSwitchPendingChange(`${item.id}:visible`, pending, action)
                  }
                  isSelected={item.visible}
                  isDisabled={busy || ordering}
                  onCommit={(value) => onChange(item.id, { visible: value })}
                  onError={() => {}}
                />
              </Cell>
              {collections && (
                <Cell onClick={(event) => event.stopPropagation()}>
                  <TableSwitch
                    aria-label={tr('admin.collections.hotName', {
                      itemNameItem: itemName(item),
                    })}
                    onPendingChange={(pending, action) =>
                      onSwitchPendingChange(
                        `${item.id}:featured`,
                        pending,
                        action
                      )
                    }
                    isSelected={item.featured === true}
                    isDisabled={busy || ordering}
                    onCommit={(value) => onChange(item.id, { featured: value })}
                    onError={() => {}}
                  />
                </Cell>
              )}
              {collections && (
                <Cell className="admin-created-cell">
                  {formatDate(
                    'created_at' in item ? item.created_at : undefined
                  )}
                </Cell>
              )}
              <Cell>
                <div className="content-row-actions">
                  <ActionDropdown
                    ariaLabel={tr('admin.contentTable.actionsForItemNameItem', {
                      itemNameItem: itemName(item),
                    })}
                    isDisabled={interactionsLocked || ordering}
                    actions={[
                      {
                        key: 'edit',
                        label: tr('common.actions.edit'),
                        onAction: () => onEdit(item),
                      },
                      {
                        key: 'delete',
                        label: tr('common.actions.delete'),
                        isDestructive: true,
                        onAction: () => onDelete([item.id]),
                      },
                    ]}
                  />
                </div>
              </Cell>
            </Row>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
