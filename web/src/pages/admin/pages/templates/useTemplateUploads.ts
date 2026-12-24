import { validateTemplateSize } from '../../api/imageUploadLimit'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { useEffect, useRef, useState } from 'react'
import { uploadFile, type UploadKind } from '../../api/uploads'
import {
  fileKinds,
  type TemplateFileKind,
  type TemplateFiles,
} from './templateFiles'

type Upload = {
  file: File
  kind: UploadKind
  controller: AbortController
  id?: string
  progress: number
  error?: string
}
export function useTemplateUploads() {
  const tr = useT()

  const current = useRef<Partial<Record<TemplateFileKind, Upload>>>({})
  const [uploads, setUploads] = useState<typeof current.current>({})
  const publish = () => setUploads({ ...current.current })
  function reset() {
    Object.values(current.current).forEach((entry) => entry.controller.abort())
    current.current = {}
    publish()
  }
  useEffect(
    () => () => {
      Object.values(current.current).forEach((entry) =>
        entry.controller.abort()
      )
      current.current = {}
    },
    []
  )
  function setFile(
    role: TemplateFileKind,
    file: File | null,
    kind: UploadKind = role
  ) {
    if (file && !validateTemplateSize(file, role)) return
    current.current[role]?.controller.abort()
    delete current.current[role]
    if (!file) {
      publish()
      return
    }
    const entry: Upload = {
      file,
      kind,
      controller: new AbortController(),
      progress: 0,
    }
    current.current[role] = entry
    publish()
    void uploadFile(
      kind,
      file,
      (progress) => {
        if (current.current[role] !== entry) return
        entry.progress = progress
        publish()
      },
      entry.controller.signal,
      true
    )
      .then((id) => {
        if (current.current[role] !== entry) return
        entry.id = id
        publish()
      })
      .catch((cause) => {
        if (current.current[role] !== entry || entry.controller.signal.aborted)
          return
        entry.error =
          cause instanceof Error
            ? cause.message
            : tr('admin.useTemplateUploads.uploadFailedPleaseTryAgain')
        publish()
      })
  }
  const files = Object.fromEntries(
    fileKinds.map((kind) => [kind, uploads[kind]?.file ?? null])
  ) as TemplateFiles
  const progress = Object.fromEntries(
    fileKinds.map((kind) => [kind, uploads[kind]?.progress])
  )
  const errors = Object.fromEntries(
    fileKinds.map((kind) => [kind, uploads[kind]?.error])
  )
  function getIds() {
    if (
      Object.entries(current.current).some(
        ([role, entry]) =>
          !validateTemplateSize(entry.file, role as TemplateFileKind)
      )
    )
      return null
    const values = Object.values(current.current)
    if (values.some((entry) => !entry.id)) return null
    return Object.fromEntries(
      fileKinds.map((kind) => [kind, current.current[kind]?.id])
    ) as Partial<Record<TemplateFileKind, string>>
  }
  return {
    files,
    progress,
    errors,
    ready: Object.values(uploads).every((entry) => !!entry.id),
    getIds,
    setFile,
    reset,
  }
}
