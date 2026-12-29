export const POSTER_WIDTH = 1080
export const POSTER_MIN_HEIGHT = 1280
export const POSTER_MAX_EDGE = 8192
export const POSTER_MAX_PIXELS = 8 * 1024 * 1024

export function posterCanvasSize(height: number) {
  const scale = Math.min(
    1,
    POSTER_MAX_EDGE / height,
    Math.sqrt(POSTER_MAX_PIXELS / (POSTER_WIDTH * height))
  )
  return {
    width: Math.max(1, Math.floor(POSTER_WIDTH * scale)),
    height: Math.max(1, Math.floor(height * scale)),
    scale,
  }
}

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

async function loadSvgImage(
  svg: SVGSVGElement,
  size: number,
  signal: AbortSignal
) {
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute('width', String(size))
  copy.setAttribute('height', String(size))
  return decodeImage(
    new Blob([new XMLSerializer().serializeToString(copy)], {
      type: 'image/svg+xml;charset=utf-8',
    }),
    signal
  )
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
  mediaBackground,
  instructions,
  qr,
  signal,
}: {
  cover: string
  title: string
  store: string
  logo: string
  metadata: { value: string; icon: SVGSVGElement }[]
  mediaBackground: string
  instructions: string[]
  qr: SVGSVGElement
  signal: AbortSignal
}): Promise<Blob> {
  const [qrImage, logoImage, image, metadataImages] = await Promise.all([
    loadSvgImage(qr, 196, signal),
    loadPosterImage(logo, signal),
    cover ? loadPosterImage(cover, signal) : Promise.resolve(undefined),
    Promise.all(
      metadata.map(async (item) => ({
        value: item.value,
        image: await loadSvgImage(item.icon, 32, signal),
      }))
    ),
  ])
  signal.throwIfAborted()
  // Portraits keep their exact source ratio at full card width. Landscape
  // covers retain the list-card contain treatment with its shared background.
  const sourceHeight = image
    ? (984 * image.naturalHeight) / image.naturalWidth
    : 800
  const mediaHeight = Math.round(
    image && image.naturalHeight >= image.naturalWidth
      ? sourceHeight
      : Math.max(600, sourceHeight)
  )
  const height = Math.max(POSTER_MIN_HEIGHT, mediaHeight + 680)
  const canvas = document.createElement('canvas')
  const size = posterCanvasSize(height)
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  // Scale the entire composition so the cover keeps its original proportions.
  context.scale(size.scale, size.scale)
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
  context.fillStyle = mediaBackground
  context.fillRect(48, mediaTop, 984, mediaHeight)
  if (image) containImage(context, image, 48, mediaTop, 984, mediaHeight)
  else {
    context.fillStyle = mediaBackground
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
    let metadataX = 80
    const baseline = mediaTop + mediaHeight - 40
    for (const item of metadataImages) {
      context.drawImage(item.image, metadataX, baseline - 28, 32, 32)
      metadataX += 44
      context.fillText(item.value, metadataX, baseline)
      metadataX += context.measureText(item.value).width + 32
    }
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
