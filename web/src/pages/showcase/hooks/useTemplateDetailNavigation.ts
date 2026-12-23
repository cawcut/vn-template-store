import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { TemplateDetail } from '../../../api/showcase'
import {
  collectionPath,
  isShowcasePath,
  matchesTemplateDetailPath,
  namedCollectionPath,
  tagPath,
} from '../../../../../src/showcase-routes'

export function useTemplateDetailNavigation(
  detail: TemplateDetail | undefined,
  admin: boolean,
  legacyPath: boolean
) {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (admin || !detail?.path) return
    if (!legacyPath && !matchesTemplateDetailPath(location.pathname, detail.path)) return
    const params = new URLSearchParams(location.search)
    const legacyKeys = [
      'collection_name',
      'collection_id',
      'tag',
      'q',
      'category_id',
    ]
    const hasLegacyParams = legacyKeys.some((key) => params.has(key))
    if (detail.path === location.pathname && !hasLegacyParams) return

    const collectionName = params.get('collection_name')
    const collection = params.get('collection_id')
    const tag = params.get('tag')
    let returnTo = location.state?.returnTo as string | undefined
    if (!returnTo && hasLegacyParams) {
      params.delete('collection_name')
      params.delete('collection_id')
      params.delete('tag')
      const base = collectionName
        ? namedCollectionPath(collectionName)
        : collection
          ? collectionPath(collection)
          : tag
            ? tagPath(tag)
            : '/'
      returnTo = base + (params.size ? `?${params}` : '')
    }
    const detailParams = new URLSearchParams(location.search)
    for (const key of legacyKeys) detailParams.delete(key)
    void navigate(
      {
        pathname: detail.path,
        search: hasLegacyParams ? detailParams.toString() : location.search,
        hash: location.hash,
      },
      { replace: true, state: { ...location.state, returnTo } }
    )
  }, [
    admin,
    detail?.path,
    legacyPath,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    location.state,
  ])

  function close() {
    if (admin) {
      if (location.state?.fromList) void navigate(-1)
      else
        void navigate(location.pathname.replace(/\/[^/]+$/, ''), {
          replace: true,
        })
      return
    }
    if (location.state?.fromList) void navigate(-1)
    else if (
      typeof location.state?.returnTo === 'string' &&
      isShowcasePath(location.state.returnTo.split(/[?#]/)[0])
    ) {
      void navigate(location.state.returnTo, { replace: true })
    } else {
      const query = new URLSearchParams(location.search)
      const collection = query.get('collection_id')
      const collectionName = query.get('collection_name')
      if (collectionName) {
        query.delete('collection_name')
        void navigate(namedCollectionPath(collectionName, query), {
          replace: true,
        })
        return
      }
      const tag = query.get('tag')
      if (!collection && tag) query.delete('tag')
      void navigate(
        {
          pathname: collection
            ? collectionPath(collection)
            : tag
              ? tagPath(tag)
              : '/',
          search: query.toString(),
        },
        { replace: true }
      )
    }
  }

  function selectTag(tag: string) {
    if (admin) return
    void navigate(tagPath(tag))
  }

  return { close, selectTag }
}
