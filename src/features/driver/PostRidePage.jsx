import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  CITIES,
  VEHICLE_TYPES,
  calculateCostSharingCap,
  calculateMileageMetrics,
  canVehiclePublishRide,
  getEstimatedRoadDistanceKm,
  validateRideInput,
} from '../../utils/rideLogic';
import {
  getAllPostedRides,
  getDriverMileageLogs,
  getDriverVehicles,
  getFareDraft,
  getLocalTodayISO,
  savePostedRide,
} from '../../utils/rideStorage';
import { playDoubleHorn, playToggleClick } from '../../utils/sfx';
import HighwayRouteSvg from '../../components/graphics/HighwayRouteSvg';
import CitySelect from '../../components/ui/CitySelect';
import PillButton from '../../components/ui/PillButton';
import SegmentedToggle from '../../components/ui/SegmentedToggle';
import Stepper from '../../components/ui/Stepper';

const VEHICLE_OPTIONS = VEHICLE_TYPES.map((t) => ({ value: t, label: t }));

const DEFAULT_FUEL_PRICE = {
  Petrol: 100,
  Diesel: 90,
  CNG: 75,
  Electric: 10,
};

export default function PostRidePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const todayISO = getLocalTodayISO();
  const submittingRef = useRef(false);

  const vehicles = getDriverVehicles(user?.id).filter((v) => !v.archived);
  const allMileageLogs = getDriverMileageLogs(user?.id);
  const fareDraft = getFareDraft(user?.id);
  const defaultVehicle =
    vehicles.find((v) => v.id === fareDraft?.vehicleId) ||
    vehicles.find((v) => v.isDefault) ||
    vehicles[0] ||
    null;

  const [selectedVehicleId, setSelectedVehicleId] = useState(
    defaultVehicle?.id || ''
  );
  const [form, setForm] = useState({
    from: fareDraft?.from || CITIES[0],
    to: fareDraft?.to || CITIES[1],
    date: todayISO,
    departureTime: '08:00',
    pickupPoint: '',
    pickupPointExact: '',
    fare: fareDraft?.fare !== undefined ? String(fareDraft.fare) : '',
    vehicle: defaultVehicle?.type || VEHICLE_TYPES[0],
    seats: fareDraft?.seats || defaultVehicle?.seats || 1,
    womenOnly: false,
    womenReservedSeats: 0,
  });
  const [errors, setErrors] = useState({});
  const [driveKey, setDriveKey] = useState(0);

  const selectedVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || null;
  const publishCheck = canVehiclePublishRide(selectedVehicle, todayISO);
  const isBike = form.vehicle === 'Bike';
  const canHostWomenOnly = user?.genderSelfDeclared === 'woman';

  const costCap = useMemo(() => {
    const dist = getEstimatedRoadDistanceKm(form.from, form.to) || 500;
    const vehLogs = selectedVehicle
      ? allMileageLogs.filter((l) => l.vehicleId === selectedVehicle.id)
      : [];
    const metrics = calculateMileageMetrics(
      vehLogs,
      selectedVehicle?.fuelType || 'Petrol'
    );
    const mileage = metrics.averageEfficiency || 14;
    const price =
      metrics.latestPricePerUnit ||
      DEFAULT_FUEL_PRICE[selectedVehicle?.fuelType || 'Petrol'] ||
      100;
    return calculateCostSharingCap({
      distanceKm: dist,
      mileage,
      fuelPrice: price,
      tolls: Math.round(dist * 1.4),
      totalSeats: form.seats,
    });
  }, [form.from, form.to, form.seats, selectedVehicle, allMileageLogs]);

  function handleGarageSelect(vehId) {
    setSelectedVehicleId(vehId);
    const veh = vehicles.find((v) => v.id === vehId);
    if (!veh) return;
    playToggleClick();
    setForm((prev) => ({
      ...prev,
      vehicle: veh.type,
      seats: veh.type === 'Bike' ? 1 : veh.seats,
      womenReservedSeats: Math.min(
        prev.womenReservedSeats,
        veh.type === 'Bike' ? 1 : veh.seats
      ),
    }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (submittingRef.current) return;

    if (!publishCheck.allowed) {
      setErrors({ form: publishCheck.reason });
      return;
    }

    const numericFare = Number(form.fare);
    if (
      costCap.costCapPerSeatRupees > 0 &&
      Number.isFinite(numericFare) &&
      numericFare > costCap.costCapPerSeatRupees
    ) {
      setErrors({
        fare: `Cost-sharing cap is ₹${costCap.costCapPerSeatRupees}/seat for this distance (no profit allowed).`,
      });
      document.getElementById('post-fare')?.focus();
      return;
    }

    const payload = {
      ...form,
      womenOnly: canHostWomenOnly ? Boolean(form.womenOnly) : false,
      womenReservedSeats: form.womenOnly
        ? 0
        : Math.min(form.seats, Number(form.womenReservedSeats) || 0),
      driverId: user.id,
      driverName: user.name,
      driverGender: user.genderSelfDeclared || 'prefer_not_to_say',
      driverVerified: Boolean(user.genderVerified),
      vehicleId: selectedVehicle?.id || '',
      vehicleModel: selectedVehicle?.model || '',
      vehicleColor: selectedVehicle?.color || '',
      registration: selectedVehicle?.registration || '',
      fuelType: selectedVehicle?.fuelType || 'Petrol',
      features: selectedVehicle?.features || [],
      costCapPaise: costCap.costCapPaise,
    };

    const check = validateRideInput(
      payload,
      getAllPostedRides(),
      getLocalTodayISO()
    );
    if (!check.valid) {
      setErrors(check.errors);
      const idMap = {
        to: 'post-to',
        date: 'post-date',
        fare: 'post-fare',
      };
      if (idMap[check.firstErrorField]) {
        document.getElementById(idMap[check.firstErrorField])?.focus();
      }
      return;
    }

    submittingRef.current = true;
    setErrors({});
    savePostedRide(payload, user);
    playDoubleHorn();
    navigate('/driver/ride-posted');
  }

  return (
    <div className="cockpit-stack">
      <HighwayRouteSvg
        fromCity={form.from}
        toCity={form.to}
        vehicle={form.vehicle}
        mode="route"
        driveKey={driveKey}
      />

      <section className="surface-card" aria-labelledby="post-ride-title">
        <div className="section-heading section-heading--inline">
          <div>
            <h2 id="post-ride-title">Post a Highway Ride</h2>
            <p>Cost-sharing only · Verified Garage vehicle required.</p>
          </div>
          <Link to="/driver/fare" className="pill-btn pill-btn--ghost pill-btn--sm">
            Fare Calculator
          </Link>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {vehicles.length > 0 && (
            <div className="field-group">
              <label className="field-label" htmlFor="post-garage-veh">
                Select Vehicle from Garage
              </label>
              <select
                id="post-garage-veh"
                className="field-select"
                value={selectedVehicleId}
                onChange={(e) => handleGarageSelect(e.target.value)}
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.model} ({v.registration} · {v.type} · {v.seats} seats)
                  </option>
                ))}
              </select>
            </div>
          )}

          <CitySelect
            idPrefix="post"
            cities={CITIES}
            fromValue={form.from}
            toValue={form.to}
            onFromChange={(from) => {
              setForm((prev) => ({ ...prev, from }));
              setErrors((prev) => ({ ...prev, to: undefined, form: undefined }));
              setDriveKey((k) => k + 1);
            }}
            onToChange={(to) => {
              setForm((prev) => ({ ...prev, to }));
              setErrors((prev) => ({ ...prev, to: undefined, form: undefined }));
              setDriveKey((k) => k + 1);
            }}
            onSwap={() => {
              playToggleClick();
              setForm((prev) => ({ ...prev, from: prev.to, to: prev.from }));
              setErrors((prev) => ({ ...prev, to: undefined, form: undefined }));
              setDriveKey((k) => k + 1);
            }}
            error={errors.to}
          />

          <div className="form-row-equal">
            <div className="field-group">
              <label className="field-label" htmlFor="post-date">
                Date of Journey
              </label>
              <input
                id="post-date"
                type="date"
                min={todayISO}
                className="field-input"
                value={form.date}
                aria-invalid={Boolean(errors.date) || undefined}
                onChange={(e) => {
                  setForm({ ...form, date: e.target.value });
                  setErrors((prev) => ({
                    ...prev,
                    date: undefined,
                    form: undefined,
                  }));
                }}
              />
              {errors.date && (
                <div className="form-error" role="alert">
                  {errors.date}
                </div>
              )}
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="post-time">
                Departure Time
              </label>
              <input
                id="post-time"
                type="time"
                className="field-input"
                value={form.departureTime}
                onChange={(e) =>
                  setForm({ ...form, departureTime: e.target.value })
                }
              />
            </div>
          </div>

          <div className="form-row-equal">
            <div className="field-group">
              <label className="field-label" htmlFor="post-pickup">
                General Pickup Landmark (Public)
              </label>
              <input
                id="post-pickup"
                type="text"
                placeholder="e.g. Kashmere Gate ISBT…"
                className="field-input"
                value={form.pickupPoint}
                onChange={(e) =>
                  setForm({ ...form, pickupPoint: e.target.value })
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="post-pickup-exact">
                Exact Address / Gate (Shared after booking)
              </label>
              <input
                id="post-pickup-exact"
                type="text"
                placeholder="Hidden until booking is paid…"
                className="field-input"
                value={form.pickupPointExact}
                onChange={(e) =>
                  setForm({ ...form, pickupPointExact: e.target.value })
                }
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="post-fare">
              Cost-Share Fare per Seat (₹)
              {costCap.costCapPerSeatRupees > 0 && (
                <span className="field-hint" style={{ marginLeft: '8px' }}>
                  Cap: ₹{costCap.costCapPerSeatRupees}/seat (estimated fuel + tolls ÷ {costCap.totalPeople})
                </span>
              )}
            </label>
            <input
              id="post-fare"
              type="number"
              min="0"
              max={costCap.costCapPerSeatRupees || undefined}
              step="10"
              inputMode="numeric"
              placeholder="e.g. 650…"
              className="field-input"
              value={form.fare}
              aria-invalid={Boolean(errors.fare) || undefined}
              onChange={(e) => {
                setForm({ ...form, fare: e.target.value });
                setErrors((prev) => ({ ...prev, fare: undefined }));
              }}
            />
            {errors.fare && (
              <div className="form-error" role="alert">
                {errors.fare}
              </div>
            )}
          </div>

          {!selectedVehicle && (
            <div className="field-group">
              <span className="field-label" id="post-veh-label">
                Vehicle Type
              </span>
              <SegmentedToggle
                ariaLabelledBy="post-veh-label"
                options={VEHICLE_OPTIONS}
                value={form.vehicle}
                onChange={(vehicle) =>
                  setForm((prev) => ({
                    ...prev,
                    vehicle,
                    seats: vehicle === 'Bike' ? 1 : prev.seats,
                  }))
                }
              />
            </div>
          )}

          <div className="form-row-equal">
            <Stepper
              id="post-seats"
              label="Seats Available"
              value={form.seats}
              min={1}
              max={isBike ? 1 : 6}
              disabled={isBike}
              hint={isBike ? 'Bikes carry 1 passenger.' : 'Up to 6 seats.'}
              onChange={(seats) =>
                setForm((prev) => ({
                  ...prev,
                  seats,
                  womenReservedSeats: Math.min(prev.womenReservedSeats, seats),
                }))
              }
            />

            {!form.womenOnly && (
              <Stepper
                id="post-women-reserved"
                label="Women-Reserved Seats"
                value={form.womenReservedSeats}
                min={0}
                max={form.seats}
                hint="Seats held exclusively for women passengers."
                onChange={(womenReservedSeats) =>
                  setForm((prev) => ({ ...prev, womenReservedSeats }))
                }
              />
            )}
          </div>

          <div className="field-group">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.womenOnly}
                disabled={!canHostWomenOnly}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    womenOnly: e.target.checked,
                    womenReservedSeats: e.target.checked
                      ? 0
                      : prev.womenReservedSeats,
                  }))
                }
              />
              <span>
                <strong>Women-only ride</strong> (woman driver &amp; women passengers only)
                {!canHostWomenOnly && (
                  <span className="field-hint">
                    {' '}
                    · Only available if your profile gender is set to Woman in Account.
                  </span>
                )}
              </span>
            </label>
          </div>

          {!publishCheck.allowed && (
            <div className="form-error" role="alert">
              {publishCheck.reason}{' '}
              <Link to="/driver/garage" style={{ color: 'inherit', fontWeight: 700 }}>
                Open Garage →
              </Link>
            </div>
          )}

          {errors.form && (
            <div className="form-error" role="alert">
              {errors.form}
            </div>
          )}

          <PillButton
            type="submit"
            variant="primary"
            fullWidth
            disabled={!publishCheck.allowed}
          >
            Publish Ride
          </PillButton>
        </form>
      </section>
    </div>
  );
}
