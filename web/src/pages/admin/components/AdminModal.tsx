import { LoadingSkeleton } from '../../../components/LoadingSkeleton'
import { translate as tr, useT } from '../../../i18n/runtime'
import { X } from 'lucide-react'
import { Icon } from '../../../components/Icon'
import {
  Children,
  Fragment,
  isValidElement,
  useId,
  useCallback,
  useState,
  type CSSProperties,
  useLayoutEffect,
  useMemo,
  type FormEvent,
  type ReactNode,
} from 'react'
import { useAdminSidePanel } from './AdminSidePanel'
import {
  Button,
  Dialog,
  Form,
  Modal,
  ModalOverlay,
} from 'react-aria-components'
import './admin-modal.css'
import './admin-side-form.css'

/** Keep visual order and keyboard order consistent across footer variants. */
function orderFooterActions(footer: ReactNode): ReactNode {
  const flatten = (children: ReactNode): ReactNode[] =>
    Children.toArray(children).flatMap((child) =>
      isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
        ? flatten(child.props.children)
        : [child]
    )
  const actions = flatten(footer)
  const rank = (child: ReactNode) =>
    Number(
      isValidElement<{ type?: string }>(child) && child.props.type === 'submit'
    )
  actions.sort((a, b) => rank(a) - rank(b))
  return actions.length ? actions : null
}

export function AdminModal({
  isOpen = true,
  title,
  busy = false,
  isLoading = false,
  onClose,
  onSubmit,
  children,
  footer,
  size = 'small',
  contentKey,
  className = '',
  stableTop = false,
}: {
  stableTop?: boolean
  className?: string
  contentKey?: string | number
  isOpen?: boolean
  title: string
  busy?: boolean
  isLoading?: boolean
  onClose: () => void
  onSubmit: (event: FormEvent) => void
  children: ReactNode
  footer: ReactNode
  size?: 'small' | 'medium' | 'side'
}) {
  const tr = useT()

  const [initialHeight, setInitialHeight] = useState<number | null>(null)
  const measureModal = useCallback(
    (node: HTMLDivElement | null) => {
      if (stableTop)
        setInitialHeight(node ? node.getBoundingClientRect().height : null)
    },
    [stableTop]
  )
  const orderedFooter = useMemo(() => orderFooterActions(footer), [footer])
  const titleId = useId()
  const sidePanel = useAdminSidePanel()
  useLayoutEffect(() => {
    if (size === 'side' && sidePanel && isOpen)
      sidePanel.update({
        id: titleId,
        contentKey,
        title,
        busy,
        onClose,
        onSubmit,
        children: isLoading ? <LoadingSkeleton layout="panel" /> : children,
        footer: isLoading ? null : orderedFooter,
      })
    else if (size === 'side') sidePanel?.remove(titleId)
  }, [
    size,
    sidePanel,
    isOpen,
    titleId,
    contentKey,
    title,
    busy,
    isLoading,
    onClose,
    onSubmit,
    children,
    orderedFooter,
  ])
  useLayoutEffect(
    () => () => {
      if (size === 'side') sidePanel?.remove(titleId)
    },
    [size, sidePanel, titleId]
  )
  if (size === 'side' && sidePanel) return null
  return (
    <ModalOverlay
      isOpen={isOpen}
      isDismissable={!busy}
      isKeyboardDismissDisabled={busy}
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
      className="admin-modal-overlay"
      data-stable-top={(stableTop && initialHeight !== null) || undefined}
      style={
        stableTop && initialHeight !== null
          ? ({
              '--admin-modal-initial-height': `${initialHeight}px`,
            } as CSSProperties)
          : undefined
      }
    >
      <Modal
        ref={measureModal}
        className={`admin-modal admin-modal-${size} ${className}`}
      >
        <Dialog
          className="admin-modal-dialog"
          aria-busy={busy}
          aria-labelledby={titleId}
        >
          <header className="admin-modal-header">
            <h2 id={titleId}>{title}</h2>
            <Button
              className="admin-modal-close"
              aria-label={tr('admin.adminModal.closeDialog')}
              isDisabled={busy}
              onPress={onClose}
            >
              <Icon icon={X} />
            </Button>
          </header>
          <Form onSubmit={onSubmit} className="admin-modal-form">
            <div className="admin-modal-body">
              {isLoading ? <LoadingSkeleton layout="panel" /> : children}
            </div>
            {!isLoading && orderedFooter && (
              <footer className="admin-modal-footer">{orderedFooter}</footer>
            )}
          </Form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
