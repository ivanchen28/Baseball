import { defaultPlayers, latestSeason, type DateRange, type Season } from './season'
import type { Split } from './splits'

export interface Filters {
  season: Season
  range: DateRange
  split: Split | null
  players: string[]
}

export const fullRange = ({ start, end }: Season): DateRange => ({ from: start, to: end })

export const defaultFilters: Filters = {
  season: latestSeason,
  range: fullRange(latestSeason),
  split: null,
  players: defaultPlayers,
}

export const isDefault = ({ season, range, split, players }: Filters) =>
  season === latestSeason &&
  range.from === season.start &&
  range.to === season.end &&
  split === null &&
  players.length === defaultPlayers.length &&
  defaultPlayers.every((name) => players.includes(name))
