import { useEffect, useRef, useState } from 'react'
import { Share2 } from 'lucide-react'
import {
  Button,
  DialogTrigger,
  Modal,
  ModalOverlay,
  Popover,
} from 'react-aria-components'
import { Icon } from '../../../../components/Icon'
import { useT } from '../../../../i18n/runtime'
import type { TemplateDetail } from '../../../../api/showcase'
import { templateShareUrl } from '../../../../utils/templateShare'
import { TemplatePosterContent } from './TemplatePosterContent'
import { TemplateShareContent } from './TemplateShareContent'
import './TemplateShareButton.css'

export function TemplateShareButton({
  detail,
  admin = false,
}: {
  detail: TemplateDetail
  admin?: boolean
}) {
  const tr = useT()
  const trigger = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(0)
  const [open, setOpen] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [url, setUrl] = useState('')
  const [poster, setPoster] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)')
    const update = () => setMobile(media.matches)
    update()
    media.addEventListener('change', update)
    return () => {
      media.removeEventListener('change', update)
      window.cancelAnimationFrame(restoreFocus.current)
    }
  }, [])
  function changeOpen(next: boolean) {
    window.cancelAnimationFrame(restoreFocus.current)
    if (next) setUrl(templateShareUrl(detail, window.location, admin))
    if (!next) {
      setPoster(false)
      // Switching between the anchored menu and centered poster replaces a
      // focus scope. Always restore to the persistent preview Share trigger.
      restoreFocus.current = window.requestAnimationFrame(() =>
        trigger.current?.focus({ preventScroll: true })
      )
    }
    setOpen(next)
  }
  return (
    <DialogTrigger isOpen={open} onOpenChange={changeOpen}>
      <Button ref={trigger} className="showcase-share">
        <Icon icon={Share2} size="var(--space-16)" color="currentColor" />
        {tr('showcase.preview.share')}
      </Button>
      {mobile || poster ? (
        <ModalOverlay
          className={`template-share-overlay${poster ? ' template-poster-overlay' : ''}`}
          isDismissable
          data-app-theme="showcase"
        >
          <Modal
            className={`template-share-sheet${poster ? ' template-poster-sheet' : ''}`}
          >
            {poster ? (
              <TemplatePosterContent
                detail={detail}
                mobile={mobile}
                onBack={() => setPoster(false)}
              />
            ) : (
              <TemplateShareContent
                detail={detail}
                url={url}
                onCreatePoster={() => setPoster(true)}
              />
            )}
          </Modal>
        </ModalOverlay>
      ) : (
        <Popover
          className="template-share-popover"
          placement="bottom end"
          offset={12}
          data-app-theme="showcase"
        >
          <TemplateShareContent
            detail={detail}
            url={url}
            onCreatePoster={() => setPoster(true)}
          />
        </Popover>
      )}
    </DialogTrigger>
  )
}
