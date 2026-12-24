type Detector = {
  detect: (source: ImageBitmapSource) => Promise<{ rawValue: string }[]>
}
type DetectorConstructor = {
  new (options: { formats: string[] }): Detector
  getSupportedFormats?: () => Promise<string[]>
}

async function nativeDetector(): Promise<Detector | null> {
  const Native = (globalThis as { BarcodeDetector?: DetectorConstructor })
    .BarcodeDetector
  if (!Native) return null
  try {
    const formats = (await Native.getSupportedFormats?.()) ?? ['qr_code']
    return formats.includes('qr_code')
      ? new Native({ formats: ['qr_code'] })
      : null
  } catch {
    return null
  }
}

// Share images are a few thousand pixels tall; jsQR is fast enough on a
// copy scaled to this size and still reads the code.
const MAX_SIDE = 1600

async function decodeWithJsQr(bitmap: ImageBitmap) {
  const { default: jsQR } = await import('jsqr')
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(bitmap, 0, 0, width, height)
  const image = context.getImageData(0, 0, width, height)
  return jsQR(image.data, width, height)?.data ?? null
}

/**
 * Reads the QR code in an image, such as a CawCut share card. Uses the
 * browser's BarcodeDetector when it reads QR codes, otherwise loads jsQR.
 * Resolves null when the image has no readable code.
 */
export async function decodeQrImage(file: Blob): Promise<string | null> {
  const bitmap = await createImageBitmap(file)
  try {
    const detector = await nativeDetector()
    if (detector) {
      const codes = await detector.detect(bitmap).catch(() => [])
      const value = codes.find((code) => code.rawValue)?.rawValue
      if (value) return value
    }
    return await decodeWithJsQr(bitmap)
  } finally {
    bitmap.close()
  }
}
