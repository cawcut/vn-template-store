import { translate as tr, useT } from '../../../../i18n/runtime'
import { ButtonInline } from '../../../../components/ButtonInline'
import { formatFileSize } from './templateFiles'
import { FieldLabel } from '../../../../components/FieldLabel'
import { useEffect, useRef, useState } from 'react'
import { DropZone, FileTrigger } from 'react-aria-components'
import { UploadPrompt } from '../../components/UploadPrompt'
import { parseSampleMetadata, type ImportedMetadata } from './sampleMetadata'

export function SampleMetadataImport({
  onImport,
  isDisabled,
  onPendingChange,
}: {
  onImport: (value: ImportedMetadata) => void
  isDisabled: boolean
  onPendingChange: (pending: boolean) => void
}) {
  const tr = useT()

  const [message, setMessage] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const version = useRef(0)
  useEffect(
    () => () => {
      version.current++
    },
    []
  )
  async function read(file: File) {
    const current = ++version.current
    setError('')
    setMessage('')
    if (!/\.json$/i.test(file.name) || file.size > 1024 * 1024) {
      setError(
        tr('admin.sampleMetadataImport.chooseAJSONMetadataFileSmallerThan1MB')
      )
      return
    }
    setReading(true)
    onPendingChange(true)
    try {
      const value = parseSampleMetadata(await file.text())
      if (current !== version.current) return
      setSelectedFile(file)
      onImport(value)
      setMessage(
        tr('admin.sampleMetadataImport.importedNameManualEditsArePreserved', {
          name: file.name,
        })
      )
    } catch (cause) {
      if (current === version.current)
        setError(
          cause instanceof SyntaxError
            ? tr('admin.sampleMetadataImport.invalidJSONFile')
            : cause instanceof Error
              ? cause.message
              : tr('admin.sampleMetadataImport.couldNotReadMetadata')
        )
    } finally {
      if (current === version.current) {
        setReading(false)
        onPendingChange(false)
      }
    }
  }
  return (
    <div className="category-property-group">
      <div className="category-property-row">
        <FieldLabel
          isStatic
          description={tr(
            'admin.sampleMetadataImport.manualEditsTakePriorityOverSampleJsonPreviewDurationIsUsed'
          )}
        >
          {tr('admin.sampleMetadataImport.metadata')}
        </FieldLabel>
        <div className="category-property-control">
          <DropZone
            className="admin-upload-dropzone"
            aria-label={tr('admin.sampleMetadataImport.importMetadata')}
            isDisabled={isDisabled || reading}
            onDrop={async (event) => {
              if (isDisabled || reading) return
              const files = event.items.filter((item) => item.kind === 'file')
              if (files.length !== 1) {
                setError(
                  tr('admin.sampleMetadataImport.chooseOneJSONMetadataFile')
                )
                return
              }
              try {
                await read(await files[0].getFile())
              } catch {
                setError(tr('admin.sampleMetadataImport.couldNotReadMetadata'))
              }
            }}
          >
            {selectedFile ? (
              <div className="content-image-details">
                <p className="content-image-filename">{selectedFile.name}</p>
                <p className="template-file-hint">
                  {formatFileSize(selectedFile.size)}
                </p>
                <div className="content-image-actions">
                  <FileTrigger
                    acceptedFileTypes={['.json', 'application/json']}
                    onSelect={(files) => {
                      const file = files?.item(0)
                      if (file) void read(file)
                    }}
                  >
                    <ButtonInline isDisabled={isDisabled || reading}>
                      {tr('admin.sampleMetadataImport.change')}{' '}
                    </ButtonInline>
                  </FileTrigger>
                  <ButtonInline
                    tone="destructive"
                    isDisabled={isDisabled || reading}
                    onPress={() => {
                      setSelectedFile(null)
                      setMessage('')
                      setError('')
                    }}
                  >
                    {tr('common.actions.remove')}{' '}
                  </ButtonInline>
                </div>
              </div>
            ) : (
              <UploadPrompt
                subject={tr('admin.sampleMetadataImport.aJSONFile')}
                description={tr(
                  'admin.sampleMetadataImport.supportsJSONOneFileOnlyMax1MB'
                )}
                acceptedFileTypes={['.json', 'application/json']}
                isDisabled={isDisabled || reading}
                reading={reading}
                browseLabel={tr('admin.sampleMetadataImport.importSampleJson')}
                onSelect={(files) => {
                  const file = files?.item(0)
                  if (file) void read(file)
                }}
              />
            )}
          </DropZone>
        </div>
      </div>
      {message && (
        <p className="category-property-hint" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="template-file-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
