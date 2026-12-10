import { useMemo, useState } from 'react'
import { COLUMNS, LOWER_IS_BETTER, type Row } from '../columns'
import type { Decision } from '../decisions'
import type { PlateAppearance } from '../gameLog'
import { playerColor } from '../season'
import { adjustedOpsPlus, isQualified, line, QUALIFYING_SHARE, type Role } from '../stats'

type SortKey = 'name' | keyof Row

interface Props {
  role: Role
  log: PlateAppearance[]
  /** Who won and lost each day shown. Null when the split only covers part of each day. */
  decisions: Decision[] | null
  players: string[]
}

/** NaN, shown as a dash, when there are no whole days to count. */
const countDays = (decisions: Decision[] | null, matches: (decision: Decision) => boolean) =>
  decisions?.filter(matches).length ?? NaN

export function StatsTable({ role, log, decisions, players }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'name', descending: false })
  const columns = COLUMNS[role]
  const title = role === 'batter' ? 'Batting' : 'Pitching'

  const everyone = useMemo((): Row => {
    return {
      ...line(log),
      'aOPS+': 100,
      W: countDays(decisions, ({ winner }) => winner !== null),
      // Days, not players, so that W and WT add up to the number of game days.
      WT: countDays(decisions, ({ tiedWinners }) => tiedWinners.length > 0),
      L: countDays(decisions, ({ loser }) => loser !== null),
    }
  }, [log, decisions])
  const rows = useMemo(
    () =>
      players.flatMap((name) => {
        const own = log.filter((pa) => pa[role] === name)
        if (own.length === 0) return []
        const stats = line(own)
        const row: Row = {
          ...stats,
          'aOPS+': adjustedOpsPlus(stats, everyone),
          W: countDays(decisions, ({ winner }) => winner === name),
          WT: countDays(decisions, ({ tiedWinners }) => tiedWinners.includes(name)),
          L: countDays(decisions, ({ loser }) => loser === name),
        }
        return [{ name, qualified: isQualified(stats, everyone), stats: row }]
      }),
    [log, decisions, players, role, everyone],
  )

  const sorted = useMemo(() => {
    const { key } = sort
    const direction = sort.descending ? -1 : 1
    if (key === 'name') return [...rows].sort((a, b) => a.name.localeCompare(b.name) * direction)
    return [...rows].sort((a, b) => {
      const [left, right] = [a.stats[key], b.stats[key]]
      // Dashes always go last.
      const missing = Number(!Number.isFinite(left)) - Number(!Number.isFinite(right))
      return missing || (left - right) * direction || 0
    })
  }, [rows, sort])

  /** The best value in each column among qualified players. Left out when they are all level. */
  const leading = useMemo(
    () =>
      new Map(
        columns.flatMap(({ key }) => {
          const values = rows.flatMap(({ qualified, stats }) => (qualified ? [stats[key]] : [])).filter(Number.isFinite)
          const best = LOWER_IS_BETTER[role].has(key) ? Math.min(...values) : Math.max(...values)
          return values.some((value) => value !== best) ? [[key, best] as const] : []
        }),
      ),
    [rows, columns, role],
  )

  // Names start A to Z, stats start highest first.
  const toggleSort = (key: SortKey) =>
    setSort((current) => ({ key, descending: current.key === key ? !current.descending : key !== 'name' }))
  const ariaSort = (key: SortKey) => (sort.key === key ? (sort.descending ? 'descending' : 'ascending') : undefined)

  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
      </div>
      {rows.length === 0 ? (
        <p className="empty">
          {players.length === 0
            ? 'Choose at least one player to see their stats.'
            : `None of the chosen players ${role === 'batter' ? 'batted' : 'pitched'} with these filters.`}
        </p>
      ) : (
        <div className="table-scroll" tabIndex={0} role="region" aria-label={`${title} stats`}>
          <table>
            <thead>
              <tr>
                <th scope="col" aria-sort={ariaSort('name')}>
                  <button type="button" title="Sort by name" onClick={() => toggleSort('name')}>
                    Player
                  </button>
                </th>
                {columns.map(({ key, label, title: description }) => (
                  <th key={key} scope="col" aria-sort={ariaSort(key)}>
                    <button type="button" title={description} onClick={() => toggleSort(key)}>
                      {label}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map(({ name, qualified, stats }) => (
                <tr
                  key={name}
                  className={qualified ? undefined : 'unqualified'}
                  title={qualified ? undefined : `Not qualified: under ${QUALIFYING_SHARE * 100}% of all PA with these filters`}
                >
                  <th scope="row">
                    <i className="line-key" style={{ background: playerColor(name) }} />
                    {name}
                  </th>
                  {columns.map(({ key, format }) => (
                    <td
                      key={key}
                      className={qualified && stats[key] === leading.get(key) ? 'leader' : sort.key === key ? 'sorted' : undefined}
                    >
                      {format(stats[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" title="Everyone who played with these filters, whether or not they are selected">
                  Everyone
                </th>
                {columns.map(({ key, format }) => (
                  <td key={key}>{format(everyone[key])}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  )
}
