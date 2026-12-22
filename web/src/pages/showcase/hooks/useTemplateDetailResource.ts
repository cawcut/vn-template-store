import { useEffect, useState } from 'react'
import axios from 'axios'
import { staticData, staticVersionExpired } from '../../../api/staticData'
import {
  loadPublicTemplateDetail,
  type TemplateDetail,
  type TemplateDetailLoader,
} from '../../../api/showcase'
import {
  SHOWCASE_REQUEST_TIMEOUT_MS,
  showcaseLoadFailure,
  type ShowcaseLoadFailure,
} from '../../../api/networkError'

export type TemplateDetailProblem = 'missing' | ShowcaseLoadFailure

export function useTemplateDetailResource(
  templateId: string,
  admin: boolean,
  loadTemplate: TemplateDetailLoader = loadPublicTemplateDetail
) {
  const [detail, setDetail] = useState<TemplateDetail | undefined>(() =>
    !admin && staticData()?.detail?.id === Number(templateId)
      ? staticData()?.detail
      : undefined
  )
  const [problem, setProblem] = useState<TemplateDetailProblem>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!admin && detail?.id === Number(templateId) && retry === 0) return
    if (!/^[1-9]\d*$/.test(templateId)) {
      setProblem('missing')
      return
    }
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      setProblem('error')
      controller.abort()
    }, SHOWCASE_REQUEST_TIMEOUT_MS)
    setProblem(undefined)
    const request = loadTemplate(templateId, {
      signal: controller.signal,
      skipCache: retry > 0,
    })
    void request
      .then((data) => {
        if (!controller.signal.aborted) setDetail(data)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setProblem(
            (axios.isAxiosError(error) && error.response?.status === 404) ||
              (error instanceof Error &&
                'status' in error &&
                error.status === 404)
              ? 'missing'
              : showcaseLoadFailure(error)
          )
      })
      .finally(() => window.clearTimeout(timeout))
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [templateId, retry, admin, loadTemplate])

  return {
    detail,
    problem,
    loading: !detail && !problem,
    retry: () => {
      if (staticVersionExpired()) window.location.reload()
      else setRetry((value) => value + 1)
    },
  }
}
