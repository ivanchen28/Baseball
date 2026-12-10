import type { Outcome } from './gameLog'

/** What we write down for each plate appearance. */
export interface Play {
  date: string
  pitcher: string
  batter: string
  outcome: Outcome
  runs: number
}

/** What was going on when the batter stepped in. None of it is in the log, so it is worked out from the plays. */
export interface Situation {
  /** Inning of the day. */
  inning: number
  outs: number
  runners: number
  /** The batter's place in the order against this pitcher this inning: 1, 2, or 3 when four of us played. */
  spot: number
}

const OUTS: Partial<Record<Outcome, number>> = { strikeout: 1, groundout: 1, airOut: 1, sacFly: 1, doublePlay: 2 }
const REACHED = new Set<Outcome>(['single', 'double', 'triple', 'homeRun', 'walk', 'hitByPitch'])

/**
 * Runners after a play. We don't need to know which base anyone is on: everyone who reaches stays on until they
 * score or are doubled up. The limits cover the odd run that was missed or written a column late.
 */
function runnersAfter(runners: number, { outcome, runs }: Play): number {
  if (outcome === 'homeRun') return 0
  const left = runners + Number(REACHED.has(outcome)) - runs - Number(outcome === 'doublePlay')
  return Math.min(3, Math.max(0, left))
}

interface Turn {
  pitcher: string
  plays: Play[]
  outs: number
}

/** Splits one day's plays into each pitcher's turns on the mound, which last three outs. */
export function pitchingTurns(plays: readonly Play[]): Turn[] {
  const turns: Turn[] = []
  for (const play of plays) {
    let turn = turns.at(-1)
    if (!turn || turn.pitcher !== play.pitcher || turn.outs >= 3) {
      turn = { pitcher: play.pitcher, plays: [], outs: 0 }
      turns.push(turn)
    }
    turn.plays.push(play)
    turn.outs += OUTS[play.outcome] ?? 0
  }

  // Twice, a pitcher has an extra batter or so after a third out before the next pitcher comes in. An out must have
  // been logged wrong, so those batters belong to the turn before.
  return turns.reduce<Turn[]>((merged, turn, i) => {
    const previous = merged.at(-1)
    const leftover = previous?.pitcher === turn.pitcher && turn.outs < 3 && i < turns.length - 1
    if (leftover) previous.plays.push(...turn.plays)
    else merged.push(turn)
    return merged
  }, [])
}

function situationsForDay(plays: readonly Play[]): (Play & Situation)[] {
  let inning = 1
  let pitched = new Set<string>()

  return pitchingTurns(plays).flatMap((turn) => {
    // A new inning starts once someone who has already pitched in this one is back on the mound.
    if (pitched.has(turn.pitcher)) {
      inning++
      pitched = new Set()
    }
    pitched.add(turn.pitcher)

    const order: string[] = []
    let outs = 0
    let runners = 0
    return turn.plays.map((play) => {
      if (!order.includes(play.batter)) order.push(play.batter)
      const situation = { inning, outs: Math.min(outs, 2), runners, spot: order.indexOf(play.batter) + 1 }
      outs += OUTS[play.outcome] ?? 0
      runners = runnersAfter(runners, play)
      return { ...play, ...situation }
    })
  })
}

export function groupByDay(plays: readonly Play[]): Map<string, Play[]> {
  const days = new Map<string, Play[]>()
  for (const play of plays) {
    const day = days.get(play.date)
    if (day) day.push(play)
    else days.set(play.date, [play])
  }
  return days
}

/** Adds the situation to every play. Plays must be in the order they happened. */
export const addSituations = (plays: readonly Play[]): (Play & Situation)[] =>
  [...groupByDay(plays).values()].flatMap(situationsForDay)
