export function formatFileSize(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 ** 2) return `${Number((size / 1024).toFixed(1))} KB`
  return `${Number((size / 1024 ** 2).toFixed(1))} MB`
}

export function formatUploadLimit(size: number) {
  if (size < 1024) return `${Math.floor(size)} B`
  if (size < 1024 ** 2) return `${Math.floor(size / 1024)} KB`
  return `${Math.floor(size / 1024 ** 2)} MB`
}
