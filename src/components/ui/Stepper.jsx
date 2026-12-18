import { playToggleClick } from '../../utils/sfx';

export default function Stepper({
  id,
  label,
  value,
  min = 1,
  max = 4,
  onChange,
  disabled = false,
  hint,
}) {
  const numericValue = Number(value) || min;

  function decrement() {
    if (disabled || numericValue <= min) return;
    playToggleClick();
    onChange(numericValue - 1);
  }

  function increment() {
    if (disabled || numericValue >= max) return;
    playToggleClick();
    onChange(numericValue + 1);
  }

  return (
    <div className="field-group">
      {label && (
        <label className="field-label" htmlFor={`${id}-value`}>
          {label}
        </label>
      )}

      <div className="stepper" role="group" aria-label={label || 'Seats selector'}>
        <button
          type="button"
          className="stepper__btn"
          aria-label="Decrease seats"
          onClick={decrement}
          disabled={disabled || numericValue <= min}
        >
          −
        </button>

        <span
          id={`${id}-value`}
          className="stepper__value tabular-nums"
          aria-live="polite"
        >
          {numericValue} {numericValue === 1 ? 'seat' : 'seats'}
        </span>

        <button
          type="button"
          className="stepper__btn"
          aria-label="Increase seats"
          onClick={increment}
          disabled={disabled || numericValue >= max}
        >
          +
        </button>
      </div>

      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}
