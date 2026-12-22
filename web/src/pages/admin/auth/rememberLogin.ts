import { adminStorageKey } from '../api/location'

export const REMEMBER_LOGIN_KEY = 'vn-template-store.admin.remember-login'

type StorageLike = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}
export function readRememberedLogin(storage?: StorageLike): {
  rememberMe: boolean
  email: string
} {
  try {
    const value = JSON.parse(
      (storage ?? localStorage).getItem(adminStorageKey(REMEMBER_LOGIN_KEY)) ?? 'null'
    )
    if (value?.rememberMe === true)
      return {
        rememberMe: true,
        email: typeof value.email === 'string' ? value.email : '',
      }
  } catch {
    /* Unavailable or malformed storage must not block sign-in. */
  }
  return { rememberMe: false, email: '' }
}
export function rememberLogin(
  rememberMe: boolean,
  email: string,
  storage?: StorageLike
) {
  try {
    const target = storage ?? localStorage
    const key = adminStorageKey(REMEMBER_LOGIN_KEY)
    if (rememberMe)
      target.setItem(
        key,
        JSON.stringify({ rememberMe: true, email: email.trim() })
      )
    else target.removeItem(key)
  } catch {
    /* Sign-in remains available when browser storage is blocked. */
  }
}
