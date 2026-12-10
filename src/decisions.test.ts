import { describe, expect, it } from 'vitest'
import { decisionsFor } from './decisions'
import type { Play } from './situations'

/** Plays a day from each inning's pitcher, runs and outs: "A2" is A giving up 2 runs, "A2/1" is stopping at 1 out. */
function decision(day: string) {
  const plays = day.split(' ').flatMap((inning): Play[] => {
    const [, pitcher = '', runs = '', outs = '3'] = /^(\w)(\d+)(?:\/(\d))?$/.exec(inning) ?? []
    const play = { date: '2026-05-02', pitcher, batter: 'Batter' }
    return [
      { ...play, outcome: 'single', runs: Number(runs) },
      ...Array.from({ length: Number(outs) }, (): Play => ({ ...play, outcome: 'strikeout', runs: 0 })),
    ]
  })
  return decisionsFor(plays)[0]!
}
const decide = (day: string) => {
  const { winner, loser } = decision(day)
  return [winner, loser]
}

describe('pitching decisions', () => {
  it('gives the win to the fewest runs and the loss to the most', () => {
    expect(decide('A1 B0 C2 A1 B0 C0 A1 B1 C0')).toEqual(['B', 'A'])
  })

  it('gives nobody the win or the loss on a tie', () => {
    expect(decide('A1 B1 C2 A0 B0 C0 A0 B0 C0')).toEqual([null, 'C'])
    expect(decide('A2 B2 C1 A0 B0 C0 A0 B0 C0')).toEqual(['C', null])
  })

  it('gives a tied win to everyone level on the fewest runs', () => {
    expect(decision('A1 B1 C2 A0 B0 C0 A0 B0 C0').tiedWinners).toEqual(['A', 'B'])
    expect(decision('A1 B0 C2 A0 B0 C0 A0 B0 C0').tiedWinners).toEqual([])
  })

  it('ignores innings that not everyone pitched', () => {
    expect(decide('A0 B1 A0 B0 A0 B0 A5')).toEqual(['A', 'B'])
  })

  it('leaves out anyone with fewer than three innings', () => {
    expect(decide('A1 B2 C0 A0 B0 C0 A0 B0 A0 B0')).toEqual(['A', 'B'])
  })

  it('counts unfinished innings as whole ones', () => {
    expect(decide('A1 B0 A1 B0 A0 B3/1')).toEqual(['A', 'B'])
    expect(decide('A1 B2 C9 A0 B0 C0 A0 B0 C0/0')).toEqual(['A', 'C'])
  })
})
