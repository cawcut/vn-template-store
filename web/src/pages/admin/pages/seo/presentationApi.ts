import { adminApi, json } from '../../api/client'
export type SeoValues = {
  title: string
  description: string
  image: string
  keywords?: string
}
export type Presentation = {
  description: string
  contact: string
  social: string
  operator?: string
  logo?: string
  terms?: string
  privacy?: string
  copyright?: string
  seo: Record<string, SeoValues>
}
export const emptySeo: SeoValues = {
  title: '',
  description: '',
  image: '',
  keywords: '',
}
export async function savePresentation(
  patch: Partial<Omit<Presentation, 'seo'>>,
  seo?: { key: string; value: SeoValues }
) {
  const latest = await adminApi<Presentation>('/presentation')
  return adminApi<Presentation>(
    '/presentation',
    json('PUT', {
      ...latest,
      ...patch,
      seo: seo ? { ...latest.seo, [seo.key]: seo.value } : latest.seo,
    })
  )
}
