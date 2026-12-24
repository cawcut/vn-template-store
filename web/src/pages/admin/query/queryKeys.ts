export const queryKeys = {
  all: ['admin'] as const,
  account: {
    session: () => ['admin', 'session'] as const,
    password: (scope: string) => ['admin', scope, 'password'] as const,
  },
  scope: (scope: string) => ['admin', scope] as const,
  settings: {
    detail: (scope: string) => ['admin', scope, 'settings'] as const,
    save: (scope: string) => ['admin', scope, 'settings', 'save'] as const,
  },
  presentation: {
    detail: (scope: string) => ['admin', scope, 'presentation'] as const,
    save: (scope: string) => ['admin', scope, 'presentation', 'save'] as const,
  },
  mediaOptimization: {
    detail: (scope: string) => ['admin', scope, 'media-optimization'] as const,
  },
  apiTokens: {
    list: (scope: string) => ['admin', scope, 'api-tokens'] as const,
    create: (scope: string) =>
      ['admin', scope, 'api-tokens', 'create'] as const,
    revoke: (scope: string) =>
      ['admin', scope, 'api-tokens', 'revoke'] as const,
  },
  uploadLimits: {
    detail: (scope: string) => ['admin', scope, 'upload-limits'] as const,
  },
  softwareUpdate: {
    detail: (scope: string) => ['admin', scope, 'software-update'] as const,
  },
  storeKey: {
    replace: (scope: string) =>
      ['admin', scope, 'store-key', 'replace'] as const,
  },
} as const
export const adminQueryScope = (email: string, origin: string) =>
  `${origin}\u0000${email.trim().toLowerCase()}`
