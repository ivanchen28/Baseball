import { scaleLinear } from 'd3-scale'
import { curveMonotoneX, line as linePath } from 'd3-shape'
import { useCallback, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { COLUMNS, type Column } from '../columns'
import { formatDate, toTime } from '../format'
import { gameDayBands } from '../gameDayBands'
import type { PlateAppearance } from '../gameLog'
import { playerColor } from '../season'
import { DEFAULT_ROLLING_WINDOW, line, trend, type Line, type Role, type RollingWindow, type TrendMode } from '../stats'
import { ChartMenu } from './ChartMenu'
import { Segmented } from './Segmented'

const ROLES = [
  { value: 'batter', label: 'Batting' },
  { value: 'pitcher', label: 'Pitching' },
] as const

/**
 * Some table stats are left out. GO/AO isn't worth graphing, the baseline for aOPS+ is the whole date range, so it
 * has no value part-way through, and wins and losses belong to game days rather than plate appearances.
 */
type ChartColumn = Column & { key: keyof Line }
const NOT_CHARTED: ReadonlySet<Column['key']> = new Set<Column['key']>(['GO/AO', 'aOPS+', 'W', 'WT', 'L'])
const isChartable = (column: Column): column is ChartColumn => !NOT_CHARTED.has(column.key)
const CHARTABLE = { batter: COLUMNS.batter.filter(isChartable), pitcher: COLUMNS.pitcher.filter(isChartable) }
const GROUPS = [
  { kind: 'average', label: 'Averages' },
  { kind: 'count', label: 'Counting stats' },
] as const
const DEFAULT_STAT = 'OPS'

/** The words that change between batting and pitching. */
const WORDS = {
  batter: { title: 'Batting', did: 'batted' },
  pitcher: { title: 'Pitching', did: 'pitched' },
}

const HEIGHT = 440
const LABEL_SPACING = 20
/** Roughly how many horizontal gridlines to aim for. They always land on round numbers. */
const GRIDLINES = 8
const NARROW = 640
/** Plate appearances either side that soften a line drawn through every one. Tooltips and labels keep the exact values. */
const SMOOTHING = 10
/**
 * Averages jump around wildly over a player's first few plate appearances (one home run is a 5.000 OPS). The y axis
 * ignores this many of them, or half if there aren't enough, and lets the line run off the edge instead.
 */
const SETTLING_IN = 25
/** Room a date label needs, and the narrowest game day worth drawing a divider for. */
const DATE_LABEL_WIDTH = 56
const MIN_DIVIDED_BAND = 14

/** What the x axis counts: calendar time, plate appearances, or plate appearances lined up by game day. */
type Axis = 'calendar' | 'number' | 'gameDay'

const SHORT_DATE = { month: 'short', day: 'numeric' } as const
const LONG_DATE = { ...SHORT_DATE, weekday: 'short', year: 'numeric' } as const

interface Props {
  log: PlateAppearance[]
  /** The same split without the date filter, for season averages. */
  seasonLog: PlateAppearance[]
  players: string[]
}

export function TrendChart({ log, seasonLog, players }: Props) {
  const [role, setRole] = useState<Role>('batter')
  const [stat, setStat] = useState<keyof Line>(DEFAULT_STAT)
  const [chosenMode, setMode] = useState<TrendMode>('cumulative')
  const [alignDays, setAlignDays] = useState(true)
  const [rollingWindow, setRollingWindow] = useState<RollingWindow>(DEFAULT_ROLLING_WINDOW)

  const columns = CHARTABLE[role]
  // Pitching-only stats like ERA have no batting version to show.
  const column = columns.find(({ key }) => key === stat) ?? columns.find(({ key }) => key === DEFAULT_STAT)!
  const counting = column.kind === 'count'
  const mode = counting && chosenMode === 'rolling' ? 'cumulative' : chosenMode
  const axis: Axis = mode === 'cumulative' ? 'calendar' : alignDays ? 'gameDay' : 'number'

  return (
    <section className="card" aria-label="Trend chart">
      <div className="card-controls">
        <Segmented label="Batting or pitching" options={ROLES} value={role} onChange={setRole} />
        <select
          className="control"
          aria-label="Stat"
          value={column.key}
          onChange={(event) => setStat(event.target.value as keyof Line)}
        >
          {GROUPS.map(({ kind, label }) => (
            <optgroup key={kind} label={label}>
              {columns
                .filter((option) => option.kind === kind)
                .map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
            </optgroup>
          ))}
        </select>
        <Segmented
          label="Values"
          options={[
            { value: 'cumulative', label: 'To date', title: 'Season so far after each game day' },
            { value: 'everyPa', label: 'To PA', title: 'Season so far after each plate appearance' },
            {
              value: 'rolling',
              label: `Rolling ${rollingWindow} PA`,
              disabled: counting,
              title: counting ? 'Rolling values only apply to averages' : undefined,
            },
          ]}
          value={mode}
          onChange={setMode}
        />
        <ChartMenu
          rollingWindow={rollingWindow}
          onRollingWindowChange={setRollingWindow}
          alignDays={alignDays}
          onAlignDaysChange={setAlignDays}
          byPa={mode !== 'cumulative'}
        />
      </div>
      <Plot
        log={log}
        seasonLog={seasonLog}
        players={players}
        role={role}
        column={column}
        mode={mode}
        axis={axis}
        rollingWindow={rollingWindow}
      />
    </section>
  )
}

interface PlotProps extends Props {
  role: Role
  column: ChartColumn
  mode: TrendMode
  axis: Axis
  rollingWindow: RollingWindow
}

function Plot({ log, seasonLog, players, role, column, mode, axis, rollingWindow }: PlotProps) {
  const clipId = useId()
  const { key: stat, format } = column
  const words = WORDS[role]
  const [width, setWidth] = useState(0)
  const [hovered, setHovered] = useState<number | null>(null)

  // A ref callback rather than an effect: the element is replaced when the chart goes to and from its empty state.
  const frame = useCallback((element: HTMLDivElement) => {
    const measure = () => setWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const days = useMemo(() => [...new Set(log.map((pa) => pa.date))], [log])
  const { series, bands } = useMemo(() => {
    const trends = players.map((name) => trend(log, role, name, stat, mode, rollingWindow))
    const { bands, positions } = axis === 'gameDay' ? gameDayBands(trends) : { bands: [], positions: [] }

    const series = players.map((name, player) => {
      const heights = smooth(
        trends[player]!.flatMap(({ value }) => (value === null ? [] : [value])),
        mode === 'cumulative' ? 0 : SMOOTHING,
      ).values()
      const points = trends[player]!.map((point, i) => ({
        ...point,
        at: axis === 'gameDay' ? positions[player]![i]! : axis === 'number' ? point.number : toTime(point.date),
        height: point.value === null ? null : heights.next().value!,
      }))

      const byPosition = new Map(points.map((point) => [point.at, point]))
      // In the padding around a player's day, point at the nearest plate appearance they had that day.
      for (const band of bands) {
        const own = points.filter((point) => point.date === band.date)
        if (own.length === 0) continue
        for (let at = band.start; at < band.start + band.width; at++) {
          byPosition.set(at, own[Math.min(Math.max(at - own[0]!.at, 0), own.length - 1)]!)
        }
      }
      return { name, color: playerColor(name), byPosition, points: points.filter(hasValue) }
    })
    return { series, bands }
  }, [log, players, role, stat, mode, axis, rollingWindow])
  const drawn = series.filter(({ points }) => points.length > 0)
  /** Where each rolling line sits over the whole season, as something to compare it with. */
  const seasonAverages = useMemo(
    () =>
      mode === 'rolling'
        ? players
            .map((name) => ({ name, value: line(seasonLog.filter((pa) => pa[role] === name))[stat] }))
            .filter(({ value }) => Number.isFinite(value))
        : [],
    [seasonLog, players, role, stat, mode],
  )
  /** Every place along the x axis that can be pointed at, left to right. */
  const stops = useMemo(() => {
    if (axis === 'calendar') return days.map(toTime)
    const reachable = series.flatMap(({ byPosition }) => [...byPosition].filter(([, point]) => hasValue(point)))
    return [...new Set(reachable.map(([at]) => at))].sort((a, b) => a - b)
  }, [days, series, axis])

  if (drawn.length === 0) {
    return (
      <div className="plot" ref={frame}>
        <p className="empty">
          {players.length === 0
            ? 'Choose at least one player to see their trend.'
            : mode === 'rolling'
              ? `None of the chosen players has ${rollingWindow} plate appearances with these filters.`
              : `None of the chosen players ${words.did} with these filters.`}
        </p>
      </div>
    )
  }

  const narrow = width < NARROW
  const margin = { top: 16, right: narrow ? 14 : 108, bottom: 32, left: 46 }
  const plotRight = Math.max(margin.left + 1, width - margin.right)
  const plotBottom = HEIGHT - margin.bottom

  const bandAt = (at: number) => bands.find(({ start, width }) => at >= start && at < start + width)
  // Whole days only, so the first one keeps its full width even though no window fills until part-way through it.
  const shownBands = bands.filter(({ start, width }) => start + width > stops[0]!)
  const x = scaleLinear()
    .domain([shownBands[0]?.start ?? stops[0]!, stops.at(-1)!])
    .range([margin.left + 8, plotRight - 8])
  /** Lines between one game day and the next. On the calendar that is halfway between the two dates. */
  const dividers = {
    calendar: () => stops.slice(1).map((at, i) => x((stops[i]! + at) / 2)),
    number: () => [],
    gameDay: () => shownBands.slice(1).map(({ start }) => x(start - 0.5)),
  }[axis]()
  const showDividers = (plotRight - margin.left) / (dividers.length + 1) >= MIN_DIVIDED_BAND
  const averages = seasonAverages.filter(({ name }) => drawn.some((player) => player.name === name))
  const values = [
    ...drawn.flatMap(({ points }) => {
      const settling = mode === 'everyPa' && column.kind === 'average'
      return points.slice(settling ? Math.min(SETTLING_IN, Math.floor(points.length / 2)) : 0).map((point) => point.value)
    }),
    ...averages.map(({ value }) => value),
  ]
  const low = Math.min(...values)
  const high = Math.max(...values)
  const padding = (high - low) * 0.06 || Math.abs(high) * 0.1 || 1
  // Counts are measured from zero. Averages zoom in on the range they cover, and only OPS+ and wRC+ go negative.
  const floor = column.kind === 'count' ? 0 : low < 0 ? low - padding : Math.max(0, low - padding)
  const y = scaleLinear()
    .domain([floor, high + padding])
    .range([plotBottom, margin.top])
  // Averages end just past the data. Rounding out to a gridline can leave half the chart empty.
  if (column.kind === 'count') y.nice(GRIDLINES)

  const inView = (height: number) => y(height) >= margin.top && y(height) <= plotBottom

  const xTicks = {
    calendar: () => calendarTicks(days, x),
    number: () =>
      x.ticks(Math.max(2, Math.floor(width / 110))).filter(Number.isInteger).map((at) => ({ at, label: `PA ${at}` })),
    gameDay: () =>
      spaced(shownBands.map(({ date, start, width }) => ({ at: start + (width - 1) / 2, label: formatDate(date, SHORT_DATE) })), x),
  }[axis]()

  const path = linePath<{ at: number; height: number }>()
    .x((point) => x(point.at))
    .y((point) => y(point.height))
    .curve(curveMonotoneX)

  const labels = narrow ? [] : endLabels(
    drawn
      .map(({ name, points }) => ({ name, end: points.at(-1)! }))
      // A line that stops early would need a leader across the whole plot; its legend entry covers it.
      .filter(({ end }) => x(end.at) > plotRight - (plotRight - margin.left) * 0.2)
      .map(({ name, end }) => ({ name, value: end.value, x: x(end.at), y: y(end.value) })),
    margin.top + 6,
    plotBottom - 6,
  )

  const active = hovered !== null && stops.includes(hovered) ? hovered : null

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const pointer = event.clientX - event.currentTarget.getBoundingClientRect().left
    setHovered(stops.reduce((best, stop) => (Math.abs(x(stop) - pointer) < Math.abs(x(best) - pointer) ? stop : best)))
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const current = active === null ? -1 : stops.indexOf(active)
    const last = stops.length - 1
    const step = event.shiftKey ? 10 : 1
    const next = {
      ArrowLeft: current === -1 ? last : Math.max(0, current - step),
      ArrowRight: Math.min(last, current + step),
      Home: 0,
      End: last,
    }[event.key]
    if (next !== undefined) {
      event.preventDefault()
      setHovered(stops[next]!)
    } else if (event.key === 'Escape') setHovered(null)
  }

  return (
    <>
      <ul className="legend">
        {series.map(({ name, color, points }) => (
          <li key={name} className={points.length === 0 ? 'absent' : undefined}>
            <i className="line-key" style={{ background: color }} />
            {name}
            {points.length === 0 && (mode === 'rolling' ? ` (under ${rollingWindow} PA)` : ' (no PA)')}
          </li>
        ))}
      </ul>
      <div className="plot" ref={frame} onPointerLeave={() => setHovered(null)}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="group"
            tabIndex={0}
            aria-label={`${words.title}, ${column.title}, by ${mode === 'cumulative' ? 'game day' : 'plate appearance'} for ${drawn.map(({ name }) => name).join(', ')}. Use the arrow keys to read each point, with Shift to skip ahead.`}
            onPointerMove={onPointerMove}
            onPointerDown={onPointerMove}
            onKeyDown={onKeyDown}
            onBlur={() => setHovered(null)}
          >
            {y.ticks(GRIDLINES).filter((tick) => column.kind === 'average' || Number.isInteger(tick)).map((tick) => (
              <g key={tick} className="tick">
                <line x1={margin.left} x2={plotRight} y1={y(tick)} y2={y(tick)} />
                <text x={margin.left - 10} y={y(tick)} dy="0.35em" textAnchor="end">
                  {column.kind === 'count' ? tick : format(tick)}
                </text>
              </g>
            ))}
            {xTicks.map(({ at, label }) => (
              <text key={at} className="x-tick" x={x(at)} y={plotBottom + 22} textAnchor="middle">{label}</text>
            ))}

            {showDividers && dividers.map((at) => (
              <line key={at} className="divider" x1={at} x2={at} y1={margin.top} y2={plotBottom} />
            ))}

            {averages.map(({ name, value }) => (
              <line
                key={name}
                className="season-average"
                x1={margin.left}
                x2={plotRight}
                y1={y(value)}
                y2={y(value)}
                stroke={playerColor(name)}
              />
            ))}

            {active !== null && <line className="crosshair" x1={x(active)} x2={x(active)} y1={margin.top} y2={plotBottom} />}

            <clipPath id={clipId}>
              <rect x={margin.left} y={margin.top - 2} width={plotRight - margin.left} height={plotBottom - margin.top + 4} />
            </clipPath>
            <g clipPath={`url(#${clipId})`}>
              {drawn.map(({ name, color, points }) => (
                <path key={name} className="series" d={path(points) ?? ''} stroke={color} />
              ))}
            </g>
            {drawn.map(({ name, color, points, byPosition }) => {
              const end = points.at(-1)!
              const current = active === null ? undefined : byPosition.get(active)
              return (
                <g key={name} className="dots" fill={color}>
                  <circle cx={x(end.at)} cy={y(end.value)} r={4} />
                  {current && hasValue(current) && inView(current.height) && <circle cx={x(current.at)} cy={y(current.height)} r={5} />}
                </g>
              )
            })}
            {labels.map((label) => (
              <g key={label.name} className="end-label">
                <path d={`M${label.x + 7},${label.y}L${plotRight + 4},${label.labelY}`} />
                <text x={plotRight + 9} y={label.labelY} dy="0.35em">
                  <tspan className="value">{format(label.value)}</tspan> {label.name}
                </text>
              </g>
            ))}
          </svg>
        )}
        {active !== null && (
          <Tooltip
            title={
              axis === 'number'
                ? `Plate appearance ${active}`
                : formatDate(axis === 'gameDay' ? bandAt(active)!.date : days[stops.indexOf(active)]!, LONG_DATE)
            }
            x={x(active)}
            flip={x(active) > width / 2}
            format={format}
            rows={series.map(({ name, color, byPosition }) => {
              const point = byPosition.get(active)
              return {
                name,
                color,
                value: point?.value ?? null,
                // Whichever of the day and the plate appearance number the title doesn't give.
                note: !point || axis === 'calendar'
                  ? undefined
                  : axis === 'number' ? formatDate(point.date, SHORT_DATE) : `PA ${point.number}`,
                missing: !point
                  ? axis === 'number' ? '–' : 'No PA'
                  : mode === 'rolling' ? `Under ${rollingWindow} PA` : '–',
              }
            })}
          />
        )}
      </div>
    </>
  )
}

interface TooltipProps {
  title: string
  x: number
  flip: boolean
  format: (value: number) => string
  rows: { name: string; color: string; value: number | null; note?: string; missing: string }[]
}

function Tooltip({ title, x, flip, format, rows }: TooltipProps) {
  return (
    <div
      className="tooltip"
      role="status"
      style={{ left: x, transform: `translateX(${flip ? 'calc(-100% - 14px)' : '14px'})` }}
    >
      <p>{title}</p>
      <ul>
        {[...rows]
          .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || 0)
          .map(({ name, color, value, note, missing }) => (
            <li key={name} className={value === null ? 'absent' : undefined}>
              <i className="line-key" style={{ background: color }} />
              <span>
                {name}
                {note && <small>{note}</small>}
              </span>
              <b>{value === null ? missing : format(value)}</b>
            </li>
          ))}
      </ul>
    </div>
  )
}

