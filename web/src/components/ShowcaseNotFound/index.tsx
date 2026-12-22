import { ShowcasePage } from '../ShowcasePage'
import EmptyResult from '../EmptyResult'
import { useT } from '../../i18n/runtime'
import './styles.css'

/** Shared missing-content state for Showcase pages and preview dialogs. */
export function ShowcaseNotFound({
  template = false,
  variant = 'page',
  title,
  description,
}: {
  template?: boolean
  variant?: 'page' | 'inline'
  title?: string
  description?: string
}) {
  const tr = useT()
  const content = (
    <EmptyResult
      className={
        variant === 'inline'
          ? 'showcase-load-error showcase-missing-template'
          : undefined
      }
      action={{ label: tr('common.feedback.moreTemplates'), href: '/' }}
      headingTag={variant === 'page' ? 'h1' : 'h2'}
      icon={null}
      title={
        title ??
        tr(
          template
            ? 'showcase.templateDetailPage.notFound'
            : 'common.error.pageNotFound'
        )
      }
      description={
        description ??
        tr(
          template
            ? 'showcase.templateDetailPage.notFoundDescription'
            : 'common.error.pageNotFoundDescription'
        )
      }
    />
  )
  return variant === 'inline' ? (
    content
  ) : (
    <ShowcasePage className="showcase-not-found">{content}</ShowcasePage>
  )
}
