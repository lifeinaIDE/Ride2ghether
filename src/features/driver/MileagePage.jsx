import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateMileageMetrics,
  getFuelUnitLabel,
} from '../../utils/rideLogic';
import {
  addMileageLog,
  deleteMileageLog,
  formatRideDate,
  getDriverMileageLogs,
  getDriverVehicles,
  getLocalTodayISO,
} from '../../utils/rideStorage';
import { playDeleteThud, playToggleClick } from '../../utils/sfx';
import EmptyState from '../../components/ui/EmptyState';
import PillButton from '../../components/ui/PillButton';

function MileageTrendChart({ points, unit }) {
  if (!points || points.length === 0) {
    return (
      <p className="field-hint">
        Log at least two <strong>full-tank</strong> fills to see your {unit}{' '}
        trend chart.
      </p>
    );
  }

  const width = 460;
  const height = 160;
  const padX = 28;
  const padY = 22;

  const values = points.map((p) => p.efficiency);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y =
      height - padY - ((pt.efficiency - minVal) / span) * (height - padY * 2);
    return { x, y, ...pt };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div className="svg-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mileage-chart"
        role="img"
        aria-label={`Mileage trend chart in ${unit}`}
      >
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />
        {coords.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--primary)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
        )}
        {coords.map((c) => (
          <g key={c.id}>
            <circle
              cx={c.x}
              cy={c.y}
              r="5"
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={c.x}
              y={c.y - 10}
              textAnchor="middle"
              fill="var(--ink)"
              fontSize="11"
              fontWeight="700"
            >
              {c.efficiency}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function MileagePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const vehicles = getDriverVehicles(user?.id);
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    () => vehicles[0]?.id || ''
  );
  const [logs, setLogs] = useState(() => getDriverMileageLogs(user?.id));
  const [form, setForm] = useState({
    odometerKm: '',
    fuelAmount: '',
    pricePerUnit: '',
    date: getLocalTodayISO(),
    fullTank: true,
  });
  const [errors, setErrors] = useState({});

  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
  const fuelType = activeVehicle?.fuelType || 'Petrol';
  const unitLabel = getFuelUnitLabel(fuelType);

  const vehicleLogs = useMemo(() => {
    if (!activeVehicle) return [];
    return logs
      .filter((l) => l.vehicleId === activeVehicle.id)
      .sort((a, b) => Number(b.odometerKm) - Number(a.odometerKm));
  }, [logs, activeVehicle]);

  const metrics = useMemo(
    () => calculateMileageMetrics(vehicleLogs, fuelType),
    [vehicleLogs, fuelType]
  );

  if (vehicles.length === 0) {
    return (
      <EmptyState
        title="Add a vehicle first"
        description="Mileage logs tie to a vehicle in your Garage so fuel units (km/L, km/kg, km/kWh) stay accurate."
        actionLabel="Go to Garage"
        onAction={() => navigate('/driver/garage')}
      />
    );
  }

  function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = {};
    const odo = Number(form.odometerKm);
    const fuel = Number(form.fuelAmount);
    const price = Number(form.pricePerUnit);

    if (!Number.isFinite(odo) || odo <= 0) {
      nextErrors.odometerKm = 'Enter a valid positive odometer reading (km).';
    }
    if (!Number.isFinite(fuel) || fuel <= 0) {
      nextErrors.fuelAmount = `Enter fuel filled in ${unitLabel} (> 0).`;
    }
    if (!Number.isFinite(price) || price <= 0) {
      nextErrors.pricePerUnit = `Enter price per ${unitLabel} in ₹ (> 0).`;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstId = nextErrors.odometerKm
        ? 'mil-odo'
        : nextErrors.fuelAmount
          ? 'mil-fuel'
          : 'mil-price';
      document.getElementById(firstId)?.focus();
      return;
    }

    setErrors({});
    playToggleClick();
    addMileageLog(user.id, {
      ...form,
      vehicleId: activeVehicle.id,
    });
    setLogs(getDriverMileageLogs(user.id));
    setForm((prev) => ({ ...prev, odometerKm: '', fuelAmount: '' }));
    showToast({ message: 'Mileage log saved.', durationMs: 3000 });
  }

  function handleDelete(logId) {
    playDeleteThud();
    deleteMileageLog(user.id, logId);
    setLogs(getDriverMileageLogs(user.id));
  }

  return (
    <div className="cockpit-stack">
      <section className="cluster-grid" aria-label="Mileage metrics">
        <div className="cluster-tile">
          <span className="cluster-tile__label">Vehicle</span>
          <strong className="cluster-tile__value">{activeVehicle.model}</strong>
        </div>
        <div className="cluster-tile">
          <span className="cluster-tile__label">Latest Mileage</span>
          <strong className="cluster-tile__value tabular-nums">
            {metrics.latestEfficiency !== null
              ? `${metrics.latestEfficiency} ${metrics.unit}`
              : '—'}
          </strong>
        </div>
        <div className="cluster-tile">
          <span className="cluster-tile__label">Avg Efficiency</span>
          <strong className="cluster-tile__value tabular-nums">
            {metrics.averageEfficiency !== null
              ? `${metrics.averageEfficiency} ${metrics.unit}`
              : '—'}
          </strong>
        </div>
        <div className="cluster-tile">
          <span className="cluster-tile__label">Cost / km</span>
          <strong className="cluster-tile__value tabular-nums">
            {metrics.averageCostPerKm !== null
              ? `₹${metrics.averageCostPerKm}`
              : '—'}
          </strong>
        </div>
      </section>

      <div className="driver-grid">
        <section className="surface-card" aria-labelledby="mileage-form-heading">
          <div className="section-heading">
            <h2 id="mileage-form-heading">Log Fuel Fill</h2>
            <p>Full-tank to full-tank entries calculate true {metrics.unit}.</p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="field-group">
              <label className="field-label" htmlFor="mil-vehicle">
                Vehicle
              </label>
              <select
                id="mil-vehicle"
                className="field-select"
                value={activeVehicle.id}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.model} ({v.registration} · {v.fuelType})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-row-equal">
              <div className="field-group">
                <label className="field-label" htmlFor="mil-odo">
                  Odometer (km)
                </label>
                <input
                  id="mil-odo"
                  type="number"
                  min="1"
                  inputMode="numeric"
                  placeholder="e.g. 42500…"
                  className="field-input"
                  value={form.odometerKm}
                  aria-invalid={Boolean(errors.odometerKm) || undefined}
                  onChange={(e) => {
                    setForm({ ...form, odometerKm: e.target.value });
                    setErrors((p) => ({ ...p, odometerKm: undefined }));
                  }}
                />
                {errors.odometerKm && (
                  <div className="form-error" role="alert">
                    {errors.odometerKm}
                  </div>
                )}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="mil-date">
                  Fill Date
                </label>
                <input
                  id="mil-date"
                  type="date"
                  className="field-input"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row-equal">
              <div className="field-group">
                <label className="field-label" htmlFor="mil-fuel">
                  Fuel Filled ({unitLabel})
                </label>
                <input
                  id="mil-fuel"
                  type="number"
                  step="0.1"
                  min="0.1"
                  inputMode="decimal"
                  placeholder="e.g. 28.5…"
                  className="field-input"
                  value={form.fuelAmount}
                  aria-invalid={Boolean(errors.fuelAmount) || undefined}
                  onChange={(e) => {
                    setForm({ ...form, fuelAmount: e.target.value });
                    setErrors((p) => ({ ...p, fuelAmount: undefined }));
                  }}
                />
                {errors.fuelAmount && (
                  <div className="form-error" role="alert">
                    {errors.fuelAmount}
                  </div>
                )}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="mil-price">
                  Price / {unitLabel} (₹)
                </label>
                <input
                  id="mil-price"
                  type="number"
                  step="0.5"
                  min="1"
                  inputMode="decimal"
                  placeholder="e.g. 96…"
                  className="field-input"
                  value={form.pricePerUnit}
                  aria-invalid={Boolean(errors.pricePerUnit) || undefined}
                  onChange={(e) => {
                    setForm({ ...form, pricePerUnit: e.target.value });
                    setErrors((p) => ({ ...p, pricePerUnit: undefined }));
                  }}
                />
                {errors.pricePerUnit && (
                  <div className="form-error" role="alert">
                    {errors.pricePerUnit}
                  </div>
                )}
              </div>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.fullTank}
                onChange={(e) =>
                  setForm({ ...form, fullTank: e.target.checked })
                }
              />
              <span>Full-tank fill (used for {metrics.unit} calculation)</span>
            </label>

            <PillButton type="submit" variant="primary" fullWidth>
              Save Fill Entry
            </PillButton>
          </form>
        </section>

        <section className="surface-card" aria-labelledby="mileage-chart-heading">
          <div className="section-heading section-heading--inline">
            <div>
              <h2 id="mileage-chart-heading">Efficiency Trend ({metrics.unit})</h2>
              <p>Computed from consecutive full-tank entries.</p>
            </div>
            <Link to="/driver/fare" className="pill-btn pill-btn--ghost pill-btn--sm">
              Use in Fare Calc
            </Link>
          </div>

          <MileageTrendChart points={metrics.points} unit={metrics.unit} />

          <div className="rides-stack" style={{ marginTop: '16px' }}>
            {vehicleLogs.map((log) => (
              <div key={log.id} className="compact-log-row">
                <div>
                  <strong className="tabular-nums">{log.odometerKm} km</strong>
                  <span className="field-hint" style={{ display: 'block' }}>
                    {formatRideDate(log.date)} · {log.fuelAmount} {unitLabel} @ ₹
                    {log.pricePerUnit}/{unitLabel}{' '}
                    {log.fullTank ? '· Full tank' : '· Partial'}
                  </span>
                </div>
                <PillButton
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete odometer entry ${log.odometerKm} km`}
                  onClick={() => handleDelete(log.id)}
                >
                  Remove
                </PillButton>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
