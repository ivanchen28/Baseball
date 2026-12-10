import { expect, it } from 'vitest'
import { gameDayBands } from './gameDayBands'

const days = (...dates: string[]) => dates.map((date) => ({ date }))

it('gives every player the same width for a day and centres the shorter ones', () => {
  const busy = days('05-01', '05-01', '05-01', '05-01', '05-01', '05-08', '05-08')
  const quiet = days('05-01', '05-08', '05-08', '05-08', '05-08')
  const { bands, positions } = gameDayBands([busy, quiet])

  expect(bands).toEqual([
    { date: '05-01', start: 0, width: 5 },
    { date: '05-08', start: 5, width: 4 },
  ])
  expect(positions).toEqual([
    [0, 1, 2, 3, 4, 6, 7],
    [2, 5, 6, 7, 8],
  ])
})

it('keeps a day in date order even when only a later player was there', () => {
  const { bands, positions } = gameDayBands([days('05-08'), days('05-01', '05-01')])
  expect(bands.map((band) => band.date)).toEqual(['05-01', '05-08'])
  expect(positions).toEqual([[2], [0, 1]])
})
