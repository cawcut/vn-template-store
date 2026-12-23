import {
  BarChartIcon,
  ClockIcon,
  FootageIcon,
  PlaySquareIcon,
} from './PortalTemplateIcons'

export function TemplateMetadataIcon({
  kind,
}: {
  kind: 'uses' | 'duration' | 'footage' | 'playDuration'
}) {
  if (kind === 'footage')
    return (
      <FootageIcon
        fill="#50565E"
        className="template-metadata-icon template-metadata-footage"
      />
    )
  const Component =
    kind === 'uses'
      ? BarChartIcon
      : kind === 'playDuration'
        ? PlaySquareIcon
        : ClockIcon
  return <Component stroke="currentColor" className="template-metadata-icon" />
}
