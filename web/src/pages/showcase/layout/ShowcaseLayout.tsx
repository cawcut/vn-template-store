import { ShowcaseAnalytics } from '../../../analytics/ShowcaseAnalytics'
import { Outlet } from 'react-router-dom'
import { ShowcaseNotFound } from '../../../components/ShowcaseNotFound'
import { OverlayScrollArea } from '../../../components/OverlayScrollArea'
import { useT } from '../../../i18n/runtime'
import { ShowcaseContext } from './ShowcaseContext'
import { ShowcaseHeader } from './ShowcaseHeader'
import { ShowcaseMetadata } from './ShowcaseMetadata'
import { StoreFooter } from './StoreFooter'
import { useShowcaseLayout } from '../hooks/useShowcaseLayout'
import '../styles/index.css'
import '../collections/collections.css'
export function ShowcaseLayout() {
  const tr = useT()
  const model = useShowcaseLayout()
  return (
    <ShowcaseContext value={model.context}>
      <ShowcaseMetadata {...model.metadata} />
      <ShowcaseAnalytics />
      <ShowcaseHeader model={model.header} />
      <OverlayScrollArea
        className="showcase-scroll"
        ref={model.scrollArea}
        label={tr('showcase.scrollbars.pageScroll')}
      >
        {model.unavailable ? (
          <ShowcaseNotFound
            title={tr('showcase.availability.title')}
            description={tr('showcase.availability.description')}
          />
        ) : model.missing ? (
          <ShowcaseNotFound />
        ) : (
          <Outlet context={model.store} />
        )}
        <StoreFooter data={model.storeResource.data} />
      </OverlayScrollArea>
    </ShowcaseContext>
  )
}
