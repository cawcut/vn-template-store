import { ChartColumn, Clock, Images } from 'lucide-react'
import { Icon } from './Icon'
const icons = { uses: ChartColumn, duration: Clock, footage: Images }
export function TemplateMetadataIcon({ kind }: { kind: keyof typeof icons }) {
  return <Icon icon={icons[kind]} color="currentColor" />
}
