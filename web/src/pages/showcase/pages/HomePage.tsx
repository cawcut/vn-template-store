import { useT } from '../../../i18n/runtime'

import { useLocation, useSearchParams } from 'react-router-dom'
import type { Collection } from '../../../api/showcase'
import { hasShowcaseDebugTarget } from '../../../api/networkDebug'
import { TemplateBrowser } from '../templates/list/TemplateBrowser'
import { HomeCollections } from '../collections/HomeCollections'
import { usePublicResource } from '../hooks/usePublicResource'
import { useShowcase } from '../layout/ShowcaseContext'

export default function HomePage() {
  const tr = useT()

  const location = useLocation()
  const Title = location.pathname.includes('/template/') ? 'h2' : 'h1'
  const [params] = useSearchParams()
  const { searchPending, searchQuery } = useShowcase()
  const discoveryVisible = !searchQuery && !params.has('tag')
  const collections = usePublicResource<{ items: Collection[] }>(
    hasShowcaseDebugTarget('template-list') ? null : 'collections',
    true
  )
  const discoveryFailure = discoveryVisible ? collections.error : undefined
  return (
    <TemplateBrowser
      discoveryFailure={discoveryFailure}
      retryDiscovery={() => {
        collections.retry()
      }}
      beforeList={
        <>
          <header className="showcase-introduction">
            <Title>{tr('showcase.text.makeAVideoWithVNTemplates')}</Title>
            <p>{tr('showcase.text.previewATemplateScanItsQRCodeInTheVNApp')}</p>
          </header>
          {discoveryVisible && !searchPending && !discoveryFailure && (
            <HomeCollections collections={collections.data} />
          )}
        </>
      }
    />
  )
}
