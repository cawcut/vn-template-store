import type messages from './messages/en.json'
type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`
}[keyof T & string]
export type MessageKey = Paths<typeof messages>
export type MessageValues = Record<string, string | number | Date>
