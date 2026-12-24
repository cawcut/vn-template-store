import { trackEvent, cleanPath, pageType } from '../../../analytics/events'
import { useRef } from 'react'
import { useEffect, useState } from 'react'
import { matchesTemplateDetailPath } from '../../../../../src/showcase-routes'
import { useLocation, useParams } from 'react-router-dom'
import {
  Button,
  Dialog,
  Heading,
  Link,
  Modal,
  ModalOverlay,
} from 'react-aria-components'
import { CloseIcon } from '../../../components/PortalTemplateIcons'
import { Button as ActionButton } from '../../../components/Button'
import { ShowcaseNotFound } from '../../../components/ShowcaseNotFound'
import { useT } from '../../../i18n/runtime'
import type { Template, TemplateDetailLoader } from '../../../api/showcase'
import { StandaloneDetailFrame } from '../templates/detail/StandaloneDetailFrame'
import { TemplateMediaPreview } from '../templates/detail/TemplateMediaPreview'
import { TemplateDetailPanel } from '../templates/detail/TemplateDetailPanel'
import { TemplateQRCode } from '../templates/detail/TemplateQRCode'
import { TemplateOpenButton } from '../templates/detail/TemplateOpenButton'
import { useTemplateDetailResource } from '../hooks/useTemplateDetailResource'
import { useTemplateDetailNavigation } from '../hooks/useTemplateDetailNavigation'
import { useTemplateAppActions } from '../hooks/useTemplateAppActions'
export default function TemplateDetailPage({
  admin = false,
  standalone = false,
  loadTemplate,
}: {
  admin?: boolean
  standalone?: boolean
  loadTemplate?: TemplateDetailLoader
}) {
  const { templateId } = useParams()
  return (
    <TemplateDialog
      key={templateId}
      templateId={templateId ?? ''}
      admin={admin}
      standalone={standalone}
      loadTemplate={loadTemplate}
    />
  )
}

function TemplateDialog({
  templateId,
  admin,
  standalone,
  loadTemplate,
}: {
  templateId: string
  standalone: boolean
  admin: boolean
  loadTemplate?: TemplateDetailLoader
}) {
  const tr = useT()
  const location = useLocation()
  const { templateSlug } = useParams()
  const legacyPath = !admin && templateSlug === undefined
  const [interactive, setInteractive] = useState(false)
  useEffect(() => setInteractive(true), [])
  const {
    detail,
    problem: loadProblem,
    loading,
    retry,
  } = useTemplateDetailResource(templateId, admin, loadTemplate)
  const problem =
    !admin &&
    !legacyPath &&
    detail?.path &&
    !matchesTemplateDetailPath(location.pathname, detail.path)
      ? 'missing'
      : loadProblem
  const { close, selectTag } = useTemplateDetailNavigation(
    detail,
    admin,
    legacyPath
  )
  const { openApp, downloadUrl, embeddedHint, setEmbeddedHint, beforeSave } =
    useTemplateAppActions(detail)
  const seed = location.state?.template as Template | undefined
  const summary = detail ?? (seed?.id === Number(templateId) ? seed : undefined)
  const DialogContent = interactive && !standalone ? Dialog : 'section'
  const openVNButton = (className: string) => (
    <TemplateOpenButton
      detail={detail}
      className={className}
      onOpen={openApp}
    />
  )
  const trackedView = useRef('')
  useEffect(() => {
    if (admin || !detail || problem) return
    const key = location.key + ':' + location.pathname
    if (trackedView.current === key) return
    trackedView.current = key
    const source =
      typeof location.state?.analyticsSource === 'string'
        ? cleanPath(location.state.analyticsSource)
        : typeof location.state?.returnTo === 'string'
          ? cleanPath(location.state.returnTo)
          : ''
    const params = {
      template_id: detail.id,
      template_name: detail.title,
      display_mode: standalone ? 'standalone' : 'modal',
      source_page: source,
      source_type: source ? pageType(source) : 'direct',
      card_position: location.state?.cardPosition as number | undefined,
    }
    trackEvent('page_view', { ...params, page_type: 'template' })
    trackEvent('Template_Preview_Open', params)
  }, [
    admin,
    detail,
    problem,
    standalone,
    location.key,
    location.pathname,
    location.state,
  ])
  const content = (
    <DialogContent
      className="showcase-dialog"
      aria-label={
        problem === 'missing'
          ? tr('showcase.templateDetailPage.notFound')
          : undefined
      }
    >
      {!standalone && (
        <Button
          className="showcase-close"
          autoFocus={interactive}
          aria-label={tr('showcase.text.closeTemplateDetails')}
          onPress={close}
        >
          <CloseIcon />
        </Button>
      )}
      {problem === 'missing' ? (
        <ShowcaseNotFound template variant="inline" />
      ) : (
        <>
          <TemplateMediaPreview
            summary={summary}
            seed={seed}
            templateId={templateId}
            interactive={interactive}
            loading={loading}
            problem={problem}
          />
          <TemplateDetailPanel
            summary={summary}
            detail={detail}
            problem={problem}
            loading={loading}
            admin={admin}
            onRetry={retry}
            onSelectTag={selectTag}
            actions={
              detail ? (
                <div className="showcase-app-actions">
                  {openVNButton('showcase-app-open-primary')}
                  <TemplateQRCode
                    detail={detail}
                    interactive={interactive}
                    onBeforeSave={beforeSave}
                  >
                    {embeddedHint && (
                      <div className="showcase-mobile-use">
                        <div className="showcase-app-fallback" role="status">
                          <p>{tr('showcase.app.openInBrowser')}</p>
                          <div className="showcase-app-fallback-actions">
                            <Link href={downloadUrl}>
                              {tr('showcase.app.downloadVN')}
                            </Link>
                          </div>
                        </div>
                      </div>
                    )}
                  </TemplateQRCode>
                </div>
              ) : null
            }
          />
        </>
      )}
    </DialogContent>
  )
  if (standalone && problem === 'missing') return <ShowcaseNotFound template />
  if (standalone)
    return (
      <StandaloneDetailFrame
        detail={detail}
        mobileAction={
          detail && !problem
            ? openVNButton('showcase-app-open-fixed')
            : undefined
        }
      >
        {content}
        {embeddedHint && (
          <ModalOverlay
            data-app-theme="showcase"
            isOpen
            isDismissable
            onOpenChange={(open) => {
              if (!open) setEmbeddedHint(false)
            }}
            className="showcase-overlay"
          >
            <Modal className="showcase-app-browser-hint">
              <Dialog>
                <Heading slot="title">
                  {tr('showcase.app.openInBrowser')}
                </Heading>
                <Link href={downloadUrl}>{tr('showcase.app.downloadVN')}</Link>
                <ActionButton onPress={() => setEmbeddedHint(false)}>
                  {tr('common.actions.close')}
                </ActionButton>
              </Dialog>
            </Modal>
          </ModalOverlay>
        )}
      </StandaloneDetailFrame>
    )
  return interactive ? (
    <ModalOverlay
      data-app-theme="showcase"
      isOpen
      isDismissable
      onOpenChange={(open) => {
        if (!open) close()
      }}
      className="showcase-overlay"
    >
      <Modal className="showcase-modal">{content}</Modal>
    </ModalOverlay>
  ) : (
    <div className="showcase-overlay" data-app-theme="showcase">
      <div className="showcase-modal">{content}</div>
    </div>
  )
}
