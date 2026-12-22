import { useShowcase } from '../layout/ShowcaseContext'
import { TemplateBrowser } from '../templates/list/TemplateBrowser'
import { TopicHeader } from '../shared/TopicHeader'

export function TagDetailPage() {
  const { tagName } = useShowcase()
  const tag = tagName ?? ''
  return (
    <TemplateBrowser
      tagName={tag}
      beforeList={<TopicHeader name={tag} seed={`tag:${tag}`} />}
    />
  )
}
