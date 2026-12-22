import { LoadingDots } from '../LoadingDots'
import { translate as tr, useT } from '../../i18n/runtime'
import {
  X,
  ZoomIn,
  ZoomOut,
  Maximize,
  Minimize,
  RotateCw,
  RotateCcw,
  ImageOff,
} from 'lucide-react'
import { Icon } from '../Icon'
import Lightbox from 'yet-another-react-lightbox'
import Zoom from 'yet-another-react-lightbox/plugins/zoom'
import Fullscreen from 'yet-another-react-lightbox/plugins/fullscreen'
import Rotate from 'yet-another-react-lightbox/plugins/rotate'
import { Button } from 'react-aria-components'
import 'yet-another-react-lightbox/styles.css'
import './styles.css'

export default function ImageLightbox({
  src,
  alt,
  portalRoot,
  onClose,
}: {
  src: string
  alt: string
  portalRoot: HTMLElement
  onClose: () => void
}) {
  const tr = useT()

  return (
    <Lightbox
      open
      close={onClose}
      slides={[{ src, alt }]}
      plugins={[Zoom, Fullscreen, Rotate]}
      className="admin-image-lightbox"
      portal={{
        root: portalRoot,
        container: {
          'data-react-aria-top-layer': true,
          onKeyDown: (event) => {
            if (event.key === 'Escape') event.stopPropagation()
          },
          onKeyUp: (event) => {
            if (event.key === 'Escape') event.stopPropagation()
          },
          onClick: (event) => event.stopPropagation(),
        } as React.HTMLAttributes<HTMLDivElement>,
      }}
      carousel={{
        finite: true,
        imageFit: 'contain',
        padding: '64px',
        preload: 0,
      }}
      controller={{ closeOnBackdropClick: true }}
      zoom={{ scrollToZoom: true, maxZoomPixelRatio: 4 }}
      toolbar={{ buttons: ['zoom', 'fullscreen', 'rotate', 'close'] }}
      render={{
        iconZoomIn: () => <Icon icon={ZoomIn} />,
        iconZoomOut: () => <Icon icon={ZoomOut} />,
        iconEnterFullscreen: () => <Icon icon={Maximize} />,
        iconExitFullscreen: () => <Icon icon={Minimize} />,
        iconRotateClockwise: () => <Icon icon={RotateCw} />,
        iconRotateCounterClockwise: () => <Icon icon={RotateCcw} />,
        iconLoading: () => <LoadingDots />,
        iconError: () => <Icon icon={ImageOff} />,
        buttonPrev: () => null,
        buttonNext: () => null,
        buttonClose: () => (
          <Button
            className="admin-image-preview-close"
            aria-label={tr('common.media.closeImagePreview')}
            onPress={onClose}
          >
            <Icon icon={X} />
          </Button>
        ),
      }}
    />
  )
}
