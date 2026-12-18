import { COMFORT_FEATURES } from '../../utils/rideLogic';
import { playToggleClick } from '../../utils/sfx';

export default function ComfortChipsPicker({
  selected = [],
  onChange,
  ariaLabel = 'Comfort features',
}) {
  function toggle(feat) {
    playToggleClick();
    const next = selected.includes(feat)
      ? selected.filter((f) => f !== feat)
      : [...selected, feat];
    onChange(next);
  }

  return (
    <div className="feature-chips" role="group" aria-label={ariaLabel}>
      {COMFORT_FEATURES.map((feat) => {
        const active = selected.includes(feat);
        return (
          <button
            key={feat}
            type="button"
            aria-pressed={active}
            className={`filter-pill ${active ? 'is-active' : ''}`}
            onClick={() => toggle(feat)}
          >
            {feat}
          </button>
        );
      })}
    </div>
  );
}
