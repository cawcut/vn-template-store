import { updateSiteLanguage } from './siteLanguage'
import { isSupportedLocale, marketPrefix, type Locale } from '../i18n/locales'
import axios from 'axios'
import { networkDebug, showcaseDebugAdapter } from './networkDebug'
import { isNetworkError, notifyNetworkError } from './networkError'

declare module 'axios' {
  interface AxiosRequestConfig {
    silentNetworkError?: boolean
    skipShowcaseDebug?: boolean
  }
}

export function storefrontRequestPath(path: string) {
  const market =
    typeof window === 'undefined' ? '' : marketPrefix(window.location.pathname)
  return market + path
}

export const publicApi = axios.create({
  baseURL: storefrontRequestPath('/api/public/'),
})
if (import.meta.env.DEV) {
  publicApi.interceptors.request.use((config) => {
    if (config.skipShowcaseDebug) return config
    const { mode } = networkDebug(config.url ?? '')
    if (mode !== 'off') config.adapter = showcaseDebugAdapter(mode)
    return config
  })
}
publicApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (isNetworkError(error) && !error.config?.silentNetworkError)
      notifyNetworkError()
    return Promise.reject(error)
  }
)

export async function fetchSiteLanguage(signal: AbortSignal): Promise<Locale> {
  const { data } = await publicApi.get<{ site_language?: string }>('store', {
    signal,
    silentNetworkError: true,
    skipShowcaseDebug: true,
  })
  updateSiteLanguage(data.site_language)
  return isSupportedLocale(data.site_language) ? data.site_language : 'en'
}

export interface Template {
  path?: string
  id: number
  title: string
  tags: string[]
  cover_url: string
  preview_url: string
  apply_num: number
  duration: number | null
}

export interface TemplateDetail extends Template {
  showcase_url?: string
  status?: 'listed' | 'unlisted'
  description: string
  category_id: number | null
  category_name: string | null
  clips: number
  app_link: string
}

export interface Category {
  slug?: string
  id: number
  name: string
  icon: string | null
}

export interface TemplatePage {
  items: Template[]
  total: number
}

const useFormatter = new Intl.NumberFormat('en', { notation: 'compact' })
export const uses = (count: number) => useFormatter.format(count)

export function formatDuration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export interface Collection {
  long_description?: string
  slug?: string
  id: number
  uuid: string
  name: string
  description: string
  cover_url: string
  banner_url: string
  featured: boolean
  template_count: number
}
export const collectionCoverUrl = (collection?: Collection) =>
  collection?.cover_url || collection?.banner_url || ''

export interface Banner {
  id: number
  title: string
  description: string
  button_text: string
  image_url: string
  target_type: 'collection' | 'template'
  target_id: number
  target_name?: string
}

export interface StoreProfile {
  operator?: string
  logo?: string
  terms?: string
  privacy?: string
  copyright?: string
  store_name: string
  site_language?: Locale
  description?: string
  contact?: string
  social?: string
}

export type TemplateDetailLoader = (
  id: string,
  options: { signal: AbortSignal; skipCache: boolean }
) => Promise<TemplateDetail>
export const loadPublicTemplateDetail: TemplateDetailLoader = (
  id,
  { signal, skipCache }
) =>
  publicApi
    .get<TemplateDetail>(`templates/${id}`, {
      signal,
      silentNetworkError: true,
      skipShowcaseDebug: skipCache,
    })
    .then(({ data }) => data)
