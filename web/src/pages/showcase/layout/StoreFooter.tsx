import { Link } from 'react-aria-components'
import type { StoreProfile } from '../../../api/showcase'
import { useT } from '../../../i18n/runtime'
import { LocaleSwitcher } from './LocaleSwitcher'

import { Image } from '../../../components/Image'
import vnLogo from '../../../../assets/svg/logo-white.svg'

export function StoreFooter({ data }: { data?: StoreProfile }) {
  const tr = useT()
  if (!data) return null
  const store =
    data.store_name?.trim() || tr('showcase.showcaseLayout.vNTemplateStore')
  return (
    <footer className="showcase-footer">
      <div className="showcase-footer-content">
        <div className="showcase-footer-brand">
          <Image
            className={data.logo ? undefined : 'showcase-footer-default-logo'}
            src={data.logo || vnLogo}
            alt=""
            width={36}
            height={36}
          />
          <div className="showcase-footer-identity">
            <strong>{store}</strong>
          </div>
        </div>

        {data.operator?.trim() && (
          <span className="showcase-footer-operator">
            {tr('showcase.footer.operatedBy', {
              operator: data.operator.trim(),
            })}
          </span>
        )}
        <div className="showcase-footer-actions">
          <LocaleSwitcher variant="footer" siteLanguage={data.site_language} />
        </div>
        <nav aria-label={tr('showcase.text.storeInformation')}>
          <Link
            href="https://vlognow.me/help/templates/template-store"
            target="_blank"
            rel="noopener noreferrer"
          >
            {tr('showcase.guide.title')}
          </Link>
          {data.terms && (
            <Link href={data.terms} target="_blank" rel="noopener noreferrer">
              {tr('showcase.footer.terms')}
            </Link>
          )}
          {data.privacy && (
            <Link href={data.privacy} target="_blank" rel="noopener noreferrer">
              {tr('showcase.footer.privacy')}
            </Link>
          )}
          {data.contact && (
            <Link
              href={
                /^https?:\/\//i.test(data.contact) ||
                /^mailto:/i.test(data.contact)
                  ? data.contact
                  : `mailto:${data.contact}`
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              {tr('showcase.footer.support')}
            </Link>
          )}
        </nav>
      </div>
    </footer>
  )
}
