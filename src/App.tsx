import { useMemo, useState } from 'react'
import { FilterBar } from './components/FilterBar'
import { StatsTable } from './components/StatsTable'
import { TrendChart } from './components/TrendChart'
import { defaultFilters, isDefault } from './filters'
import { formatDate } from './format'
import { renumber } from './gameLog'
import { filterByDate, players } from './season'

const longDate = (date: string) => formatDate(date, { month: 'short', day: 'numeric', year: 'numeric' })

export function App() {
  const [filters, setFilters] = useState(defaultFilters)
  const { season, range, split } = filters

  // Everything below reads from this one filtered log. Plate appearances are renumbered within a split, so that
  // rolling values count along only the ones in it.
  const splitLog = useMemo(() => (split ? renumber(season.log.filter(split.matches)) : season.log), [season, split])
  const log = useMemo(() => filterByDate(splitLog, range), [splitLog, range])
  const shown = useMemo(() => players.filter((name) => filters.players.includes(name)), [filters.players])
  const days = useMemo(() => new Set(log.map((pa) => pa.date)), [log])
  const gameCount = days.size
  // A win is for the whole day, so it can't be split by inning, runners and so on.
  const decisions = useMemo(
    () => (split && !split.wholeDays ? null : season.decisions.filter(({ date }) => days.has(date))),
    [season, split, days],
  )

  return (
    <>
      <header className="topbar">
        <div className="masthead">
          <div className="brand">
            <img src="./ball.svg" alt="" width={36} height={36} />
            <div>
              <h1>Basedball</h1>
              <p>{season.year} season stats</p>
            </div>
          </div>
          <button
            type="button"
            className="reset"
            title="Go back to the default filters"
            disabled={isDefault(filters)}
            onClick={() => setFilters(defaultFilters)}
          >
            Reset
          </button>
        </div>

        <FilterBar
          filters={{ ...filters, players: shown }}
          onChange={(changes) => setFilters((current) => ({ ...current, ...changes }))}
        />
      </header>

      <div className="page">
        <p className="scope" role="status">
          {gameCount === 0
            ? (split ? `No plate appearances for “${split.label}” in this date range` : 'No games in this date range')
            : `${gameCount} game ${gameCount === 1 ? 'day' : 'days'} · ${log.length.toLocaleString('en-US')} plate appearances · ${longDate(range.from)} to ${longDate(range.to)}${split ? ` · ${split.label}` : ''}`}
        </p>

        <main>
          <TrendChart log={log} seasonLog={splitLog} players={shown} />
          <StatsTable role="batter" season={season} log={log} decisions={decisions} players={shown} />
          <StatsTable role="pitcher" season={season} log={log} decisions={decisions} players={shown} />
        </main>
      </div>
    </>
  )
}
