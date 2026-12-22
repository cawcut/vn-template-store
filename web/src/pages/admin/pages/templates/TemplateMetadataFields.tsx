import { translate as tr, useT } from '../../../../i18n/runtime'
import { FieldLabel } from '../../../../components/FieldLabel'
import { TextField } from '../../../../components/TextField'
import { InputError } from '../../../../components/InputError'
import { Input, Label } from 'react-aria-components'

export type TemplateMetadata = { duration: string; clips: string }
export function metadataPayload(value: TemplateMetadata) {
  return {
    ...(value.duration !== '' && {
      duration: Math.round(Number(value.duration) * 1000),
    }),
    ...(value.clips !== '' && { clips: Number(value.clips) }),
  }
}
export function TemplateMetadataFields({
  value,
  onChange,
  isDisabled,
  hideDuration = false,
}: {
  value: TemplateMetadata
  onChange: (patch: Partial<TemplateMetadata>) => void
  hideDuration?: boolean
  isDisabled: boolean
}) {
  const tr = useT()

  return (
    <div className="category-property-group">
      {!hideDuration && (
        <TextField
          className="admin-field category-property-row"
          value={value.duration}
          onChange={(duration) => onChange({ duration })}
          isDisabled={isDisabled}
        >
          <Label>{tr('admin.templateMetadataFields.durationS')}</Label>
          <Input
            type="number"
            min={0}
            step="0.001"
            max={Number.MAX_SAFE_INTEGER / 1000}
          />
          <InputError label={tr('admin.templateMetadataFields.duration')} />
        </TextField>
      )}
      <TextField
        className="admin-field category-property-row"
        value={value.clips}
        onChange={(clips) => onChange({ clips })}
        isDisabled={isDisabled}
      >
        <FieldLabel
          description={tr(
            'admin.templateMetadataFields.enterTheNumberOfReplaceableClipsInTheTemplate'
          )}
        >
          {tr('admin.templateMetadataFields.clips')}
        </FieldLabel>
        <Input type="number" min={0} step={1} max={Number.MAX_SAFE_INTEGER} />
        <InputError
          label={tr('admin.templateMetadataFields.clips')}
          errorMessage={tr(
            'admin.templateMetadataFields.clipsMustBeAWholeNumberOf0OrGreater'
          )}
        />
      </TextField>
    </div>
  )
}
