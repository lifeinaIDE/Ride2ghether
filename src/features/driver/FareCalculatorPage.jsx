import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  CITIES,
  calculateFareBreakdown,
  calculateMileageMetrics,
  getEstimatedRoadDistanceKm,
  getFuelUnitLabel,
} from '../../utils/rideLogic';
import {
  getDriverMileageLogs,
  getDriverVehicles,
  saveFareDraft,
} from '../../utils/rideStorage';
import { playToggleClick } from '../../utils/sfx';
import CitySelect from '../../components/ui/CitySelect';
import PillButton from '../../components/ui/PillButton';
import Stepper from '../../components/ui/Stepper';

export default function FareCalculatorPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const vehicles = getDriverVehicles(user?.id);
  const allLogs = getDriverMileageLogs(user?.id);

  const [selectedVehicleId, setSelectedVehicleId] = useState(
    () => vehicles[0]?.id || ''
  );
  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
  const initialLogs = activeVehicle
    ? allLogs.filter((l) => l.vehicleId === activeVehicle.id)
    : [];
  const initialMetrics = calculateMileageMetrics(
    initialLogs,
    activeVehicle?.fuelType || 'Petrol'
  );

  const [from, setFrom] = useState(CITIES[0]);
  const [to, setTo] = useState(CITIES[1]);
  const [mileage, setMileage] = useState(() =>
    initialMetrics.averageEfficiency ? String(initialMetrics.averageEfficiency) : ''
  );
  const [fuelPrice, setFuelPrice] = useState(() =>
    initialMetrics.latestPricePerUnit ? String(initialMetrics.latestPricePerUnit) : '100'
  );
  const [tolls, setTolls] = useState('0');
  const [passengerSeats, setPassengerSeats] = useState(() =>
    activeVehicle?.type === 'Bike' ? 1 : activeVehicle?.seats || 3
  );
  const [customFare, setCustomFare] = useState('');
  const [cityError, setCityError] = useState('');

  const distanceKm = getEstimatedRoadDistanceKm(from, to);
  const fuelType = activeVehicle?.fuelType || 'Petrol';
  const unitLabel = getFuelUnitLabel(fuelType);

  const breakdown = useMemo(
    () =>
      calculateFareBreakdown({
        distanceKm,
        mileage: Number(mileage),
        fuelPrice: Number(fuelPrice),
        tolls: Number(tolls),
        passengerSeats,
      }),
    [distanceKm, mileage, fuelPrice, tolls, passengerSeats]
  );

  const finalFarePerSeat =
    customFare !== '' ? Number(customFare) : breakdown.suggestedPerSeat;

  function handleVehicleSwitch(vehId) {
    setSelectedVehicleId(vehId);
    const veh = vehicles.find((v) => v.id === vehId);
    if (!veh) return;
    const vLogs = allLogs.filter((l) => l.vehicleId === veh.id);
    const vMetrics = calculateMileageMetrics(vLogs, veh.fuelType);
    if (vMetrics.averageEfficiency) {
      setMileage(String(vMetrics.averageEfficiency));
    }
    if (vMetrics.latestPricePerUnit) {
      setFuelPrice(String(vMetrics.latestPricePerUnit));
    }
    setPassengerSeats(veh.type === 'Bike' ? 1 : veh.seats);
  }

  function handleUseInPostRide() {
    if (from === to) {
      setCityError('Choose two different cities.');
      document.getElementById('calc-to')?.focus();
      return;
    }
    playToggleClick();
    saveFareDraft(user.id, {
      from,
      to,
      vehicleId: activeVehicle?.id || '',
      seats: passengerSeats,
      fare: Math.max(0, Math.round(Number(finalFarePerSeat) || 0)),
    });
    navigate('/driver/post');
  }

  return (
    <div className="driver-grid">
      <section className="surface-card" aria-labelledby="fare-calc-heading">
        <div className="section-heading">
          <h2 id="fare-calc-heading">Highway Fare Calculator</h2>
          <p>
            Splits estimated fuel + tolls evenly across passengers and driver.
          </p>
        </div>

        <CitySelect
          idPrefix="calc"
          cities={CITIES}
          fromValue={from}
          toValue={to}
          onFromChange={(val) => {
            setFrom(val);
            setCityError('');
          }}
          onToChange={(val) => {
            setTo(val);
            setCityError('');
          }}
          onSwap={() => {
            playToggleClick();
            setFrom(to);
            setTo(from);
            setCityError('');
          }}
          error={cityError}
        />

        <p className="field-hint" style={{ marginBottom: '16px' }}>
          Approximate road distance estimate ({from} ↔ {to}):{' '}
          <strong className="tabular-nums">{distanceKm} km</strong>
        </p>

        {vehicles.length > 0 && (
          <div className="field-group">
            <label className="field-label" htmlFor="calc-vehicle">
              Vehicle from Garage
            </label>
            <select
              id="calc-vehicle"
              className="field-select"
              value={selectedVehicleId}
              onChange={(e) => handleVehicleSwitch(e.target.value)}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.model} ({v.fuelType} · {v.seats} seats)
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="form-row-equal">
          <div className="field-group">
            <label className="field-label" htmlFor="calc-mileage">
              Mileage ({fuelType === 'CNG' ? 'km/kg' : fuelType === 'Electric' ? 'km/kWh' : 'km/L'})
            </label>
            <input
              id="calc-mileage"
              type="number"
              step="0.5"
              min="0"
              inputMode="decimal"
              placeholder="e.g. 16…"
              className="field-input"
              value={mileage}
              onChange={(e) => setMileage(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="calc-price">
              Fuel Price (₹/{unitLabel})
            </label>
            <input
              id="calc-price"
              type="number"
              step="1"
              min="0"
              inputMode="decimal"
              className="field-input"
              value={fuelPrice}
              onChange={(e) => setFuelPrice(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row-equal">
          <div className="field-group">
            <label className="field-label" htmlFor="calc-tolls">
              Estimated Tolls (₹)
            </label>
            <input
              id="calc-tolls"
              type="number"
              min="0"
              step="10"
              inputMode="numeric"
              className="field-input"
              value={tolls}
              onChange={(e) => setTolls(e.target.value)}
            />
          </div>

          <Stepper
            id="calc-seats"
            label="Passenger Seats"
            value={passengerSeats}
            min={1}
            max={activeVehicle?.type === 'Bike' ? 1 : 6}
            disabled={activeVehicle?.type === 'Bike'}
            onChange={setPassengerSeats}
          />
        </div>
      </section>

      <section className="surface-card" aria-labelledby="fare-breakdown-heading">
        <div className="section-heading">
          <h2 id="fare-breakdown-heading">Cost Breakdown</h2>
          <p>
            Divided by{' '}
            <strong className="tabular-nums">{breakdown.totalPeople}</strong>{' '}
            people ({passengerSeats} passenger{passengerSeats === 1 ? '' : 's'} + 1
            driver).
          </p>
        </div>

        {!breakdown.ok && (
          <div className="form-error" role="status">
            Enter a mileage value greater than 0 to include fuel cost (tolls are
            still split safely below).
          </div>
        )}

        <dl className="detail-list">
          <div className="detail-row">
            <dt className="detail-label">Estimated Distance</dt>
            <dd className="detail-value tabular-nums">{breakdown.distanceKm} km</dd>
          </div>
          <div className="detail-row">
            <dt className="detail-label">Fuel Needed</dt>
            <dd className="detail-value tabular-nums">
              {breakdown.fuelUsed} {unitLabel}
            </dd>
          </div>
          <div className="detail-row">
            <dt className="detail-label">Fuel Cost</dt>
            <dd className="detail-value tabular-nums">₹{breakdown.fuelCost}</dd>
          </div>
          <div className="detail-row">
            <dt className="detail-label">Tolls</dt>
            <dd className="detail-value tabular-nums">₹{breakdown.tolls}</dd>
          </div>
          <div className="detail-row">
            <dt className="detail-label">Total Trip Cost</dt>
            <dd className="detail-value tabular-nums">₹{breakdown.totalCost}</dd>
          </div>
          <div className="detail-row">
            <dt className="detail-label">Suggested Fare / Seat</dt>
            <dd className="detail-value tabular-nums">
              ₹{breakdown.suggestedPerSeat}
            </dd>
          </div>
        </dl>

        <div className="field-group">
          <label className="field-label" htmlFor="calc-custom-fare">
            Edit Fare per Seat (₹)
          </label>
          <input
            id="calc-custom-fare"
            type="number"
            min="0"
            step="10"
            inputMode="numeric"
            placeholder={String(breakdown.suggestedPerSeat)}
            className="field-input"
            value={customFare}
            onChange={(e) => setCustomFare(e.target.value)}
          />
        </div>

        <PillButton variant="primary" fullWidth onClick={handleUseInPostRide}>
          Use ₹{Math.max(0, Math.round(Number(finalFarePerSeat) || 0))} in Post Ride
        </PillButton>
      </section>
    </div>
  );
}
