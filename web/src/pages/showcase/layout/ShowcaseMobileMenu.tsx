import { useEffect, useState } from 'react'
import {
  Button,
  Dialog,
  DialogTrigger,
  Link,
  Modal,
  ModalOverlay,
} from 'react-aria-components'
import { Menu, X } from 'lucide-react'
import { imageSource } from '../../../components/Image/cache'
import { useT } from '../../../i18n/runtime'
import { LocaleSwitcher } from './LocaleSwitcher'
import vnLogo from '../../../assets/image/vn-logo.png'
import type { ShowcaseHeaderModel } from '../hooks/useShowcaseLayout'
import './ShowcaseMobileMenu.css'

export function ShowcaseMobileMenu({ model }: { model: ShowcaseHeaderModel }) {
  const tr = useT()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 680px)')
    const resize = () => {
      if (!query.matches) setOpen(false)
    }
    query.addEventListener('change', resize)
    return () => query.removeEventListener('change', resize)
  }, [])
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Button
        className="showcase-mobile-menu-trigger"
        aria-label={tr('showcase.navigation.openMenu')}
      >
        <Menu size={24} aria-hidden="true" />
      </Button>
      <ModalOverlay className="showcase-mobile-menu-overlay" isDismissable>
        <Modal className="showcase-mobile-menu-modal">
          <Dialog
            className="showcase-mobile-menu-dialog"
            aria-label={tr('showcase.text.browse')}
          >
            {({ close }) => (
              <>
                <div className="showcase-mobile-menu-header">
                  <Link href="/" onPress={close}>
                    <img
                      className="showcase-mobile-menu-logo"
                      src={imageSource(model.logo || vnLogo)}
                      decoding="sync"
                      loading="eager"
                      alt={model.store}
                      width={36}
                      height={36}
                    />
                  </Link>
                  <div className="showcase-mobile-menu-actions">
                    <LocaleSwitcher siteLanguage={model.siteLanguage} />
                    <Button
                      className="showcase-mobile-menu-close"
                      onPress={close}
                      aria-label={tr('common.actions.close')}
                    >
                      <X size={24} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                <nav
                  className="showcase-mobile-menu-links"
                  aria-label={tr('showcase.text.browse')}
                >
                  <Link
                    href="/how-to-use"
                    aria-current={model.guide ? 'page' : undefined}
                    onPress={close}
                  >
                    {tr('showcase.guide.title')}
                  </Link>
                  <Link
                    href="https://vlognow.me/download"
                    target="_blank"
                    rel="noopener noreferrer"
                    onPress={close}
                  >
                    {tr('showcase.footer.downloadVN')}
                  </Link>
                </nav>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  )
}
