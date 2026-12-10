/** The game log doesn't say where we played. Every day is at home unless it is listed here. */
export const HOME = 'Aldergrove'

export const AWAY_GAMES: Readonly<Record<string, string>> = {
  '2026-04-19': 'Richmond',
  '2026-04-26': 'James Edward',
  '2026-05-24': 'Richmond',
  '2026-08-03': 'Highgate',
  '2026-11-18': 'Carlton',
}

export const isHome = (date: string) => !(date in AWAY_GAMES)
