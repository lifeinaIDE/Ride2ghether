import PillButton from './PillButton';

export default function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}) {
  return (
    <section className="empty-state">
      <svg
        className="empty-state__art"
        viewBox="0 0 220 96"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="10"
          y="64"
          width="200"
          height="16"
          rx="8"
          fill="var(--road-asphalt)"
        />
        <line
          x1="28"
          y1="72"
          x2="192"
          y2="72"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeDasharray="12 10"
          strokeLinecap="round"
        />
        <path
          d="M52 64V36c0-5 4-9 9-9h14c5 0 9 4 9 9v28H52z"
          fill="var(--milestone-bg)"
          stroke="var(--border-strong)"
          strokeWidth="2"
        />
        <path
          d="M52 36c0-5 4-9 9-9h14c5 0 9 4 9 9v4H52v-4z"
          fill="var(--accent)"
        />
        <rect
          x="130"
          y="20"
          width="52"
          height="24"
          rx="6"
          fill="var(--sign-green)"
        />
        <line
          x1="156"
          y1="44"
          x2="156"
          y2="64"
          stroke="var(--muted)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M140 32h32"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>

      <h2>{title}</h2>
      <p>{description}</p>

      {actionLabel && onAction && (
        <PillButton variant="primary" onClick={onAction}>
          {actionLabel}
        </PillButton>
      )}
    </section>
  );
}
