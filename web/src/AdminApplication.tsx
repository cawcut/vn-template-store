import type { TemplateDetail, TemplateDetailLoader } from './api/showcase'
import { adminApi } from './pages/admin/api/client'
import { AdminQueryProvider } from './pages/admin/query/AdminQueryProvider'
import './i18n/adminCatalog'
import { useT } from './i18n/runtime'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { ManagedContentPage } from './pages/admin/pages/content/ManagedContentPage'
import { CollectionTemplatesPage } from './pages/admin/pages/collections/CollectionTemplatesPage'
import { AccountPage } from './pages/admin/pages/account/AccountPage'
import { AdminGuard, AdminProvider } from './pages/admin/auth/AuthProvider'
import { AdminLayout } from './pages/admin/layout/AdminLayout'
import { InitialPasswordPage } from './pages/admin/auth/InitialPasswordPage'
import { LoginPage } from './pages/admin/auth/LoginPage'
import { SettingsPage } from './pages/admin/pages/settings/SettingsPage'
import { CategoriesPage } from './pages/admin/pages/categories/CategoriesPage'
import { TemplatesPage } from './pages/admin/pages/templates/TemplatesPage'
import TemplateDetailPage from './pages/showcase/pages/TemplateDetailPage'

const loadAdminTemplateDetail: TemplateDetailLoader = (id, { signal }) =>
  adminApi<TemplateDetail>(`/templates/${id}`, { signal }, { silent: true })

export default function AdminApplication() {
  const tr = useT()

  return (
    <Routes>
      <Route
        element={
          <AdminQueryProvider>
            <AdminProvider>
              <Outlet />
            </AdminProvider>
          </AdminQueryProvider>
        }
      >
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/admin/change-password"
          element={
            <AdminGuard>
              <InitialPasswordPage />
            </AdminGuard>
          }
        />
        <Route
          path="/admin"
          element={
            <AdminGuard>
              <AdminLayout />
            </AdminGuard>
          }
        >
          <Route index element={<Navigate to="templates" replace />} />
          <Route path="categories" element={<CategoriesPage />}>
            <Route path="add" />
            <Route path=":panelId/edit" />
          </Route>
          <Route path="templates" element={<TemplatesPage />}>
            <Route path="add" />
            <Route path=":panelId/edit" />
            <Route
              path=":templateId"
              element={
                <TemplateDetailPage
                  admin
                  loadTemplate={loadAdminTemplateDetail}
                />
              }
            />
          </Route>
          <Route
            path="collections"
            element={
              <ManagedContentPage key="collections" kind="collections" />
            }
          >
            <Route path="add" />
            <Route path=":panelId/edit" />
          </Route>
          <Route
            path="collections/:collectionId/templates"
            element={<CollectionTemplatesPage />}
          >
            <Route path="add" />
            <Route path=":panelId/edit" />
            <Route
              path=":templateId"
              element={
                <TemplateDetailPage
                  admin
                  loadTemplate={loadAdminTemplateDetail}
                />
              }
            />
          </Route>
          <Route
            path="banners"
            element={<ManagedContentPage key="banners" kind="banners" />}
          >
            <Route path="add" />
            <Route path=":panelId/edit" />
          </Route>
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/:section" element={<SettingsPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route
            path="*"
            element={
              <p role="alert">{tr('admin.adminApplication.pageNotFound')}</p>
            }
          />
        </Route>
      </Route>
    </Routes>
  )
}
