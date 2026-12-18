import { playToggleClick } from '../../utils/sfx';

export default function SegmentedToggle({
  options,
  value,
  onChange,
  ariaLabel,
  ariaLabelledBy,
  className = '',
}) {
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const count = Math.max(1, options.length);

  return (
    <div
      className={`segmented ${className}`.trim()}
      role="radiogroup"
      aria-label={ariaLabelledBy ? undefined : ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      <span
        className="segmented__thumb"
        aria-hidden="true"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />

      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            className={`segmented__btn ${isSelected ? 'is-active' : ''}`}
            onClick={() => {
              if (!isSelected) {
                playToggleClick();
                onChange(option.value);
              }
            }}
          >
            {option.icon && <span aria-hidden="true">{option.icon}</span>}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
