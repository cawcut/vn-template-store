import type { ReactNode } from 'react'
import { LoadingDots } from '../../../../components/LoadingDots'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { CloudUpload } from 'lucide-react'
import { FileTrigger } from 'react-aria-components'
import { Icon } from '../../../../components/Icon'
import { ButtonInline } from '../../../../components/ButtonInline'
import './styles.css'

export function UploadPrompt({
  subject = tr('common.files.aFile'),
  description,
  acceptedFileTypes,
  allowsMultiple = false,
  isDisabled,
  reading = false,
  browseLabel = tr('common.files.browseFiles'),
  onSelect,
}: {
  subject?: string
  description: ReactNode
  acceptedFileTypes: string[]
  allowsMultiple?: boolean
  isDisabled: boolean
  reading?: boolean
  browseLabel?: string
  onSelect: (files: FileList | null) => void
}) {
  const tr = useT()

  return (
    <div className="admin-upload-prompt">
      <div className="admin-upload-prompt-line">
        <Icon icon={CloudUpload} size={16} color="inherit" />
        <span>
          {reading ? (
            <LoadingDots />
          ) : (
            tr('common.files.dragAndDropSubjectOr', {
              subject: subject,
            })
          )}{' '}
          <FileTrigger
            acceptedFileTypes={acceptedFileTypes}
            allowsMultiple={allowsMultiple}
            onSelect={onSelect}
          >
            <ButtonInline isDisabled={isDisabled} aria-label={browseLabel}>
              {tr('common.files.browse')}{' '}
            </ButtonInline>
          </FileTrigger>
        </span>
      </div>
      <p>{description}</p>
    </div>
  )
}
