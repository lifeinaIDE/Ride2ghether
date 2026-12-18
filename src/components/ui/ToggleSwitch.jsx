export default function ToggleSwitch({
  checked,
  onChange,
  label,
  icon,
  ariaLabel,
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label}
      className="toggle-switch"
      onClick={() => onChange(!checked)}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      <span>{label}</span>
      <span className="toggle-switch__track" aria-hidden="true">
        <span className="toggle-switch__knob" />
      </span>
    </button>
  );
}
