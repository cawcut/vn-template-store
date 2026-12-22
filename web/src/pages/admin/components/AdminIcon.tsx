import {
  PanelLeft,
  Image,
  Shapes,
  Settings,
  UserRoundCog,
  LogOut,
} from 'lucide-react'
import { contentIcons } from '../../../components/ContentIcon'
import { Icon } from '../../../components/Icon'

const icons = {
  toggle: PanelLeft,
  categories: Shapes,
  collections: contentIcons.collections,
  banners: Image,
  templates: contentIcons.templates,
  settings: Settings,
  account: UserRoundCog,
  logout: LogOut,
}
export type AdminIconName = keyof typeof icons
export function AdminIcon({ name }: { name: AdminIconName }) {
  return <Icon icon={icons[name]} />
}
