import { useCategories } from './useCategories'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useMatch, useSearchParams } from 'react-router-dom'
import { stripLocalePrefix } from '../../../i18n/locales'
import { publishedPage, staticData } from '../../../api/staticData'
import type { Collection } from '../../../api/showcase'
import { usePublicResource } from './usePublicResource'
import {
  collectionPath,
  collectionsPath,
  isLegacyCollectionId,
  topicNameFromPath,
} from '../../../../../src/showcase-routes'
export function useShowcaseRoute() {
  const location = useLocation()
  const [params] = useSearchParams()
  const topicPath = /^\/(collection|tag|category)\/[^/]+(?:\/page\/\d+)?$/.test(
    location.pathname
  )
  const unavailable = Boolean(
    staticData()?.unavailable &&
      stripLocalePrefix(staticData()?.meta?.path ?? '') ===
        stripLocalePrefix(location.pathname)
  )
  const seededMissing = Boolean(
    staticData()?.notFound &&
      stripLocalePrefix(staticData()?.meta?.path ?? '') ===
        stripLocalePrefix(location.pathname)
  )
  const [missingRoute, setMissingRoute] = useState(
    seededMissing ? location.pathname : ''
  )
  const directory = Boolean(useMatch(collectionsPath))
  const collectionMatch = useMatch({
    path: '/collection/:collectionKey',
    end: false,
  })
  const [clientReady, setClientReady] = useState(false)
  useEffect(() => setClientReady(true), [])
  const rememberedPath =
    (!staticData()?.detail || clientReady) &&
    typeof location.state?.returnTo === 'string'
      ? location.state.returnTo.split('?')[0]
      : ''
  const rememberedCollection = rememberedPath.match(
    /\/collection\/([^/]+)/
  )?.[1]
  const rememberedTag = rememberedPath.match(/\/tag\/([^/]+)/)?.[1]
  const collectionSegment = collectionMatch
    ? topicNameFromPath(location.pathname)
    : rememberedCollection
      ? decodeURIComponent(rememberedCollection)
      : undefined
  const collectionName = collectionSegment
    ? !isLegacyCollectionId(collectionSegment) || params.get('by') === 'name'
      ? collectionSegment
      : null
    : params.get('collection_name')
  const collectionId = collectionName
    ? null
    : (collectionSegment ?? params.get('collection_id'))
  const collectionScope = collectionName ?? collectionId
  const collection = usePublicResource<Collection>(
    collectionName
      ? `collections/by-name?${new URLSearchParams({ name: collectionName })}`
      : collectionId
        ? `collections/${encodeURIComponent(collectionId)}`
        : null,
    true
  )
  const lookupPath =
    collectionMatch && collection.data?.slug
      ? collectionPath(collection.data.slug) +
        (location.pathname.match(/\/page\/\d+$/)?.[0] ?? '')
      : location.pathname
  const waitingForCollection = Boolean(
    collectionMatch && !collection.data && !collection.error
  )
  useEffect(() => {
    if (!topicPath || seededMissing || waitingForCollection) return
    let active = true
    void publishedPage(lookupPath)
      .then(() => {
        if (active) setMissingRoute('')
      })
      .catch((error: unknown) => {
        if (active && (error as { status?: number }).status === 404)
          setMissingRoute(location.pathname)
      })
    return () => {
      active = false
    }
  }, [
    location.pathname,
    lookupPath,
    topicPath,
    seededMissing,
    waitingForCollection,
  ])
  const tagMatch = useMatch({ path: '/tag/:tagName', end: false })
  const tagName = tagMatch
    ? topicNameFromPath(location.pathname)
    : !collectionScope
      ? (params.get('tag') ??
        (rememberedTag ? decodeURIComponent(rememberedTag) : null))
      : null
  const categoryMatch = useMatch({
    path: '/category/:categorySlug',
    end: false,
  })
  const rememberedCategory = rememberedPath.match(/\/category\/([^/]+)/)?.[1]
  const categorySlug = categoryMatch
    ? topicNameFromPath(location.pathname)
    : !collectionScope && !tagName && rememberedCategory
      ? decodeURIComponent(rememberedCategory)
      : null
  const categories = useCategories(Boolean(categorySlug))
  const categoryName = categories.data?.items.find(
    (item) => item.slug === categorySlug
  )?.name
  const missing =
    topicPath &&
    (missingRoute === location.pathname ||
      seededMissing ||
      Boolean(categorySlug && categories.data && categoryName === undefined))
  const collections = directory || Boolean(collectionScope)
  const memories = useRef({
    templates: '/',
    collections: collectionsPath,
  })
  const detail = location.pathname.startsWith('/template/')
  const scope = ['/about', '/how-to-use'].includes(location.pathname)
    ? location.pathname
    : directory
      ? 'collections'
      : collectionName
        ? `collection-name:${collectionName}`
        : collectionId
          ? `collection:${collectionId}`
          : tagName
            ? `tag:${tagName}`
            : categorySlug
              ? `category:${categorySlug}`
              : 'templates'
  return {
    location,
    params,
    directory,
    collectionName,
    collectionId,
    collectionScope,
    collection,
    tagName,
    categorySlug,
    categories,
    categoryName,
    missing,
    unavailable,
    collections,
    memories,
    detail,
    scope,
    rememberedPath,
  }
}
