export interface QRImageActions {
  ios: boolean
  canShare?: (data: ShareData) => boolean
  share?: (data: ShareData) => Promise<void>
  download: (dataUrl: string, filename: string) => void
}
/** On iOS, never turn an unsupported/cancelled photo share into a Files download. */
export async function saveQRImage(
  dataUrl: string,
  filename: string,
  actions: QRImageActions
) {
  if (!actions.ios) {
    actions.download(dataUrl, filename)
    return 'downloaded' as const
  }
  try {
    const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (char) =>
      char.charCodeAt(0)
    )
    const file = new File([bytes], filename, { type: 'image/png' })
    const data = { files: [file] }
    if (!actions.share || !actions.canShare?.(data)) return 'preview' as const
    await actions.share(data)
    return 'shared' as const
  } catch (error) {
    return error instanceof Error && error.name === 'AbortError'
      ? ('cancelled' as const)
      : ('preview' as const)
  }
}
