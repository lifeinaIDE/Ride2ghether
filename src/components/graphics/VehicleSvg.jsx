import { getVehicleColorHex } from '../../utils/rideLogic';

const CAR_PATHS = {
  SUV: {
    body: 'M8 31v-9l8-11h34l10 11h14c4 0 6 2.5 6 6v3H8z',
    window: 'M20 14h14v7H15l5-7zm17 0h11l6 7H37v-7z',
  },
  Hatchback: {
    body: 'M10 31v-8l8-11h26l11 11h14c4 0 6 2.5 6 5.5V31H10z',
    window: 'M21 15h12v7H16l5-7zm15 0h7l7 7H36v-7z',
  },
  Sedan: {
    body: 'M7 31v-7l9-12h28l11 10h16c4 0 6 2.5 6 6v3H7z',
    window: 'M20 15h14v7H14l6-7zm17 0h8l8 7H37v-7z',
  },
};

function Wheel({ cx, cy, r, hubFill }) {
  const spoke = r - 1;
  return (
    <g className="vehicle-wheel">
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="var(--surface)"
        stroke="var(--ink)"
        strokeWidth="3"
      />
      <circle cx={cx} cy={cy} r="2.8" fill={hubFill} />
      <line x1={cx} y1={cy - spoke} x2={cx} y2={cy + spoke} stroke="var(--muted)" strokeWidth="1.5" />
      <line x1={cx - spoke} y1={cy} x2={cx + spoke} y2={cy} stroke="var(--muted)" strokeWidth="1.5" />
    </g>
  );
}

export default function VehicleSvg({
  vehicle = 'Sedan',
  color = '',
  width = 76,
  height = 42,
  moving = false,
  className = '',
}) {
  const isBike = vehicle === 'Bike';
  const carShape = CAR_PATHS[vehicle] || CAR_PATHS.Sedan;
  const paintFill = getVehicleColorHex(color) || 'var(--primary)';
  const wheelCoords = isBike
    ? [
        { cx: 21, cy: 35, r: 9, hubFill: paintFill },
        { cx: 67, cy: 35, r: 9, hubFill: paintFill },
      ]
    : [
        { cx: 23, cy: 34, r: 8, hubFill: 'var(--muted)' },
        { cx: 63, cy: 34, r: 8, hubFill: 'var(--muted)' },
      ];

  return (
    <svg
      className={`vehicle-svg ${moving ? 'is-moving' : ''} ${className}`.trim()}
      width={width}
      height={height}
      viewBox="0 0 88 48"
      fill="none"
      aria-hidden="true"
    >
      <g className="vehicle-chassis">
        {isBike ? (
          <>
            <path d="M18 33h13l7-6" stroke="var(--muted)" strokeWidth="3" strokeLinecap="round" />
            <path
              d="M20 26c6-2 13-2 19 0l8-6c3-2 7-2 10 0l5 4"
              stroke="var(--ink)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M36 22c2-4 8-5 13-3l4 5H36v-2z" fill={paintFill} stroke="var(--ink)" strokeWidth="1.6" />
            <path d="M21 24h14l-2 4H21z" fill="var(--accent)" />
            <path d="M54 15l6 2m-3 0l10 18" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="64" cy="22" r="3" fill="var(--accent)" />
          </>
        ) : (
          <>
            <path
              d={carShape.body}
              fill={paintFill}
              stroke="var(--ink)"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d={carShape.window} fill="var(--surface)" opacity="0.92" />
            <rect x="74" y="24" width="5" height="4" rx="2" fill="var(--accent)" />
            <rect x="7" y="24" width="4" height="4" rx="1.5" fill="var(--danger)" />
          </>
        )}
      </g>

      {wheelCoords.map((w) => (
        <Wheel key={w.cx} {...w} />
      ))}
    </svg>
  );
}
