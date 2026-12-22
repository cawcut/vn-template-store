import { Layers, LayoutPanelTop } from 'lucide-react'
import { Icon } from './Icon'

export const contentIcons = {
  templates: LayoutPanelTop,
  collections: Layers,
}

export function ContentIcon({ kind }: { kind: keyof typeof contentIcons }) {
  return <Icon icon={contentIcons[kind]} />
}
