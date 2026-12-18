import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { evaluateMaintenanceAlerts } from '../../utils/rideLogic';
import {
  getDriverMaintenanceRecords,
  getDriverVehicles,
  getLocalTodayISO,
  saveMaintenanceRecord,
} from '../../utils/rideStorage';
import { playToggleClick } from '../../utils/sfx';
import EmptyState from '../../components/ui/EmptyState';
import PillButton from '../../components/ui/PillButton';

export default function MaintenancePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const vehicles = getDriverVehicles(user?.id);
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    () => vehicles[0]?.id || ''
  );
  const [records, setRecords] = useState(() =>
    getDriverMaintenanceRecords(user?.id)
  );
  const [form, setForm] = useState({
    serviceDueDate: '',
    serviceDueKm: '',
    currentOdometerKm: '',
    insuranceExpiry: '',
    pucExpiry: '',
    tyrePressureNote: '',
  });

  useEffect(() => {
    const existing = records.find((r) => r.vehicleId === selectedVehicleId);
    setForm({
      serviceDueDate: existing?.serviceDueDate || '',
      serviceDueKm: existing?.serviceDueKm ?? '',
      currentOdometerKm: existing?.currentOdometerKm ?? '',
      insuranceExpiry: existing?.insuranceExpiry || '',
      pucExpiry: existing?.pucExpiry || '',
      tyrePressureNote: existing?.tyrePressureNote || '',
    });
  }, [selectedVehicleId, records]);

  if (vehicles.length === 0) {
    return (
      <EmptyState
        title="Add a vehicle first"
        description="Add your car or bike in Garage to track service, insurance, and PUC reminders."
        actionLabel="Go to Garage"
        onAction={() => navigate('/driver/garage')}
      />
    );
  }

  const activeRecord = records.find((r) => r.vehicleId === selectedVehicleId) || form;
  const alerts = evaluateMaintenanceAlerts(activeRecord, getLocalTodayISO());

  function handleSubmit(e) {
    e.preventDefault();
    playToggleClick();
    saveMaintenanceRecord(user.id, { ...form, vehicleId: selectedVehicleId });
    setRecords(getDriverMaintenanceRecords(user.id));
    showToast({ message: 'Maintenance schedule saved.', durationMs: 3000 });
  }

  return (
    <div className="driver-grid">
      <section className="surface-card" aria-labelledby="maint-form-heading">
        <div className="section-heading">
          <h2 id="maint-form-heading">Service &amp; Compliance</h2>
          <p>Set service due dates/km, insurance, PUC, and tyre checks.</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="maint-veh">
              Vehicle
            </label>
            <select
              id="maint-veh"
              className="field-select"
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.model} ({v.registration})
                </option>
              ))}
            </select>
          </div>

          <div className="form-row-equal">
            <div className="field-group">
              <label className="field-label" htmlFor="maint-service-date">
                Next Service Date
              </label>
              <input
                id="maint-service-date"
                type="date"
                className="field-input"
                value={form.serviceDueDate}
                onChange={(e) =>
                  setForm({ ...form, serviceDueDate: e.target.value })
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="maint-service-km">
                Service Due (km)
              </label>
              <input
                id="maint-service-km"
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="e.g. 50000…"
                className="field-input"
                value={form.serviceDueKm}
                onChange={(e) =>
                  setForm({ ...form, serviceDueKm: e.target.value })
                }
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="maint-odo">
              Current Odometer (km)
            </label>
            <input
              id="maint-odo"
              type="number"
              min="0"
              inputMode="numeric"
              placeholder="e.g. 49650…"
              className="field-input"
              value={form.currentOdometerKm}
              onChange={(e) =>
                setForm({ ...form, currentOdometerKm: e.target.value })
              }
            />
          </div>

          <div className="form-row-equal">
            <div className="field-group">
              <label className="field-label" htmlFor="maint-ins">
                Insurance Expiry
              </label>
              <input
                id="maint-ins"
                type="date"
                className="field-input"
                value={form.insuranceExpiry}
                onChange={(e) =>
                  setForm({ ...form, insuranceExpiry: e.target.value })
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="maint-puc">
                PUC Expiry
              </label>
              <input
                id="maint-puc"
                type="date"
                className="field-input"
                value={form.pucExpiry}
                onChange={(e) =>
                  setForm({ ...form, pucExpiry: e.target.value })
                }
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="maint-tyre">
              Tyre Pressure Notes
            </label>
            <input
              id="maint-tyre"
              type="text"
              placeholder="e.g. 32 PSI front / 34 PSI rear…"
              className="field-input"
              value={form.tyrePressureNote}
              onChange={(e) =>
                setForm({ ...form, tyrePressureNote: e.target.value })
              }
            />
          </div>

          <PillButton type="submit" variant="primary" fullWidth>
            Save Maintenance Notes
          </PillButton>
        </form>
      </section>

      <section className="surface-card" aria-labelledby="maint-status-heading">
        <div className="section-heading">
          <h2 id="maint-status-heading">Status &amp; Warnings</h2>
          <p>Warnings appear when an item is overdue or due within 30 days / 500 km.</p>
        </div>

        {alerts.length === 0 ? (
          <p className="field-hint">
            No dates or odometer limits entered yet for this vehicle.
          </p>
        ) : (
          <div className="alert-list">
            {alerts.map((alert) => (
              <div key={alert.key} className={`alert-row alert-row--${alert.status}`}>
                <span>{alert.detail}</span>
                <span
                  className={`badge-status ${
                    alert.status === 'ok'
                      ? 'badge-status--ok'
                      : 'badge-status--danger'
                  }`}
                >
                  {alert.status === 'overdue'
                    ? 'Overdue'
                    : alert.status === 'due_soon'
                      ? 'Due Soon'
                      : 'OK'}
                </span>
              </div>
            ))}
          </div>
        )}

        {activeRecord.tyrePressureNote && (
          <div className="confirm-box" style={{ marginTop: '16px' }}>
            <h3>Tyre Pressure Note</h3>
            <p style={{ marginBottom: 0 }}>{activeRecord.tyrePressureNote}</p>
          </div>
        )}
      </section>
    </div>
  );
}
