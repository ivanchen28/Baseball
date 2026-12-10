/** The stretch of x positions given to one game day. */
export interface Band {
  date: string
  start: number
  width: number
}

/**
 * Lines players up by game day while keeping one position per plate appearance.
 *
 * Each day is as wide as the busiest player's plate appearances that day. Everyone else sits in the middle of it,
 * with the spare room split between the start and end of the day.
 *
 * Takes each player's plate appearances in order, and returns the position of each one in the same shape.
 */
export function gameDayBands(players: readonly (readonly { date: string }[])[]) {
  const counts = players.map((points) => {
    const perDay = new Map<string, number>()
    for (const { date } of points) perDay.set(date, (perDay.get(date) ?? 0) + 1)
    return perDay
  })

  const bands: Band[] = []
  let start = 0
  for (const date of [...new Set(counts.flatMap((perDay) => [...perDay.keys()]))].sort()) {
    const width = Math.max(...counts.map((perDay) => perDay.get(date) ?? 0))
    bands.push({ date, start, width })
    start += width
  }

  const positions = players.map((points, player) => {
    const next = new Map(
      bands.map((band) => [band.date, band.start + Math.floor((band.width - (counts[player]!.get(band.date) ?? 0)) / 2)]),
    )
    return points.map(({ date }) => {
      const position = next.get(date)!
      next.set(date, position + 1)
      return position
    })
  })

  return { bands, positions }
}
