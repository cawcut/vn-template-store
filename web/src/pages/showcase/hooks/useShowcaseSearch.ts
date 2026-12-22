import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { staticData } from '../../../api/staticData'
import { useApiSearch } from '../../../hooks/useApiSearch'
import { tagPath } from '../../../../../src/showcase-routes'
export function useShowcaseSearch({
  scope,
  directory,
  missing,
}: {
  scope: string
  directory: boolean
  missing: boolean
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const searchInput = useRef<HTMLInputElement>(null)
  const draftScope = useRef(scope)
  const drafts = useRef(new Map<string, { query: string; value: string }>())
  const [searchReadyScopes, setSearchReadyScopes] = useState(
    () =>
      new Set<string>(
        staticData()?.list?.items.length ||
        (directory && staticData()?.resources.collections)
          ? [scope]
          : []
      )
  )
  const setSearchAvailable = useCallback(
    (available: boolean) => {
      setSearchReadyScopes((ready) => {
        if (ready.has(scope) === available) return ready
        const next = new Set(ready)
        if (available) next.add(scope)
        else next.delete(scope)
        return next
      })
    },
    [scope]
  )
  const [queries, setQueries] = useState(
    () => new Map<string, string>([[scope, params.get('q') ?? '']])
  )
  const query = queries.get(scope) ?? ''
  const setSearchQuery = useCallback(
    (value: string) => {
      setQueries((previous) =>
        previous.get(scope) === value
          ? previous
          : new Map(previous).set(scope, value)
      )
    },
    [scope]
  )
  // Accept old shared links once, then keep search text in this layout only.
  useLayoutEffect(() => {
    if (!params.has('q')) return
    setSearchQuery(params.get('q') ?? '')
    const next = new URLSearchParams(params)
    next.delete('q')
    setParams(next, { replace: true, state: location.state })
  }, [params, setParams, setSearchQuery, location.state])
  useEffect(() => {
    if (query.trim() && /\/page\/\d+$/.test(location.pathname))
      void navigate(
        location.pathname.replace(/\/page\/\d+$/, '') + location.search,
        {
          replace: true,
          state: location.state,
        }
      )
  }, [query, location.pathname, navigate, location.state])
  const showSearch = !missing && searchReadyScopes.has(scope)
  const search = useApiSearch(
    query,
    scope,
    (value) => {
      if (!directory && value.startsWith('#')) {
        if (value.replace(/^#+/, '').trim()) void navigate(tagPath(value))
        return
      }
      const draft = drafts.current.get(scope)
      if (draft) drafts.current.set(scope, { ...draft, query: value })
      setSearchQuery(value)
    },
    !directory
  )
  useLayoutEffect(() => {
    if (draftScope.current === scope) return
    draftScope.current = scope
    const remembered = drafts.current.get(scope)
    if (remembered?.query === query) search.onChange(remembered.value)
  }, [scope, query])
  return {
    query,
    showSearch,
    inputRef: searchInput,
    setSearchAvailable,
    pending: search.pending,
    setSearchQuery: (value: string) =>
      value === '' ? search.onClear() : setSearchQuery(value),
    input: {
      ...search,
      onChange: (value: string) => {
        drafts.current.set(scope, { query, value })
        search.onChange(value)
      },
      onClear: () => {
        drafts.current.set(scope, { query: '', value: '' })
        search.onClear()
      },
    },
    onSelectTag: (tag: string) => {
      search.onChange(tag)
      void navigate(tagPath(tag))
    },
  }
}
