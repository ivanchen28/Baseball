import csv from '../inputs.csv?raw'
import { decisionsFor, type Decision } from './decisions'
import { parseGameLog, renumber, type PlateAppearance } from './gameLog'
import type { Role } from './stats'

export interface Season {
  year: string
  /** The year's plate appearances, numbered from 1 for each player. */
  log: PlateAppearance[]
  days: string[]
  decisions: Decision[]
  start: string
  end: string
}

/** One season per calendar year, newest first. */
export function groupSeasons(log: readonly PlateAppearance[]): Season[] {
  const years = [...new Set(log.map((pa) => pa.date.slice(0, 4)))].sort().reverse()
  return years.map((year) => {
    const own = renumber(log.filter((pa) => pa.date.startsWith(year)))
    const days = [...new Set(own.map((pa) => pa.date))].sort()
    return { year, log: own, days, decisions: decisionsFor(own), start: days[0]!, end: days.at(-1)! }
  })
}

const gameLog = parseGameLog(csv)

export const seasons = groupSeasons(gameLog)
export const latestSeason = seasons[0]!

const regulars = ['Ivan', 'Calvin', 'Tony', 'David']
const everyone = [...new Set(gameLog.flatMap((pa) => [pa.batter, pa.pitcher]))]
export const defaultPlayers = regulars.filter((name) => everyone.includes(name))
export const players = [...defaultPlayers, ...everyone.filter((name) => !regulars.includes(name))]

/** A player keeps the same colour whatever is filtered. Slots are defined in styles.css. */
const COLOR_SLOTS = 8
export const playerColor = (name: string) => `var(--series-${(players.indexOf(name) % COLOR_SLOTS) + 1})`

/**
 * Plate appearances needed to lead a column: 10 for every game day so far. This always looks at the full season,
 * so a player's status doesn't change with the date filter.
 */
export const qualifyingPa = (season: Season) => season.days.length * 10
export const isQualified = (season: Season, role: Role, name: string) =>
  season.log.filter((pa) => pa[role] === name).length >= qualifyingPa(season)

export interface DateRange {
  from: string
  to: string
}

export const filterByDate = (log: readonly PlateAppearance[], { from, to }: DateRange) =>
  log.filter((pa) => pa.date >= from && pa.date <= to)
