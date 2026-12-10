import { useId } from 'react'

interface Props<T extends string> {
  label: string
  options: readonly { value: T; label: string; disabled?: boolean; title?: string }[]
  value: T
  onChange: (value: T) => void
}

/** A row of radio buttons styled as one control. */
export function Segmented<T extends string>({ label, options, value, onChange }: Props<T>) {
  const name = useId()
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value} title={option.title}>
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  )
}
