import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CITIES, validateSearchInput } from '../../utils/rideLogic';
import {
  getLastSearch,
  getLocalTodayISO,
  runRideSearch,
} from '../../utils/rideStorage';
import { playToggleClick } from '../../utils/sfx';
import HighwayRouteSvg from '../../components/graphics/HighwayRouteSvg';
import CitySelect from '../../components/ui/CitySelect';
import PillButton from '../../components/ui/PillButton';
import Stepper from '../../components/ui/Stepper';

export default function SearchPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const todayISO = getLocalTodayISO();
  const submittingRef = useRef(false);

  const [form, setForm] = useState(() => {
    const saved = getLastSearch(user?.id);
    if (saved) {
      return {
        from: saved.from,
        to: saved.to,
        date: saved.date || todayISO,
        seats: saved.seats || 1,
      };
    }
    return {
      from: CITIES[0],
      to: CITIES[1],
      date: todayISO,
      seats: 1,
    };
  });
  const [errors, setErrors] = useState({});
  const [driveKey, setDriveKey] = useState(0);

  useEffect(() => {
    const focusId = location.state?.focusField;
    if (focusId) {
      document.getElementById(focusId)?.focus();
    }
  }, [location.state]);

  function handleSubmit(e) {
    e.preventDefault();
    if (submittingRef.current) return;

    const check = validateSearchInput(form, getLocalTodayISO());
    if (!check.valid) {
      setErrors(check.errors);
      const idMap = {
        to: 'search-to',
        date: 'search-date',
      };
      if (idMap[check.firstErrorField]) {
        document.getElementById(idMap[check.firstErrorField])?.focus();
      }
      return;
    }

    submittingRef.current = true;
    setErrors({});
    playToggleClick();
    runRideSearch(form, user?.id);
    navigate('/passenger/results');
  }

  return (
    <div className="lounge-stack">
      <HighwayRouteSvg
        fromCity={form.from}
        toCity={form.to}
        vehicle="Sedan"
        mode="route"
        driveKey={driveKey}
      />

      <section className="surface-card" aria-labelledby="lounge-search-heading">
        <div className="section-heading">
          <h2 id="lounge-search-heading">Where are you heading?</h2>
          <p>
            Search comfortable inter-city cabs and bikes. Your saved comfort
            preferences will apply automatically.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <CitySelect
            idPrefix="search"
            cities={CITIES}
            fromValue={form.from}
            toValue={form.to}
            onFromChange={(from) => {
              setForm((p) => ({ ...p, from }));
              setErrors((p) => ({ ...p, to: undefined }));
              setDriveKey((k) => k + 1);
            }}
            onToChange={(to) => {
              setForm((p) => ({ ...p, to }));
              setErrors((p) => ({ ...p, to: undefined }));
              setDriveKey((k) => k + 1);
            }}
            onSwap={() => {
              playToggleClick();
              setForm((p) => ({ ...p, from: p.to, to: p.from }));
              setErrors((p) => ({ ...p, to: undefined }));
              setDriveKey((k) => k + 1);
            }}
            error={errors.to}
          />

          <div className="form-row-2">
            <div className="field-group">
              <label className="field-label" htmlFor="search-date">
                Date of Travel
              </label>
              <input
                id="search-date"
                name="date"
                type="date"
                min={todayISO}
                autoComplete="off"
                className="field-input"
                value={form.date}
                aria-invalid={Boolean(errors.date) || undefined}
                aria-describedby={errors.date ? 'search-date-error' : undefined}
                onChange={(e) => {
                  setForm({ ...form, date: e.target.value });
                  setErrors((p) => ({ ...p, date: undefined }));
                }}
                required
              />
              {errors.date && (
                <div id="search-date-error" className="form-error" role="alert">
                  {errors.date}
                </div>
              )}
            </div>

            <Stepper
              id="search-seats"
              label="Seats Needed"
              value={form.seats}
              min={1}
              max={4}
              onChange={(seats) => setForm({ ...form, seats })}
            />
          </div>

          <PillButton type="submit" variant="primary" fullWidth>
            Find Available Cabs
          </PillButton>
        </form>
      </section>
    </div>
  );
}
