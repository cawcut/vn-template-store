const displayDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

/** Shared calendar-date display in the browser's local time zone: MMM D,YYYY. */
export function formatDate(value: string | number | Date | null | undefined) {
  if (value == null || value === '') return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const parts = displayDate.formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === type)?.value ?? ''
  return `${part('month')} ${part('day')},${part('year')}`
}
