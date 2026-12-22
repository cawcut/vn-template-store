import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { Button, Link } from 'react-aria-components'
import { Download } from 'lucide-react'
import { Icon } from '../../../../components/Icon'
import type { TemplateDetail } from '../../../../api/showcase'
import { useT } from '../../../../i18n/runtime'
import { saveQRImage } from '../../../../utils/qrImage'
import { vnPlatform, VN_DOWNLOAD } from '../../../../utils/vnApp'
export function TemplateQRCode({
  detail,
  interactive,
  onBeforeSave,
  children,
}: {
  detail: TemplateDetail
  interactive: boolean
  onBeforeSave: () => void
  children?: ReactNode
}) {
  const tr = useT()
  const appInstructionsId = useId()
  const [qrSaveImage, setQRSaveImage] = useState('')
  const qrImageExportRef = useRef<HTMLElement>(null)
  const qrSaveButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (qrSaveImage) {
      qrImageExportRef.current?.focus({ preventScroll: true })
      qrImageExportRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [qrSaveImage])
  const qrCodeRef = useRef<HTMLCanvasElement>(null)
  return (
    <div className="showcase-app">
      <div
        className="showcase-app-qr-link"
        role="img"
        aria-label={tr('showcase.app.qrImage')}
      >
        {!interactive ? (
          <QRCodeSVG
            className="showcase-app-qr"
            value={detail.app_link}
            size={512}
            marginSize={4}
            style={{ width: '100%', height: 'auto' }}
            aria-hidden="true"
          />
        ) : (
          <QRCodeCanvas
            ref={qrCodeRef}
            className="showcase-app-qr"
            value={detail.app_link}
            size={512}
            marginSize={4}
            style={{ width: '100%', height: 'auto' }}
            aria-hidden="true"
          />
        )}
      </div>
      <div className="showcase-app-guide">
        <strong className="showcase-desktop-scan">
          {tr('showcase.text.useVNAppToScan')}
        </strong>
        <ol className="showcase-desktop-scan" id={appInstructionsId}>
          <li>{tr('showcase.text.openTheVNApp')}</li>
          <li>{tr('showcase.text.scanTheQRCode')}</li>
          <li>{tr('showcase.text.addYourOwnPhotosAndVideos')}</li>
        </ol>
        <Button
          className="showcase-app-save"
          ref={qrSaveButtonRef}
          onPress={() => {
            const qrCode = qrCodeRef.current
            if (!qrCode) return
            onBeforeSave()
            setQRSaveImage('')
            const image = qrCode.toDataURL('image/png')
            void saveQRImage(image, `vn-template-${detail.id}-qr.png`, {
              ios:
                vnPlatform(navigator.userAgent, navigator.maxTouchPoints) ===
                'ios',
              canShare: navigator.canShare?.bind(navigator),
              share: navigator.share?.bind(navigator),
              download: (url, filename) => {
                const download = document.createElement('a')
                download.href = url
                download.download = filename
                download.click()
              },
            }).then((result) => {
              if (result === 'preview') setQRSaveImage(image)
            })
          }}
        >
          <Icon icon={Download} size="16px" color="currentColor" />
          {tr('showcase.text.saveQRCode')}
        </Button>
      </div>
      {qrSaveImage && (
        <section
          className="showcase-qr-image-export"
          ref={qrImageExportRef}
          tabIndex={-1}
          aria-label={tr('showcase.app.qrImage')}
        >
          <p>{tr('showcase.app.saveToPhotosHelp')}</p>
          <img src={qrSaveImage} alt={tr('showcase.app.qrImage')} />
          <Button
            onPress={() => {
              setQRSaveImage('')
              qrSaveButtonRef.current?.focus()
            }}
          >
            {tr('common.actions.close')}
          </Button>
        </section>
      )}
      <div className="showcase-app-download">
        <span>{tr('showcase.app.downloadHelp')}</span>
        <Link href={VN_DOWNLOAD} target="_blank" rel="noopener noreferrer">
          {tr('showcase.app.downloadVN')}
        </Link>
      </div>
      {children}
    </div>
  )
}
