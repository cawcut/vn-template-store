import { useT } from '../../../i18n/runtime'

import EmptyResult from '../../../components/EmptyResult'
import { ContentIcon } from '../../../components/ContentIcon'

export function ShowcaseEmptyState({
  page,
}: {
  page: 'templates' | 'collection' | 'topic' | 'collections'
}) {
  const tr = useT()

  return (
    <EmptyResult
      className="showcase-empty"
      icon={
        <ContentIcon
          kind={page === 'collections' ? 'collections' : 'templates'}
        />
      }
      title={tr('common.empty.noTemplatesAvailableYet')}
      description={
        page === 'templates'
          ? tr('common.empty.newTemplatesWillAppearHereOnceTheyRePublished')
          : page === 'collection'
            ? tr('common.empty.thisCollectionDoesnTHaveAnyTemplatesYet')
            : page === 'topic'
              ? tr('common.empty.youCanFindMoreTemplatesInTheVNTemplateStore')
              : undefined
      }
      action={
        page === 'collection' || page === 'topic'
          ? { label: tr('common.feedback.moreTemplates'), href: '/' }
          : undefined
      }
    />
  )
}
