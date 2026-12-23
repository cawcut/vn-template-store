import { Navigate, useLocation, useParams } from 'react-router-dom'
import { templatePath } from '../../../../../src/showcase-routes'
import { ShowcaseNotFound } from '../../../components/ShowcaseNotFound'
import { LoaderBar } from '../../../components/LoaderBar'
import { ShowcaseLoadError } from '../shared/ShowcaseLoadError'
import { useTemplateDetailResource } from '../hooks/useTemplateDetailResource'

export function TemplateShortLinkPage() {
  const { templateId = '' } = useParams()
  const { search, hash } = useLocation()
  const { detail, problem, retry } = useTemplateDetailResource(
    templateId,
    false
  )
  if (problem === 'missing') return <ShowcaseNotFound template />
  if (problem) return <ShowcaseLoadError failure={problem} onRetry={retry} />
  if (!detail) return <LoaderBar isLoading />
  return (
    <Navigate
      replace
      to={{
        pathname: detail.path ?? templatePath(detail.id, detail.title),
        search,
        hash,
      }}
    />
  )
}
