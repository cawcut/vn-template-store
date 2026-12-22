import { AxiosError, CanceledError, type AxiosAdapter } from 'axios'

type DebugMode = 'loading' | 'timeout' | 'api-error' | 'offline' | 'off'
const targetPaths = {
  'template-list': /^templates(?:\/search)?$/,
  'template-preview': /^templates\/\d+$/,
  'collection-list': /^collections$/,
  'collection-detail': /^collections\/(?:\d+|by-name)$/,
}
type DebugTarget = keyof typeof targetPaths
type DebugState = {
  mode: DebugMode
  path?: string
  targets: Partial<Record<DebugTarget, DebugMode>>
}
type DebugOptions = { path?: string; target?: DebugTarget; reload?: boolean }

declare global {
  interface Window {
    showcaseDebug?: (mode?: DebugMode, options?: DebugOptions) => DebugState
  }
}

const storageKey = 'vn-showcase-debug'
const modes = ['loading', 'timeout', 'api-error', 'offline', 'off']
let state: DebugState = { mode: 'off', targets: {} }

if (import.meta.env.DEV) {
  try {
    const saved = window.sessionStorage.getItem(storageKey)
    if (saved) {
      const value = JSON.parse(saved) as DebugState | null
      if (value && modes.includes(value.mode))
        state = { ...value, targets: value.targets ?? {} }
    }
  } catch {
    // Debugging still works for the current page when storage is unavailable.
  }

  window.showcaseDebug = (mode, { path, target, reload = true } = {}) => {
    if (mode === undefined) return state
    if (!modes.includes(mode))
      throw new TypeError(`Unknown Showcase debug mode: ${mode}`)
    if (target && !Object.hasOwn(targetPaths, target))
      throw new TypeError(`Unknown Showcase debug target: ${target}`)
    if (target && path)
      throw new TypeError('Choose a Showcase debug target or path')
    const reset = mode === 'off' && !target
    if (reset) {
      state = { mode: 'off', targets: {} }
    } else if (target) {
      state = { ...state, targets: { ...state.targets, [target]: mode } }
    } else {
      state = { ...state, mode, path: path?.replace(/^\/+|\/+$/g, '') }
    }
    try {
      if (reset) window.sessionStorage.removeItem(storageKey)
      else window.sessionStorage.setItem(storageKey, JSON.stringify(state))
    } catch {
      // Keep the in-memory mode available when reload is disabled.
    }
    if (reset) {
      const url = new URL(window.location.href)
      if (url.searchParams.has('debugNetwork')) {
        url.searchParams.delete('debugNetwork')
        window.history.replaceState(window.history.state, '', url)
      }
    }
    if (reload) window.location.reload()
    return state
  }
}

export function hasShowcaseDebugTarget(target: DebugTarget) {
  if (!import.meta.env.DEV) return false
  const mode = state.targets[target]
  return mode !== undefined && mode !== 'off'
}

export function networkDebug(path: string): {
  mode: DebugMode
  bypassCache: boolean
} {
  if (!import.meta.env.DEV) return { mode: 'off', bypassCache: false }
  const params = new URLSearchParams(window.location.search)
  const endpoint = path.split('?')[0].replace(/^\/+|\/+$/g, '')
  const target = (Object.keys(targetPaths) as DebugTarget[]).find((key) =>
    targetPaths[key].test(endpoint)
  )
  const targetMode = target && state.targets[target]
  const forced =
    state.path === endpoint
      ? state.mode
      : (targetMode ??
        (!state.path && state.mode !== 'off' ? state.mode : undefined))
  const mode =
    forced ?? (params.get('debugNetwork') === 'offline' ? 'offline' : 'off')
  return {
    mode,
    bypassCache:
      Boolean(forced && forced !== 'off') || params.get('debugCache') === 'off',
  }
}

export function showcaseDebugAdapter(
  mode: Exclude<DebugMode, 'off'>
): AxiosAdapter {
  return (config) => {
    if (mode === 'offline') {
      return Promise.reject(
        new AxiosError('Network Error', 'ERR_NETWORK', config)
      )
    }
    if (mode === 'api-error') {
      return Promise.reject(
        new AxiosError(
          'Service Unavailable',
          'ERR_BAD_RESPONSE',
          config,
          undefined,
          {
            config,
            status: 503,
            statusText: 'Service Unavailable',
            headers: {},
            data: { error: 'showcase_debug_api_error' },
          }
        )
      )
    }
    return new Promise((_, reject) => {
      let timer: number | undefined
      function cleanup() {
        window.clearTimeout(timer)
        config.signal?.removeEventListener?.('abort', abort)
      }
      function abort() {
        cleanup()
        reject(new CanceledError('Request canceled', config))
      }
      if (config.signal?.aborted) {
        abort()
        return
      }
      config.signal?.addEventListener?.('abort', abort, { once: true })
      if (mode === 'timeout') {
        timer = window.setTimeout(
          () => {
            cleanup()
            reject(new AxiosError('Request timed out', 'ETIMEDOUT', config))
          },
          Math.min(config.timeout || 1_000, 1_000)
        )
      }
    })
  }
}
