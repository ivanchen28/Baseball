/** Reads the game log (inputs.csv): four rows per game day, one column per plate appearance. */

import { addSituations, type Play, type Situation } from './situations'

const OUTCOMES = {
  H: 'single',
  '2B': 'double',
  '3B': 'triple',
  HR: 'homeRun',
  BB: 'walk',
  HBP: 'hitByPitch',
  K: 'strikeout',
  SF: 'sacFly',
  GIDP: 'doublePlay',
  GO: 'groundout',
  // Every other ball caught in the air. "Fly" was used for a few games instead of "FO".
  FO: 'airOut',
  FLY: 'airOut',
  LO: 'airOut',
  POP: 'airOut',
} as const

export type Outcome = (typeof OUTCOMES)[keyof typeof OUTCOMES]

export interface PlateAppearance extends Play, Situation {
  /** Which plate appearance this was on the year for each of them, starting at 1. */
  number: { batter: number; pitcher: number }
}

const ROW_LABELS = ['Pitcher', 'Batter', 'Outcome', 'Runs']
const FIRST_PA_COLUMN = 4

export function parseDate(text: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(text.trim())
  if (!match) return null
  const [, month = '', day = '', year = ''] = match
  return `20${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

export function parseCsv(csv: string): string[][] {
  return csv
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => line.split(',').map((cell) => cell.trim()))
}

/** Returns every plate appearance in the order it was played. Throws on anything it can't read. */
export function parseGameLog(csv: string): PlateAppearance[] {
  const rows = parseCsv(csv)
  const plays: Play[] = []

  for (let i = 0; i < rows.length; i++) {
    const date = parseDate(rows[i]?.[0] ?? '')
    if (!date) continue

    const block = rows.slice(i, i + ROW_LABELS.length)
    ROW_LABELS.forEach((label, offset) => {
      if (block[offset]?.[1] !== label) {
        throw new Error(`${date}: expected a "${label}" row, found "${block[offset]?.[1] ?? 'nothing'}"`)
      }
    })
    const [pitchers = [], batters = [], outcomes = [], runs = []] = block

    const width = Math.max(...block.map((row) => row.length))
    for (let col = FIRST_PA_COLUMN; col < width; col++) {
      const pitcher = pitchers[col] ?? ''
      const batter = batters[col] ?? ''
      const code = outcomes[col] ?? ''
      const runText = runs[col] ?? ''
      if (!pitcher && !batter && !code && !runText) continue // spacer column

      const where = `${date}, column ${col + 1}`
      const outcome = (OUTCOMES as Record<string, Outcome>)[code.toUpperCase()]
      if (!pitcher || !batter) throw new Error(`${where}: missing pitcher or batter`)
      if (!outcome) throw new Error(`${where}: unknown outcome "${code}"`)
      if (!/^\d*$/.test(runText)) throw new Error(`${where}: runs should be a number, found "${runText}"`)

      plays.push({ date, pitcher, batter, outcome, runs: Number(runText) })
    }
  }
  return renumber(addSituations(plays))
}

/** Numbers each player's plate appearances from 1, in order, counting only the ones given. */
export function renumber(log: readonly (Play & Situation)[]): PlateAppearance[] {
  const batted = new Map<string, number>()
  const pitched = new Map<string, number>()
  const next = (tally: Map<string, number>, name: string) => {
    const number = (tally.get(name) ?? 0) + 1
    tally.set(name, number)
    return number
  }
  return log.map((pa) => ({ ...pa, number: { batter: next(batted, pa.batter), pitcher: next(pitched, pa.pitcher) } }))
}
