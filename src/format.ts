const DASH = '–'

const guard = (format: (value: number) => string) => (value: number) =>
  Number.isFinite(value) ? format(value) : DASH

export const integer = guard((value) => String(Math.round(value) || 0))
export const fixed = (digits: number) => guard((value) => value.toFixed(digits))
export const percent = guard((value) => `${(value * 100).toFixed(1)}%`)
/** Baseball style: .313, 1.037 */
export const rate = guard((value) => value.toFixed(3).replace(/^(-?)0\./, '$1.'))

export const toTime = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`)

export const formatDate = (isoDate: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(toTime(isoDate))
