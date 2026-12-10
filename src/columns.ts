import { fixed, integer, percent, rate } from './format'
import type { Line, Role } from './stats'

export type Row = Line & { 'aOPS+': number; W: number; WT: number; L: number }

export interface Column {
  key: keyof Row
  label: string
  title: string
  /** Counting stats only ever add up, so a rolling value means nothing for them. */
  kind: 'average' | 'count'
  format: (value: number) => string
}

const average = (key: keyof Row, title: string, format = rate): Column => ({ key, label: key, title, kind: 'average', format })
const total = (key: keyof Row, title: string, format = integer): Column => ({ key, label: key, title, kind: 'count', format })

const columnsFor = (role: Role): Column[] => [
  total('PA', 'Plate appearances'),
  ...(role === 'pitcher'
    ? [
        total('W', 'Wins: days giving up the fewest runs, over the innings everyone pitched'),
        total('WT', 'Tied wins: days level with someone else on the fewest runs. The total counts each day once'),
        total('L', 'Losses: days giving up the most runs, over the innings everyone pitched'),
        total('IP', 'Innings pitched, with thirds as decimals', fixed(2)),
        average('ERA', 'Runs allowed per nine innings', fixed(2)),
        average('WHIP', 'Walks and hits per inning pitched', fixed(3)),
        average('FIP', 'Fielding independent pitching', fixed(2)),
        average('BB/9', 'Walks per nine innings', fixed(2)),
        average('K/9', 'Strikeouts per nine innings', fixed(2)),
      ]
    : []),
  total('AB', 'At-bats'),
  role === 'batter' ? { ...total('R', 'Runs batted in'), label: 'RBI' } : total('R', 'Runs allowed'),
  total('H', 'Hits'),
  total('2B', 'Doubles'),
  total('3B', 'Triples'),
  total('HR', 'Home runs'),
  total('BB', 'Walks'),
  total('K', 'Strikeouts'),
  total('HBP', 'Hit by pitch'),
  total('SF', 'Sacrifice flies'),
  total('GIDP', 'Grounded into double play'),
  average('AVG', 'Batting average'),
  average('OBP', 'On-base percentage'),
  average('SLG', 'Slugging percentage'),
  average('OPS', 'On-base plus slugging'),
  average('BB%', 'Walks per plate appearance', percent),
  average('K%', 'Strikeouts per plate appearance', percent),
  average('ISO', 'Isolated power (SLG − AVG)'),
  total('AO', 'Air outs, including sacrifice flies'),
  total('GO', 'Ground outs, including double plays'),
  average('GO/AO', 'Ground outs per air out', fixed(2)),
  average('BABIP', 'Batting average on balls in play'),
  average('wOBA', 'Weighted on-base average'),
  average('OPS+', 'OPS against the MLB average (100)', integer),
  average('wRC+', 'Weighted runs created against the MLB average (100)', integer),
  average('aOPS+', 'OPS against the average of everyone who played, with these filters (100)', integer),
]

/** Stats where the lowest value leads. Workload and neutral ones, like PA and GO/AO, go to the highest. */
export const LOWER_IS_BETTER: Record<Role, ReadonlySet<keyof Row>> = {
  batter: new Set<keyof Row>(['K', 'K%', 'GIDP', 'AO', 'GO']),
  pitcher: new Set<keyof Row>([
    'L', 'R', 'H', '2B', '3B', 'HR', 'BB', 'HBP', 'SF', 'ERA', 'WHIP', 'FIP', 'BB/9', 'BB%',
    'AVG', 'OBP', 'SLG', 'OPS', 'ISO', 'BABIP', 'wOBA', 'OPS+', 'wRC+', 'aOPS+',
  ]),
}

export const COLUMNS: Record<Role, Column[]> = { batter: columnsFor('batter'), pitcher: columnsFor('pitcher') }
