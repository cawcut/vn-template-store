export const POSTER_WIDTH = 1080
export const POSTER_MIN_HEIGHT = 1280
export const POSTER_MAX_HEIGHT = 1920

async function decodeImage(
  blob: Blob,
  signal: AbortSignal
): Promise<HTMLImageElement> {
  signal.throwIfAborted()
  const source = URL.createObjectURL(blob)
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image()
      const clear = () => {
        image.onload = null
        image.onerror = null
        signal.removeEventListener('abort', abort)
      }
      const abort = () => {
        clear()
        image.src = ''
        reject(new DOMException('Aborted', 'AbortError'))
      }
      image.onload = () => {
        clear()
        resolve(image)
      }
      image.onerror = () => {
        clear()
        reject(new Error('Image decoding failed'))
      }
      signal.addEventListener('abort', abort, { once: true })
      image.src = source
    })
  } finally {
    URL.revokeObjectURL(source)
  }
}

function drawTextLines(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  lineHeight: number,
  maxLines: number
) {
  const characters = Array.from(text.replace(/\s+/g, ' ').trim())
  const lines: string[] = []
  let line = ''
  for (const character of characters) {
    if (line && context.measureText(line + character).width > width) {
      lines.push(line)
      line = character
    } else line += character
  }
  if (line) lines.push(line)
  for (let i = 0; i < Math.min(maxLines, lines.length); i++) {
    let value = lines[i]
    if (i === maxLines - 1 && lines.length > maxLines) {
      while (value && context.measureText(value + '…').width > width)
        value = Array.from(value).slice(0, -1).join('')
      value += '…'
    }
    context.fillText(value, x, y + i * lineHeight)
  }
}

async function loadPosterImage(source: string, signal: AbortSignal) {
  const response = await fetch(source, {
    signal,
    mode: 'cors',
    credentials: 'same-origin',
  })
  if (!response.ok) throw new Error('Poster image unavailable')
  return decodeImage(await response.blob(), signal)
}

function containImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const scale = Math.min(
    width / image.naturalWidth,
    height / image.naturalHeight
  )
  const targetWidth = image.naturalWidth * scale,
    targetHeight = image.naturalHeight * scale
  context.drawImage(
    image,
    x + (width - targetWidth) / 2,
    y + (height - targetHeight) / 2,
    targetWidth,
    targetHeight
  )
}

/** Store-branded poster. The original cover is contained, never cropped or captured from video. */
export async function createTemplatePoster({
  cover,
  title,
  store,
  logo,
  metadata,
  instructions,
  qr,
  signal,
}: {
  cover: string
  title: string
  store: string
  logo: string
  metadata: string[]
  instructions: string[]
  qr: SVGSVGElement
  signal: AbortSignal
}): Promise<Blob> {
  const qrBlob = new Blob([new XMLSerializer().serializeToString(qr)], {
    type: 'image/svg+xml;charset=utf-8',
  })
  const [qrImage, logoImage, image] = await Promise.all([
    decodeImage(qrBlob, signal),
    loadPosterImage(logo, signal),
    cover ? loadPosterImage(cover, signal) : Promise.resolve(undefined),
  ])
  signal.throwIfAborted()
  const mediaHeight = Math.round(
    Math.min(
      1180,
      Math.max(
        600,
        image ? (984 * image.naturalHeight) / image.naturalWidth : 800
      )
    )
  )
  const height = Math.max(
    POSTER_MIN_HEIGHT,
    Math.min(POSTER_MAX_HEIGHT, mediaHeight + 680)
  )
  const canvas = document.createElement('canvas')
  canvas.width = POSTER_WIDTH
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, POSTER_WIDTH, height)

  // Store identity replaces both the generic VN wordmark and author/avatar row.
  containImage(context, logoImage, 56, 48, 88, 88)
  context.fillStyle = '#212427'
  context.font = '600 38px Inter, sans-serif'
  drawTextLines(context, store, 168, 104, 856, 48, 1)

  // A full-width media card and larger image use most of the poster height.
  const mediaTop = 172
  context.save()
  context.beginPath()
  context.roundRect(48, mediaTop, 984, mediaHeight, 28)
  context.clip()
  context.fillStyle = '#111515'
  context.fillRect(48, mediaTop, 984, mediaHeight)
  if (image) containImage(context, image, 48, mediaTop, 984, mediaHeight)
  else {
    context.fillStyle = '#f3f4f2'
    context.fillRect(48, mediaTop, 984, mediaHeight)
  }
  if (metadata.length) {
    const gradient = context.createLinearGradient(
      0,
      mediaTop + mediaHeight - 140,
      0,
      mediaTop + mediaHeight
    )
    gradient.addColorStop(0, 'rgba(0,0,0,0)')
    gradient.addColorStop(1, 'rgba(0,0,0,0.65)')
    context.fillStyle = gradient
    context.fillRect(48, mediaTop + mediaHeight - 140, 984, 140)
    context.fillStyle = '#ffffff'
    context.font = '500 28px Inter, sans-serif'
    drawTextLines(
      context,
      metadata.join('   ·   '),
      80,
      mediaTop + mediaHeight - 40,
      920,
      36,
      1
    )
  }
  context.restore()

  context.fillStyle = '#212427'
  context.font = '600 46px Inter, sans-serif'
  drawTextLines(context, title, 56, mediaTop + mediaHeight + 80, 968, 60, 2)

  // VN import instructions and code are grouped into one clearly defined card.
  const footerTop = height - 300
  context.fillStyle = '#f6f7f6'
  context.beginPath()
  context.roundRect(48, footerTop, 984, 244, 24)
  context.fill()
  context.drawImage(qrImage, 80, footerTop + 26, 192, 192)
  context.fillStyle = '#212427'
  context.font = '500 29px Inter, sans-serif'
  drawTextLines(
    context,
    '1. ' + instructions[0],
    312,
    footerTop + 87,
    676,
    38,
    2
  )
  drawTextLines(
    context,
    '2. ' + instructions[1],
    312,
    footerTop + 163,
    676,
    38,
    2
  )
  signal.throwIfAborted()
  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (signal.aborted) reject(new DOMException('Aborted', 'AbortError'))
      else if (blob) resolve(blob)
      else reject(new Error('Poster encoding failed'))
    }, 'image/png')
  })
}