const hasValue = <T extends { value: number | null; height: number | null }>(
  point: T,
): point is T & { value: number; height: number } => point.value !== null

/** Weighted average of each value and its neighbours, nearest counting most. The two ends are left exact. */
function smooth(values: number[], reach: number): number[] {
  return values.map((_, i) => {
    const span = Math.min(reach, i, values.length - 1 - i)
    let total = 0
    let weights = 0
    for (let offset = -span; offset <= span; offset++) {
      const weight = span + 1 - Math.abs(offset)
      total += weight * values[i + offset]!
      weights += weight
    }
    return total / weights
  })
}

/** Spreads the labels out vertically so they never overlap, keeping them in value order. */
function endLabels<T extends { y: number }>(items: T[], top: number, bottom: number): (T & { labelY: number })[] {
  const placed = [...items].sort((a, b) => a.y - b.y).map((item) => ({ ...item, labelY: item.y }))
  placed.forEach((item, i) => {
    item.labelY = Math.max(item.labelY, i === 0 ? top : placed[i - 1]!.labelY + LABEL_SPACING)
  })
  for (let i = placed.length - 1; i >= 0; i--) {
    const limit = i === placed.length - 1 ? bottom : placed[i + 1]!.labelY - LABEL_SPACING
    placed[i]!.labelY = Math.min(placed[i]!.labelY, limit)
  }
  return placed
}

interface Tick {
  at: number
  label: string
}

/** Month starts across a long range, otherwise the game days themselves. */
function calendarTicks(days: string[], x: (at: number) => number): Tick[] {
  const firsts = [...new Set(days.map((day) => `${day.slice(0, 7)}-01`))].filter((date) => date > days[0]!)
  const months = firsts.length >= 3
  return spaced(
    (months ? firsts : days).map((date) => ({
      at: toTime(date),
      label: formatDate(date, months ? { month: 'short' } : SHORT_DATE),
    })),
    x,
    months ? 40 : DATE_LABEL_WIDTH,
  )
}

/** Drops any label that would run into the one before it. */
function spaced(ticks: Tick[], x: (at: number) => number, gap = DATE_LABEL_WIDTH): Tick[] {
  let last = -Infinity
  return ticks.filter(({ at }) => {
    if (x(at) - last < gap) return false
    last = x(at)
    return true
  })
}
