import { describe, expect, it } from 'vitest'
import { parseGameLog } from './gameLog'
import { presetsFor } from './presets'
import { groupSeasons } from './season'

const day = (date: string) => `${date},Pitcher,,,A,A\n,Batter,,,B,B\n,Outcome,,,H,K\n,Runs,,,,\n`
const [newest, oldest, ...others] = groupSeasons(parseGameLog(['9/5/26', '4/10/27', '4/17/27'].map(day).join('')))

describe('seasons', () => {
  it('has one per year, newest first', () => {
    expect([newest?.year, oldest?.year, others]).toEqual(['2027', '2026', []])
    expect(newest).toMatchObject({ days: ['2027-04-10', '2027-04-17'], start: '2027-04-10', end: '2027-04-17' })
  })

  it('numbers plate appearances from 1 each year', () => {
    expect(newest?.log.map((pa) => pa.number.batter)).toEqual([1, 2, 3, 4])
  })

  it('only offers periods that were played', () => {
    expect(presetsFor(newest!).all.map(({ id }) => id)).toEqual(['season', 'first-half', '2027-04'])
    expect(presetsFor(oldest!).all.map(({ id }) => id)).toEqual(['season', 'second-half', '2026-09'])
  })
})
