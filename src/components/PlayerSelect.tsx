import { useId } from 'react'
import { playerColor, players } from '../season'
import { usePopover } from './usePopover'

interface Props {
  selected: string[]
  onChange: (players: string[]) => void
}

function summary(selected: string[]) {
  if (selected.length === 0) return 'No players'
  if (selected.length === players.length) return 'All players'
  return selected.join(', ')
}

export function PlayerSelect({ selected, onChange }: Props) {
  const { open, setOpen, root, button } = usePopover()
  const id = useId()

  const toggle = (name: string) =>
    onChange(selected.includes(name) ? selected.filter((other) => other !== name) : [...selected, name])

  return (
    <div className="field player-select" ref={root}>
      <span id={`${id}-label`}>Players</span>
      <button
        ref={button}
        type="button"
        className="control"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => setOpen(!open)}
      >
        <span id={`${id}-value`}>{summary(selected)}</span>
      </button>
      {open && (
        <div className="menu" id={`${id}-menu`} role="group" aria-labelledby={`${id}-label`}>
          {players.map((name) => (
            <label key={name}>
              <input type="checkbox" checked={selected.includes(name)} onChange={() => toggle(name)} />
              <i className="line-key" style={{ background: playerColor(name) }} />
              {name}
            </label>
          ))}
          <div className="menu-actions">
            <button type="button" onClick={() => onChange(players)}>Select all</button>
            <button type="button" onClick={() => onChange([])}>Clear</button>
          </div>
        </div>
      )}
    </div>
  )
}
