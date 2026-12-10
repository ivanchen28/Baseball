import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCsv, parseDate, parseGameLog, type PlateAppearance } from './gameLog'
import { adjustedOpsPlus, DEFAULT_ROLLING_WINDOW, isQualified, line, ROLLING_WINDOWS, trend, type Line } from './stats'

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
const inputs = read('inputs.csv')
const log = parseGameLog(inputs)

/** Rows of totals.csv, keyed by 'season' or ISO date, then role and player. */
interface SheetRow {
  section: string
  role: 'batter' | 'pitcher'
  player: string
  cells: Record<string, string>
}

function readTotals(): SheetRow[] {
  const [header = [], ...rows] = parseCsv(read('totals.csv'))
  const result: SheetRow[] = []
  let section = ''
  for (const row of rows) {
    const label = row[0] ?? ''
    if (parseDate(label)) section = parseDate(label)!
    else if (/(Batting|Pitching)$/.test(label)) section = 'season'
    const player = row[1] || row[2]
    if (label === 'Date' || !player || !Number(row[3])) continue
    result.push({
      section,
      role: row[1] ? 'batter' : 'pitcher',
      player,
      cells: Object.fromEntries(header.map((name, i) => [name, row[i] ?? ''])),
    })
  }
  return result
}

const sheet = readTotals()
const days = new Set(log.map((pa) => pa.date))
const sheetDays = new Set(sheet.map((row) => row.section).filter((section) => section !== 'season'))
// Season rows only compare when the sheet covers exactly the games in the log.
const sheetIsCurrent = days.size === sheetDays.size && [...days].every((day) => sheetDays.has(day))

const select = (row: SheetRow): PlateAppearance[] =>
  log.filter(
    (pa) =>
      (row.section === 'season' || pa.date === row.section) &&
      (row.player === 'TOTAL' || pa[row.role] === row.player),
  )

const flyOuts = (() => {
  // totals.csv leaves the outcome "Fly" out of AO. Re-read the log with those removed to compare like for like.
  const withoutFly = inputs.replace(/(?<=,)Fly(?=,|\r|\n|$)/g, 'K')
  const other = parseGameLog(withoutFly)
  return new Set(log.filter((_, i) => other[i]!.outcome !== log[i]!.outcome))
})()

describe('game log', () => {
  it('rejects outcomes it does not know', () => {
    const csv = '4/19/26,Pitcher,,,A\n,Batter,,,B\n,Outcome,,,XX\n,Runs,,,\n'
    expect(() => parseGameLog(csv)).toThrow('2026-04-19, column 5: unknown outcome "XX"')
  })
})

describe('matches totals.csv', () => {
  const rows = sheet.filter((row) => (row.section === 'season' ? sheetIsCurrent : days.has(row.section)))

  it('has rows to compare', () => expect(rows.length).toBeGreaterThan(200))

  it.each(rows.map((row) => [`${row.section} ${row.role} ${row.player}`, row] as const))('%s', (_, row) => {
    const pas = select(row)
    const actual = line(pas)
    const { cells } = row

    const counts = ['PA', 'AB', 'H', '2B', '3B', 'HR', 'BB', 'K', 'HBP', 'SF', 'GIDP', 'GO'] as const
    for (const stat of counts) expect(actual[stat], stat).toBe(Number(cells[stat]))
    expect(actual.R, 'RBI/R').toBe(Number(cells['RBI/R']))
    expect(actual.AO - pas.filter((pa) => flyOuts.has(pa)).length, 'AO').toBe(Number(cells.AO))

    const close = (stat: keyof Line, tolerance: number, scale = 1) => {
      const expected = parseFloat(cells[stat] ?? '')
      if (Number.isFinite(expected) && Number.isFinite(actual[stat])) {
        expect(Math.abs(actual[stat] * scale - expected), `${stat}: ${actual[stat] * scale} vs ${expected}`)
          .toBeLessThanOrEqual(tolerance)
      }
    }
    for (const stat of ['AVG', 'OBP', 'SLG', 'OPS', 'ISO', 'BABIP'] as const) close(stat, 0.00051)
    for (const stat of ['BB%', 'K%'] as const) close(stat, 0.051, 100)
    close('OPS+', row.player === 'TOTAL' ? 1 : 0.51)

    // The sheet weighs singles at 0.97 from Aug 3 on. Its season rows and earlier days still use 0.89.
    if (row.section !== 'season' && row.section >= '2026-08-03') {
      close('wOBA', 0.00051)
      close('wRC+', 0.51)
    }
    if (row.role === 'pitcher' && row.player !== 'TOTAL') {
      close('IP', 0.0051)
      for (const stat of ['WHIP', 'FIP', 'BB/9', 'K/9'] as const) close(stat, 0.0051)
      if (cells.ERA) close('ERA', 0.0051) // daily ERA is blank before July
    }
    if (row.section === 'season') {
      const expected = Number(cells['aOPS+'])
      expect(Math.abs(adjustedOpsPlus(actual, line(log)) - expected), 'aOPS+').toBeLessThanOrEqual(0.51)
    }
  })
})

