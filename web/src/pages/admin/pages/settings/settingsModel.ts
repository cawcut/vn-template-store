import { translate as tr, useT } from '../../../../i18n/runtime'

export const settingsSections = () =>
  [
    {
      group: tr('admin.settings.store'),
      id: 'general',
      label: tr('admin.settings.general'),
      icon: 'store',
    },
    {
      group: tr('admin.settings.store'),
      id: 'media-optimization',
      label: tr('admin.settings.mediaOptimization'),
      icon: 'media',
    },
    {
      group: tr('admin.settings.store'),
      id: 'software-updates',
      label: tr('admin.settings.softwareUpdates'),
      icon: 'download',
    },
    {
      group: tr('admin.settings.integrations'),
      id: 'vn-app',
      label: tr('admin.settings.vNAppConnection'),
      icon: 'app',
    },
    {
      group: tr('admin.settings.integrations'),
      id: 'api',
      label: tr('admin.settings.aPIMCP'),
      icon: 'code',
    },
  ] as const
export type SettingsSectionId = ReturnType<
  typeof settingsSections
>[number]['id']
export const lastSettingsKey = 'vn-admin-settings-last-route'
export function lastSettingsSection(): SettingsSectionId {
  try {
    const stored = sessionStorage.getItem(lastSettingsKey)
    return (
      settingsSections().find((item) => item.id === stored)?.id ?? 'general'
    )
  } catch {
    return 'general'
  }
}
