import { toTime } from './format'
import type { PlateAppearance } from './gameLog'
import { HOME, isHome } from './locations'

export interface Split {
  id: string
  label: string
  matches: (pa: PlateAppearance) => boolean
  /** Picks out entire game days rather than moments within them, so whole-day stats like wins still make sense. */
  wholeDays?: boolean
}

const SUNDAY = 0
const SATURDAY = 6
const weekday = (pa: PlateAppearance) => new Date(toTime(pa.date)).getUTCDay()

/** Few games go this long, so everything from here on is one split. */
const LAST_INNING = 7
const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`

const innings = Array.from({ length: LAST_INNING }, (_, i) => i + 1).map((inning): Split => ({
  id: `inning-${inning}`,
  label: inning === LAST_INNING ? `${ordinal(inning)} inning or later` : `${ordinal(inning)} inning`,
  matches: (pa) => Math.min(pa.inning, LAST_INNING) === inning,
}))

export const SPLIT_GROUPS: { label: string; splits: Split[] }[] = [
  {
    label: 'Day of week',
    splits: [
      { id: 'saturday', wholeDays: true, label: 'Saturday', matches: (pa) => weekday(pa) === SATURDAY },
      { id: 'sunday', wholeDays: true, label: 'Sunday', matches: (pa) => weekday(pa) === SUNDAY },
      { id: 'weekday', wholeDays: true, label: 'Weekday', matches: (pa) => weekday(pa) !== SATURDAY && weekday(pa) !== SUNDAY },
    ],
  },
  {
    label: 'Location',
    splits: [
      { id: 'home', wholeDays: true, label: `Home (${HOME})`, matches: (pa) => isHome(pa.date) },
      { id: 'away', wholeDays: true, label: 'Away', matches: (pa) => !isHome(pa.date) },
    ],
  },
  { label: 'Inning', splits: innings },
  {
    label: 'Runners',
    splits: [
      { id: 'empty', label: 'Bases empty', matches: (pa) => pa.runners === 0 },
      { id: 'one-on', label: '1 runner on', matches: (pa) => pa.runners === 1 },
      { id: 'two-on', label: '2 runners on', matches: (pa) => pa.runners === 2 },
      { id: 'loaded', label: 'Bases loaded', matches: (pa) => pa.runners === 3 },
      { id: 'on-two-out', label: 'Runners on, 2 outs', matches: (pa) => pa.runners > 0 && pa.outs === 2 },
    ],
  },
  {
    label: 'Outs',
    splits: [0, 1, 2].map((outs) => ({
      id: `outs-${outs}`,
      label: outs === 1 ? '1 out' : `${outs} outs`,
      matches: (pa) => pa.outs === outs,
    })),
  },
  {
    label: 'Batting order in the inning',
    splits: [1, 2, 3].map((spot) => ({
      id: `spot-${spot}`,
      label: `Batting ${ordinal(spot)}`,
      matches: (pa) => pa.spot === spot,
    })),
  },
]

export const allSplits = SPLIT_GROUPS.flatMap((group) => group.splits)
