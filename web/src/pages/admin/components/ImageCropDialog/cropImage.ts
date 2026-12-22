type Area = { x: number; y: number; width: number; height: number }

/** Export from the same decoded source used by the cropper. Local blobs avoid
 * tainting the canvas; cross-origin sources are fetched before opening it. */
export async function cropImage(
  source: string,
  area: Area,
  name: string,
  sourceType: string
): Promise<File> {
  const image = new Image()
  image.src = source
  await image.decode()
  const width = Math.min(Math.round(area.width), image.naturalWidth)
  const height = Math.min(Math.round(area.height), image.naturalHeight)
  if (
    ![width, height, area.x, area.y].every(Number.isFinite) ||
    width < 1 ||
    height < 1
  )
    throw new Error('Invalid crop dimensions')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Image export is unavailable')
  context.drawImage(
    image,
    Math.max(0, Math.min(Math.round(area.x), image.naturalWidth - width)),
    Math.max(0, Math.min(Math.round(area.y), image.naturalHeight - height)),
    width,
    height,
    0,
    0,
    width,
    height
  )
  const type = ['image/jpeg', 'image/png', 'image/webp'].includes(sourceType)
    ? sourceType
    : 'image/png'
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) =>
        value ? resolve(value) : reject(new Error('Image export failed')),
      type,
      0.92
    )
  })
  const extension =
    blob.type === 'image/jpeg'
      ? 'jpg'
      : blob.type === 'image/webp'
        ? 'webp'
        : 'png'
  const stem = (name || 'image')
    .replace(/\.[^.]+$/, '')
    .replace(/-cropped$/, '')
  return new File([blob], `${stem}-cropped.${extension}`, { type: blob.type })
}
