import { useEffect, useState } from 'react'
import { fullRange, type Filters } from '../filters'
import { presetsFor } from '../presets'
import { seasons, type Season } from '../season'
import { allSplits, SPLIT_GROUPS } from '../splits'
import { PlayerSelect } from './PlayerSelect'

interface Props {
  filters: Filters
  onChange: (changes: Partial<Filters>) => void
}

export function FilterBar({ filters, onChange }: Props) {
  const { season, range, split, players } = filters
  const { fullSeason, halves, months, all } = presetsFor(season)
  const preset = all.find(({ from, to }) => from === range.from && to === range.to)

  return (
    <section className="filters" aria-label="Filters">
      <label className="field">
        <span>Year</span>
        <select
          className="control"
          value={season.year}
          onChange={(event) => {
            const next = seasons.find(({ year }) => year === event.target.value)
            if (next) onChange({ season: next, range: fullRange(next) })
          }}
        >
          {seasons.map(({ year }) => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>

      <label className="field">
        <span>Period</span>
        <select
          className="control"
          value={preset?.id ?? 'custom'}
          onChange={(event) => {
            const next = all.find(({ id }) => id === event.target.value)
            if (next) onChange({ range: { from: next.from, to: next.to } })
          }}
        >
          {!preset && <option value="custom">Custom range</option>}
          <option value={fullSeason.id}>{fullSeason.label}</option>
          <optgroup label="Halves">
            {halves.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </optgroup>
          <optgroup label="Months">
            {months.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </optgroup>
        </select>
      </label>

      <DateField
        label="From"
        season={season}
        value={range.from}
        onChange={(from) => onChange({ range: { from, to: from > range.to ? from : range.to } })}
      />
      <DateField
        label="To"
        season={season}
        value={range.to}
        onChange={(to) => onChange({ range: { from: to < range.from ? to : range.from, to } })}
      />

      <PlayerSelect selected={players} onChange={(players) => onChange({ players })} />

      <label className="field split-select">
        <span>Split</span>
        <select
          className="control"
          value={split?.id ?? 'none'}
          onChange={(event) => onChange({ split: allSplits.find(({ id }) => id === event.target.value) ?? null })}
        >
          <option value="none">None</option>
          {SPLIT_GROUPS.map(({ label, splits }) => (
            <optgroup key={label} label={label}>
              {splits.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
    </section>
  )
}

interface DateFieldProps {
  label: string
  season: Season
  value: string
  onChange: (date: string) => void
}

/** Keeps half-typed dates to itself and only reports ones that fall inside the season. */
function DateField({ label, season, value, onChange }: DateFieldProps) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])

  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="control"
        type="date"
        min={season.start}
        max={season.end}
        value={draft}
        onChange={(event) => {
          const next = event.target.value
          setDraft(next)
          if (next >= season.start && next <= season.end) onChange(next)
        }}
        onBlur={() => setDraft(value)}
      />
    </label>
  )
}
