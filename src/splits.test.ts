import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCsv, parseDate, parseGameLog, renumber } from './gameLog'
import { AWAY_GAMES, HOME } from './locations'
import { addSituations, type Play } from './situations'
import { allSplits, SPLIT_GROUPS } from './splits'

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
const log = parseGameLog(read('inputs.csv'))

/** "Ann>Bob walk+1" is Ann pitching to Bob, who walks with one run scoring. */
const play = (text: string): Play => {
  const [, pitcher = '', batter = '', outcome = '', runs = '0'] = /^(\w+)>(\w+) (\w+)(?:\+(\d))?$/.exec(text) ?? []
  return { date: '2026-05-02', pitcher, batter, outcome: outcome as Play['outcome'], runs: Number(runs) }
}
const situations = (...plays: string[]) =>
  addSituations(plays.map(play)).map(({ inning, outs, runners, spot }) => [inning, outs, runners, spot])

describe('situations', () => {
  it('tracks outs, runners and batting order through a turn', () => {
    expect(
      situations('A>B walk', 'A>C single', 'A>B groundout', 'A>C walk', 'A>B walk+1', 'A>C doublePlay', 'B>C strikeout'),
    ).toEqual([
      [1, 0, 0, 1],
      [1, 0, 1, 2],
      [1, 0, 2, 1],
      [1, 1, 2, 2],
      [1, 1, 3, 1],
      [1, 1, 3, 2],
      [1, 0, 0, 1],
    ])
  })

  it('clears the bases on a home run', () => {
    expect(situations('A>B walk', 'A>C homeRun+2', 'A>B walk').at(-1)).toEqual([1, 0, 0, 1])
  })

  it('starts a new inning when someone pitches again', () => {
    const out = (pitcher: string, batter: string) => Array(3).fill(`${pitcher}>${batter} strikeout`)
    const innings = situations(...out('A', 'B'), ...out('B', 'A'), ...out('C', 'A'), ...out('A', 'B'), ...out('A', 'B'))
    expect(innings.map(([inning]) => inning)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3])
  })

  it('keeps a stray batter after the third out in the same inning', () => {
    const plays = ['A>B walk', 'A>B strikeout', 'A>B strikeout', 'A>B strikeout', 'A>B single', 'B>A strikeout']
    expect(situations(...plays).slice(-2)).toEqual([
      [1, 2, 1, 1],
      [1, 0, 0, 1],
    ])
  })
})

describe('splits', () => {
  it.each(SPLIT_GROUPS.filter(({ label }) => label !== 'Runners'))('$label covers every play once', ({ splits }) => {
    expect(log.filter((pa) => splits.filter((split) => split.matches(pa)).length !== 1)).toEqual([])
  })

  it('covers every play once by number of runners', () => {
    const counts = allSplits.filter(({ id }) => ['empty', 'one-on', 'two-on', 'loaded'].includes(id))
    expect(log.filter((pa) => counts.filter((split) => split.matches(pa)).length !== 1)).toEqual([])
  })

  it('numbers plate appearances within the split', () => {
    const loaded = renumber(log.filter((pa) => pa.runners === 3)).filter((pa) => pa.batter === 'Ivan')
    expect(loaded.map((pa) => pa.number.batter)).toEqual(loaded.map((_, i) => i + 1))
  })

  it('agrees with totals.csv about where we played', () => {
    const days = new Set(log.map((pa) => pa.date))
    let date = ''
    for (const [label = ''] of parseCsv(read('totals.csv'))) {
      if (parseDate(label)) date = parseDate(label)!
      else if (label && label !== 'Date' && days.has(date)) expect(AWAY_GAMES[date] ?? HOME, date).toBe(label)
    }
  })
})
