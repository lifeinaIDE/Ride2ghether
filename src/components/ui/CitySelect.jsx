export default function CitySelect({
  idPrefix,
  cities,
  fromValue,
  toValue,
  onFromChange,
  onToChange,
  onSwap,
  error,
}) {
  const errorId = `${idPrefix}-city-error`;
  const fields = [
    {
      id: `${idPrefix}-from`,
      name: 'from',
      label: 'From',
      value: fromValue,
      onChange: onFromChange,
    },
    {
      id: `${idPrefix}-to`,
      name: 'to',
      label: 'To',
      value: toValue,
      onChange: onToChange,
      invalid: Boolean(error),
    },
  ];

  function renderSelectField(field) {
    return (
      <div className="field-group" key={field.id}>
        <label className="field-label" htmlFor={field.id}>
          {field.label}
        </label>
        <select
          id={field.id}
          name={field.name}
          autoComplete="off"
          className="field-select"
          value={field.value}
          onChange={(e) => field.onChange(e.target.value)}
          aria-invalid={field.invalid || undefined}
          aria-describedby={field.invalid ? errorId : undefined}
          required
        >
          {cities.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div>
      <div className="city-select-grid">
        {renderSelectField(fields[0])}

        <button
          type="button"
          className="swap-btn"
          aria-label="Swap From and To cities"
          title="Swap From and To cities"
          onClick={onSwap}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M7 16V4m0 0L3 8m4-4l4 4" />
            <path d="M17 8v12m0 0l4-4m-4 4l-4-4" />
          </svg>
        </button>

        {renderSelectField(fields[1])}
      </div>

      {error && (
        <div id={errorId} className="form-error" role="alert" aria-live="polite">
          {error}
        </div>
      )}
    </div>
  );
}
