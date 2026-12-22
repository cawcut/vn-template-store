import { SearchInput } from '../../../components/SearchInput'
import { TagSuggestions } from '../../../components/TagSuggestions'
import type { ShowcaseHeaderModel } from '../hooks/useShowcaseLayout'
export function ShowcaseSearch({
  model,
}: {
  model: ShowcaseHeaderModel['search']
}) {
  if (!model.visible) return null
  return (
    <div className="showcase-search-slot">
      {model.available && (
        <SearchInput
          inputRef={model.inputRef}
          {...model.input}
          appearance="showcase"
          placeholder={model.placeholder}
          maxLength={64}
        />
      )}
      {model.available && !model.directory && (
        <TagSuggestions
          value={model.input.value}
          inputRef={model.inputRef}
          onSelect={model.onSelectTag}
        />
      )}
    </div>
  )
}
