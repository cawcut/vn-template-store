import { common, showcase } from './messages/en.json'
import { registerEnglishMessages } from './runtime'
registerEnglishMessages('showcase', { common, showcase })

import {
  common as commonptBR,
  showcase as showcaseptBR,
} from './messages/pt-BR.json'
registerEnglishMessages(
  'showcase',
  { common: commonptBR, showcase: showcaseptBR },
  'pt-BR'
)
import {
  common as commonesES,
  showcase as showcaseesES,
} from './messages/es-ES.json'
registerEnglishMessages(
  'showcase',
  { common: commonesES, showcase: showcaseesES },
  'es-ES'
)
import {
  common as commonfrFR,
  showcase as showcasefrFR,
} from './messages/fr-FR.json'
registerEnglishMessages(
  'showcase',
  { common: commonfrFR, showcase: showcasefrFR },
  'fr-FR'
)
import { common as commonko, showcase as showcaseko } from './messages/ko.json'
registerEnglishMessages(
  'showcase',
  { common: commonko, showcase: showcaseko },
  'ko'
)
import { common as commonhi, showcase as showcasehi } from './messages/hi.json'
registerEnglishMessages(
  'showcase',
  { common: commonhi, showcase: showcasehi },
  'hi'
)
import { common as commonja, showcase as showcaseja } from './messages/ja.json'
registerEnglishMessages(
  'showcase',
  { common: commonja, showcase: showcaseja },
  'ja'
)
import {
  common as commonzhCN,
  showcase as showcasezhCN,
} from './messages/zh-CN.json'
registerEnglishMessages(
  'showcase',
  { common: commonzhCN, showcase: showcasezhCN },
  'zh-CN'
)
import {
  common as commonzhTW,
  showcase as showcasezhTW,
} from './messages/zh-TW.json'
registerEnglishMessages(
  'showcase',
  { common: commonzhTW, showcase: showcasezhTW },
  'zh-TW'
)
