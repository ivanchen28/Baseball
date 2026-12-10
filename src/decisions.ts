import { groupByDay, pitchingTurns, type Play } from './situations'

/** Who won and lost a game day on the mound. The winner and loser are null when it was a tie. */
export interface Decision {
  date: string
  winner: string | null
  /** Everyone level on the fewest runs. Empty when there was an outright winner. */
  tiedWinners: string[]
  loser: string | null
}

/**
 * Pitchers with fewer innings than this can't win or lose, and don't limit the innings compared. An inning we stopped
 * before the third out counts as a whole one.
 */
const MIN_INNINGS = 3

const only = (names: string[]) => (names.length === 1 ? names[0]! : null)

/**
 * The win goes to whoever gave up the fewest runs that day, and the loss to whoever gave up the most. Only innings
 * that every eligible pitcher pitched are compared, so nobody is punished for pitching an extra one.
 */
function decide(date: string, plays: readonly Play[]): Decision {
  const innings = new Map<string, number[]>()
  for (const { pitcher, plays: inning } of pitchingTurns(plays)) {
    const runs = inning.reduce((sum, play) => sum + play.runs, 0)
    innings.set(pitcher, [...(innings.get(pitcher) ?? []), runs])
  }

  const eligible = [...innings].filter(([, runs]) => runs.length >= MIN_INNINGS)
  if (eligible.length < 2) return { date, winner: null, tiedWinners: [], loser: null }

  const shared = Math.min(...eligible.map(([, runs]) => runs.length))
  const totals = eligible.map(([name, runs]) => ({ name, runs: runs.slice(0, shared).reduce((sum, n) => sum + n, 0) }))
  const having = (runs: number) => totals.filter((total) => total.runs === runs).map(({ name }) => name)
  const fewest = having(Math.min(...totals.map(({ runs }) => runs)))
  return {
    date,
    winner: only(fewest),
    tiedWinners: fewest.length > 1 ? fewest : [],
    loser: only(having(Math.max(...totals.map(({ runs }) => runs)))),
  }
}

/** Decides every game day. Needs whole days, in the order they were played. */
export const decisionsFor = (log: readonly Play[]): Decision[] =>
  [...groupByDay(log)].map(([date, plays]) => decide(date, plays))
