import { useEffect } from 'react'
import { showErrorToast } from './queue'

export function ErrorToast({ error }: { error: string }) {
  useEffect(() => {
    if (error) showErrorToast(error)
  }, [error])
  return null
}
