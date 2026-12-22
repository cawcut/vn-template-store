import { translate as tr, useT } from '../../../i18n/runtime'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Button, Dialog, Form } from 'react-aria-components'
import { X } from 'lucide-react'
import { Icon } from '../../../components/Icon'
import './admin-side-panel.css'

type Panel = {
  id: string
  contentKey?: string | number
  title: string
  busy: boolean
  children: ReactNode
  footer: ReactNode
  onSubmit: (event: FormEvent) => void
  onClose: () => void
}
const Context = createContext<{
  update: (panel: Panel) => void
  remove: (id: string) => void
} | null>(null)
export const useAdminSidePanel = () => useContext(Context)

/** One nonmodal shell persists while rows replace their editor content. */
export function AdminSidePanelProvider({ children }: { children: ReactNode }) {
  const tr = useT()

  const [panel, setPanel] = useState<Panel | null>(null)
  const [closing, setClosing] = useState(false)
  const active = useRef<Panel | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const returnFocus = useRef<HTMLElement | null>(null)
  const transition = useRef(0)
  const dialog = useRef<HTMLDivElement | null>(null)
  const update = useCallback((next: Panel) => {
    transition.current++
    clearTimeout(timer.current)
    if (!active.current)
      returnFocus.current = document.activeElement as HTMLElement
    active.current = next
    setPanel(next)
    setClosing(false)
  }, [])
  const remove = useCallback((id: string) => {
    if (active.current?.id !== id) return
    // A completed/unmounted editor must stop locking the list immediately.
    active.current = { ...active.current, busy: false }
    const closingAt = ++transition.current
    clearTimeout(timer.current)
    setClosing(true)
    timer.current = setTimeout(() => {
      if (transition.current !== closingAt || active.current?.id !== id) return
      active.current = null
      setPanel(null)
      const original = returnFocus.current
      const label = original?.getAttribute('aria-label')
      const replacement = label
        ? [...document.querySelectorAll<HTMLElement>('[aria-label]')].find(
            (element) =>
              element.tagName === original?.tagName &&
              element.getAttribute('aria-label') === label
          )
        : undefined
      const target = original?.isConnected ? original : replacement
      target?.focus({ preventScroll: true })
      returnFocus.current = null
    }, 200)
  }, [])
  const api = useMemo(() => ({ update, remove }), [update, remove])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    const protectPendingSave = (event: MouseEvent | KeyboardEvent) => {
      const target = event.target
      if (!active.current?.busy || !(target instanceof Element)) return
      if (
        !dialog.current?.contains(target) &&
        target.closest('tr, [role="row"]')
      ) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    document.addEventListener('click', protectPendingSave, true)
    document.addEventListener('keydown', protectPendingSave, true)
    return () => {
      document.removeEventListener('click', protectPendingSave, true)
      document.removeEventListener('keydown', protectPendingSave, true)
    }
  }, [])
  useEffect(() => {
    if (!panel) return
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.defaultPrevented ||
        active.current?.busy
      )
        return
      // Nested menus, popovers and dialogs own their Escape key.
      if (
        document.querySelector(
          '[data-rac][role="dialog"][aria-modal="true"], [data-rac][role="menu"], [data-rac][role="listbox"]'
        )
      )
        return
      event.preventDefault()
      active.current?.onClose()
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [!!panel])
  useEffect(() => {
    if (panel && !closing) {
      const scroll = dialog.current?.querySelector('form')
      if (scroll) scroll.scrollTop = 0
    }
  }, [panel?.id, panel?.contentKey])
  useEffect(() => {
    if (panel) dialog.current?.focus({ preventScroll: true })
  }, [!!panel])
  return (
    <Context.Provider value={api}>
      {children}
      {panel &&
        createPortal(
          <aside
            className="admin-modal admin-modal-side admin-side-panel"
            data-closing={closing || undefined}
            aria-hidden={closing || undefined}
            inert={closing || undefined}
          >
            <Dialog
              ref={dialog}
              className="admin-modal-dialog"
              aria-label={panel.title}
              aria-busy={panel.busy}
            >
              <header className="admin-modal-header">
                <h2>{panel.title}</h2>
                <Button
                  className="admin-modal-close"
                  aria-label={tr('admin.adminSidePanel.closePanel')}
                  isDisabled={panel.busy}
                  onPress={panel.onClose}
                >
                  <Icon icon={X} />
                </Button>
              </header>
              <Form className="admin-modal-form" onSubmit={panel.onSubmit}>
                <div
                  className="admin-modal-body"
                  key={panel.contentKey ?? panel.id}
                >
                  {panel.children}
                </div>
                {panel.footer && (
                  <footer className="admin-modal-footer">{panel.footer}</footer>
                )}
              </Form>
            </Dialog>
          </aside>,
          document.body
        )}
    </Context.Provider>
  )
}