describe('qualifying', () => {
  it('takes 15% of everyone’s plate appearances', () => {
    const everyone = line(log.slice(0, 100))
    expect(isQualified(line(log.slice(0, 15)), everyone)).toBe(true)
    expect(isQualified(line(log.slice(0, 14)), everyone)).toBe(false)
  })
})

describe('trend', () => {
  const last = (mode: 'cumulative' | 'rolling', player: string) => trend(log, 'batter', player, 'OPS', mode).at(-1)?.value

  it('ends on the season total', () => {
    expect(last('cumulative', 'Ivan')).toBe(line(log.filter((pa) => pa.batter === 'Ivan')).OPS)
  })

  it('follows pitchers and counting stats too', () => {
    const faced = log.filter((pa) => pa.pitcher === 'Ivan')
    const homeRuns = trend(log, 'pitcher', 'Ivan', 'HR', 'cumulative')
    expect(homeRuns.at(-1)).toMatchObject({ number: faced.length, value: line(faced).HR })
    expect(trend(log, 'pitcher', 'Ivan', 'ERA', 'rolling').at(-1)?.value).toBe(line(faced.slice(-DEFAULT_ROLLING_WINDOW)).ERA)
  })

  it('passes through every to-date value when plotted by plate appearance', () => {
    const points = trend(log, 'batter', 'Ivan', 'OPS', 'everyPa')
    expect(points.length).toBe(log.filter((pa) => pa.batter === 'Ivan').length)
    const byNumber = new Map(points.map((point) => [point.number, point]))
    const daily = trend(log, 'batter', 'Ivan', 'OPS', 'cumulative')
    expect(daily.map(({ number }) => byNumber.get(number))).toEqual(daily)
  })

  it('uses only the latest plate appearances when rolling', () => {
    const recent = log.filter((pa) => pa.batter === 'Ivan').slice(-DEFAULT_ROLLING_WINDOW)
    expect(last('rolling', 'Ivan')).toBe(line(recent).OPS)
  })

  it.each(ROLLING_WINDOWS)('can roll over %i plate appearances', (size) => {
    const points = trend(log, 'batter', 'Ivan', 'OPS', 'rolling', size)
    expect(points.findIndex((point) => point.value !== null)).toBe(size - 1)
    expect(points.at(-1)?.value).toBe(line(log.filter((pa) => pa.batter === 'Ivan').slice(-size)).OPS)
  })

  it('has one rolling point per plate appearance, numbered across the year', () => {
    const august = log.filter((pa) => pa.date >= '2026-08-01')
    const before = log.filter((pa) => pa.batter === 'Ivan' && pa.date < '2026-08-01').length
    const points = trend(august, 'batter', 'Ivan', 'OPS', 'rolling')
    expect(points.length).toBe(august.filter((pa) => pa.batter === 'Ivan').length)
    expect(points.map((point) => point.number)).toEqual(points.map((_, i) => before + i + 1))
    expect(points.findIndex((point) => point.value !== null)).toBe(DEFAULT_ROLLING_WINDOW - 1)
  })

  it('has no rolling value before the window fills', () => {
    expect(trend(log, 'batter', 'Smeet', 'OPS', 'rolling').every((point) => point.value === null)).toBe(true)
  })
})
