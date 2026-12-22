import { isStoreEmail } from '../../../../../../src/store-contact'
import { SettingsField, SettingsSection } from '../../components/SettingsForm'
import { useT } from '../../../../i18n/runtime'

export const informationKeys = [
  'operator',
  'terms',
  'privacy',
  'contact',
] as const
export type StoreInformation = Record<(typeof informationKeys)[number], string>
export function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      /^https?:\/\//i.test(value) &&
      !!url.hostname &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}
export function isSupportContact(value: string) {
  return isHttpUrl(value) || isStoreEmail(value)
}
export function StoreInformationFields({
  value,
  baseline,
  onChange,
}: {
  baseline?: StoreInformation
  value: StoreInformation
  onChange: (key: keyof StoreInformation, value: string) => void
}) {
  const tr = useT()
  return (
    <SettingsSection
      title={tr('admin.settings.storeInformation')}
      description={tr('admin.settings.footerDetails')}
    >
      {informationKeys.map((key) => (
        <SettingsField
          key={key}
          label={tr(`admin.settings.information.${key}`)}
          value={value[key]}
          onChange={(text) => onChange(key, text)}
          maxLength={key === 'operator' ? 64 : 2048}
          placeholder={
            key === 'contact'
              ? tr('admin.settings.supportPlaceholder')
              : tr(`admin.settings.informationPlaceholders.${key}`)
          }
          validate={(text) =>
            text === baseline?.[key] ||
            !text.trim() ||
            key === 'operator' ||
            (key === 'contact'
              ? isSupportContact(text.trim())
              : isHttpUrl(text.trim()))
              ? null
              : tr(
                  key === 'contact'
                    ? 'admin.settings.invalidSupport'
                    : 'admin.settings.invalidUrl'
                )
          }
        />
      ))}
    </SettingsSection>
  )
}
