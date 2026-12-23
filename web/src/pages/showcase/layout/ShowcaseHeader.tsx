import { Link } from 'react-aria-components'
import { ShowcaseButton } from '../../../components/ShowcaseButton'
import { Image } from '../../../components/Image'
import vnLogo from '../../../assets/image/vn-logo.png'
import { useT } from '../../../i18n/runtime'
import { ShowcaseMobileMenu } from './ShowcaseMobileMenu'
import { LocaleSwitcher } from './LocaleSwitcher'
import { ShowcaseSearch } from './ShowcaseSearch'
import type { ShowcaseHeaderModel } from '../hooks/useShowcaseLayout'
export function ShowcaseHeader({ model }: { model: ShowcaseHeaderModel }) {
  const tr = useT()
  return (
    <header className="showcase-header">
      <div className="showcase-header-content">
        <Link href="/" className="showcase-brand">
          <Image src={model.logo || vnLogo} alt="" width={36} height={36} />
          <span className="showcase-store-name">{model.store}</span>
        </Link>
        <nav
          className="showcase-navigation"
          aria-label={tr('showcase.text.browse')}
        >
          <Link
            href={model.templatesHref}
            aria-current={
              !model.about && !model.collections ? 'page' : undefined
            }
          >
            {tr('showcase.text.templates')}
          </Link>
          <Link
            href={model.collectionsHref}
            aria-current={model.collections ? 'page' : undefined}
          >
            {tr('showcase.text.collections')}
          </Link>
        </nav>
        <ShowcaseSearch model={model.search} />
        <div className="showcase-header-actions">
          <ShowcaseButton
            variant="secondary"
            size="sm"
            href="/how-to-use"
            className="showcase-header-guide"
            aria-current={model.guide ? 'page' : undefined}
          >
            {tr('showcase.guide.title')}
          </ShowcaseButton>
          <LocaleSwitcher siteLanguage={model.siteLanguage} />
          <ShowcaseButton
            size="sm"
            className="showcase-header-download"
            href="https://vlognow.me/download"
            target="_blank"
            rel="noopener noreferrer"
          >
            {tr('showcase.footer.downloadVN')}
          </ShowcaseButton>
          <ShowcaseMobileMenu model={model} />
        </div>
      </div>
    </header>
  )
}
