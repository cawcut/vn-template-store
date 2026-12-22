import { useStoreIcon } from '../../../hooks/useStoreIcon'
import {
  usePresentationQuery,
  useSettingsQuery,
} from '../query/settingsQueries'
import { useT } from '../../../i18n/runtime'
import { AdminSidePanelProvider } from '../components/AdminSidePanel'
import { Tooltip } from '../../../components/Tooltip'
import { Image } from '../../../components/Image'
import { useEffect, useState, useRef } from 'react'
import { Button, Link, TooltipTrigger } from 'react-aria-components'
import { Outlet, useLocation } from 'react-router-dom'
import vnLogo from '../../../assets/image/vn-logo.png'
import { AdminAccountMenu } from './AdminAccountMenu'
import { AdminIcon } from '../components/AdminIcon'
import './admin-layout.css'

const navigation = [
  {
    path: '/admin/categories',
    labelKey: 'admin.adminLayout.categories',
    icon: 'categories',
  },
  {
    path: '/admin/templates',
    labelKey: 'admin.adminLayout.templates',
    icon: 'templates',
  },
  {
    path: '/admin/collections',
    labelKey: 'admin.adminLayout.collections',
    icon: 'collections',
  },
  {
    path: '/admin/settings',
    labelKey: 'admin.adminLayout.settings',
    icon: 'settings',
  },
] as const
const preferenceKey = 'vn-admin-navigation-expanded'
function readExpanded() {
  if (window.matchMedia('(max-width: 600px)').matches) return false
  try {
    return localStorage.getItem(preferenceKey) !== 'false'
  } catch {
    return true
  }
}
export function AdminLayout() {
  const presentation = usePresentationQuery()
  useStoreIcon(presentation.data?.logo, Boolean(presentation.data))
  const tr = useT()
  const settings = useSettingsQuery()
  useEffect(() => {
    if (!settings.data) return
    document.title =
      settings.data.store_name.trim() || tr('admin.adminLayout.vNTemplateStore')
  }, [settings.data?.store_name, tr])

  const location = useLocation()
  const [expanded, setExpanded] = useState(readExpanded)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)')
    const update = () => setExpanded(readExpanded())
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return (
    <AdminSidePanelProvider>
      <div className={`admin-app${expanded ? '' : ' is-collapsed'}`}>
        <aside
          className="admin-sidebar"
          aria-label={tr('admin.adminLayout.administrationSidebar')}
        >
          <div className="admin-navigation-header">
            {expanded && (
              <Link href="/" className="admin-brand">
                <Image src={vnLogo} alt="" />
                <span>{tr('admin.adminLayout.vNTemplateStore')}</span>
              </Link>
            )}
            <Button
              className="admin-navigation-toggle"
              aria-label={
                expanded
                  ? tr('admin.adminLayout.collapseNavigation')
                  : tr('admin.adminLayout.expandNavigation')
              }
              aria-expanded={expanded}
              aria-controls="admin-navigation"
              onPress={() => {
                const next = !expanded
                setExpanded(next)
                try {
                  if (!window.matchMedia('(max-width: 600px)').matches)
                    localStorage.setItem(preferenceKey, String(next))
                } catch {
                  /* Storage can be unavailable. */
                }
              }}
            >
              <AdminIcon name="toggle" />
            </Button>
          </div>
          <nav
            id="admin-navigation"
            aria-label={tr('admin.adminLayout.adminNavigation')}
          >
            {navigation.map((item) => (
              <NavigationItem
                key={item.path}
                item={item}
                expanded={expanded}
                active={location.pathname.startsWith(item.path)}
                onNavigate={() => {
                  if (window.matchMedia('(max-width: 600px)').matches)
                    setExpanded(false)
                }}
              />
            ))}
          </nav>
          <AdminAccountMenu collapsed={!expanded} />
        </aside>
        {expanded && (
          <Button
            className="admin-mobile-backdrop"
            aria-label={tr('admin.adminLayout.closeNavigation')}
            onPress={() => setExpanded(false)}
          />
        )}
        <main className="admin-main">
          <div className="admin-content">
            <Outlet />
          </div>
        </main>
      </div>
    </AdminSidePanelProvider>
  )
}

function NavigationItem({
  item,
  expanded,
  active,
  onNavigate,
}: {
  item: (typeof navigation)[number]
  expanded: boolean
  active: boolean
  onNavigate: () => void
}) {
  const tr = useT()
  const label = tr(item.labelKey)
  const triggerRef = useRef<HTMLAnchorElement>(null)
  return (
    <TooltipTrigger delay={300} closeDelay={0} isDisabled={expanded}>
      <Link
        ref={triggerRef}
        href={item.path}
        onPress={onNavigate}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={`admin-nav-link${active ? ' is-active' : ''}`}
      >
        <AdminIcon name={item.icon} />
        {expanded && <span>{label}</span>}
      </Link>
      <Tooltip placement="right" triggerRef={triggerRef}>
        {label}
      </Tooltip>
    </TooltipTrigger>
  )
}
