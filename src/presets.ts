import { formatDate } from './format'
import type { DateRange, Season } from './season'

export interface Preset extends DateRange {
  id: string
  label: string
}

/** The periods to choose from in a season, kept within the days we played. */
export function presetsFor({ year, days, start, end }: Season) {
  const clamp = (from: string, to: string): DateRange => ({
    from: from < start ? start : from,
    to: to > end ? end : to,
  })

  const fullSeason: Preset = { id: 'season', label: 'Full season', from: start, to: end }

  const halves: Preset[] = [
    { id: 'first-half', label: 'First half (through July)', ...clamp(start, `${year}-07-31`) },
    { id: 'second-half', label: 'Second half (August on)', ...clamp(`${year}-08-01`, end) },
  ].filter((preset) => preset.from <= preset.to)

  const months: Preset[] = [...new Set(days.map((day) => day.slice(0, 7)))].map((month) => {
    const [y = 0, m = 0] = month.split('-').map(Number)
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return {
      id: month,
      label: formatDate(`${month}-01`, { month: 'long' }),
      ...clamp(`${month}-01`, `${month}-${lastDay}`),
    }
  })

  return { fullSeason, halves, months, all: [fullSeason, ...halves, ...months] }
}
