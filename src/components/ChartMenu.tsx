import { useId } from 'react'
import { ROLLING_WINDOWS, type RollingWindow } from '../stats'
import { Segmented } from './Segmented'
import { usePopover } from './usePopover'

const WINDOW_OPTIONS = ROLLING_WINDOWS.map((size) => ({ value: String(size), label: String(size) }))

interface Props {
  rollingWindow: RollingWindow
  onRollingWindowChange: (size: RollingWindow) => void
  alignDays: boolean
  onAlignDaysChange: (alignDays: boolean) => void
  /** Only rolling values run along plate appearances, so only they can be lined up. */
  rolling: boolean
}

export function ChartMenu({ rollingWindow, onRollingWindowChange, alignDays, onAlignDaysChange, rolling }: Props) {
  const { open, setOpen, root, button } = usePopover()
  const id = useId()

  return (
    <div className="chart-menu" ref={root}>
      <button
        ref={button}
        type="button"
        className="icon-button"
        aria-label="Chart settings"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      {open && (
        <div className="menu" id={id} role="group" aria-label="Chart settings">
          <div className="menu-row">
            Rolling PA
            <Segmented
              label="Rolling window in plate appearances"
              options={WINDOW_OPTIONS}
              value={String(rollingWindow)}
              onChange={(value) => onRollingWindowChange(ROLLING_WINDOWS.find((size) => String(size) === value)!)}
            />
          </div>
          <label>
            <input
              type="checkbox"
              checked={alignDays}
              disabled={!rolling}
              onChange={(event) => onAlignDaysChange(event.target.checked)}
            />
            <span>
              Account for dates in rolling stats
              <small>
                {rolling
                  ? 'Lines players up by game day, giving each day the same width on every line'
                  : 'Turn on rolling values to use this'}
              </small>
            </span>
          </label>
        </div>
      )}
    </div>
  )
}
