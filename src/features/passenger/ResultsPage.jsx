import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  TIME_WINDOWS,
  VEHICLE_TYPES,
  computeRatingStats,
  searchAvailableRides,
} from '../../utils/rideLogic';
import {
  SKELETON_DELAY_MS,
  getAllPostedRides,
  getAllRatings,
  getBlockedPairs,
  getBookings,
  getLastSearch,
  getPassengerPrefs,
  savePassengerPrefs,
  saveSelectedRide,
} from '../../utils/rideStorage';
import { playToggleClick } from '../../utils/sfx';
import { useStorageSync } from '../../utils/useStorageSync';
import VehicleSvg from '../../components/graphics/VehicleSvg';
import ComfortChipsPicker from '../../components/ui/ComfortChipsPicker';
import EmptyState from '../../components/ui/EmptyState';
import PillButton from '../../components/ui/PillButton';
import { formatFare } from '../../components/ui/RideCard';
import SkeletonCard from '../../components/ui/SkeletonCard';

const VEHICLE_FILTERS = ['All', ...VEHICLE_TYPES];
const MAX_COMPARE = 3;

export default function ResultsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const syncTick = useStorageSync();

  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState(() => getPassengerPrefs(user?.id));
  const [lastSearch, setLastSearch] = useState(() => getLastSearch(user?.id));
  const [postedRides, setPostedRides] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [blockedPairs, setBlockedPairs] = useState([]);
  const [ratings, setRatings] = useState([]);
  const [compareIds, setCompareIds] = useState([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLastSearch(getLastSearch(user?.id));
      setPostedRides(getAllPostedRides());
      setBookings(getBookings());
      setBlockedPairs(getBlockedPairs());
      setRatings(getAllRatings());
      setLoading(false);
    }, SKELETON_DELAY_MS);
    return () => clearTimeout(timer);
  }, [user?.id]);

  // Live cross-tab updates after initial skeleton finishes
  useEffect(() => {
    if (syncTick === 0) return;
    setPostedRides(getAllPostedRides());
    setBookings(getBookings());
    setBlockedPairs(getBlockedPairs());
    setRatings(getAllRatings());
  }, [syncTick]);

  const baseMatches = useMemo(() => {
    if (!lastSearch || !lastSearch.date) return [];
    return searchAvailableRides({
      postedRides,
      bookings,
      searchParams: lastSearch,
      passengerId: user?.id,
      blockedPairs,
    });
  }, [lastSearch, postedRides, bookings, user?.id, blockedPairs]);

  const filteredRides = useMemo(() => {
    if (!lastSearch || !lastSearch.date) return [];
    return searchAvailableRides({
      postedRides,
      bookings,
      searchParams: lastSearch,
      passengerId: user?.id,
      blockedPairs,
      vehicleFilter: prefs.vehicleFilter,
      maxFare: prefs.maxFare,
      timeWindow: prefs.timeWindow,
      features: prefs.features,
      womenOnly: prefs.womenOnly,
      womenDriver: prefs.womenDriver,
      verifiedDriver: prefs.verifiedDriver,
      sortBy: prefs.sortBy,
    });
  }, [lastSearch, postedRides, bookings, prefs, user?.id, blockedPairs]);

  const confirmedRideIds = useMemo(
    () =>
      new Set(
        bookings
          .filter(
            (b) => b.passengerId === user?.id && b.status === 'confirmed'
          )
          .map((b) => b.rideId)
      ),
    [bookings, user?.id]
  );

  const comparedRides = useMemo(
    () =>
      compareIds
        .map((id) => filteredRides.find((r) => r.id === id))
        .filter(Boolean),
    [compareIds, filteredRides]
  );

  function updatePrefs(patch, playSound = true) {
    if (playSound) playToggleClick();
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePassengerPrefs(user?.id, next);
      return next;
    });
  }

  function resetFilters() {
    updatePrefs({
      vehicleFilter: 'All',
      maxFare: '',
      timeWindow: 'All',
      features: [],
      womenOnly: false,
      womenDriver: false,
      verifiedDriver: false,
      sortBy: 'default',
    });
  }

  function toggleCompare(rideId) {
    playToggleClick();
    setCompareIds((prev) => {
      if (prev.includes(rideId)) {
        return prev.filter((id) => id !== rideId);
      }
      if (prev.length >= MAX_COMPARE) {
        showToast({
          message: `You can compare up to ${MAX_COMPARE} cabs at once.`,
          durationMs: 3500,
        });
        return prev;
      }
      return [...prev, rideId];
    });
  }

  function handleViewRide(ride) {
    playToggleClick();
    saveSelectedRide(ride, user?.id);
    navigate('/passenger/ride-details');
  }

  const hasActiveFilters =
    prefs.vehicleFilter !== 'All' ||
    prefs.maxFare !== '' ||
    prefs.timeWindow !== 'All' ||
    prefs.features.length > 0 ||
    prefs.womenOnly ||
    prefs.womenDriver ||
    prefs.verifiedDriver;

  return (
    <div className="lounge-stack">
      <div className="results-header">
        <div>
          <h2>Choose Your Cab</h2>
          <p className="results-sub" role="status" aria-live="polite">
            {loading
              ? 'Checking highway departures…'
              : `${filteredRides.length} ${
                  filteredRides.length === 1 ? 'cab' : 'cabs'
                } available${
                  lastSearch ? ` · ${lastSearch.from} → ${lastSearch.to}` : ''
                }`}
          </p>
        </div>
        <PillButton variant="ghost" onClick={() => navigate('/passenger/search')}>
          Modify Search
        </PillButton>
      </div>

      {!loading && lastSearch && (
        <section className="surface-card lounge-filters" aria-label="Cab filters and sorting">
          <div className="lounge-filters__top">
            <div className="filter-pills" role="group" aria-label="Vehicle type filter">
              {VEHICLE_FILTERS.map((type) => {
                const active = prefs.vehicleFilter === type;
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    className={`filter-pill ${active ? 'is-active' : ''}`}
                    onClick={() => updatePrefs({ vehicleFilter: type })}
                  >
                    {type}
                  </button>
                );
              })}
            </div>

            <div className="sort-control">
              <label className="sort-control__label" htmlFor="lounge-sort">
                Sort
              </label>
              <select
                id="lounge-sort"
                className="field-select sort-control__select"
                value={prefs.sortBy}
                onChange={(e) => updatePrefs({ sortBy: e.target.value })}
              >
                <option value="default">Recommended</option>
                <option value="fare">Lowest fare</option>
                <option value="time">Earliest departure</option>
              </select>
            </div>
          </div>

          <div className="lounge-filters__mid">
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label" htmlFor="filter-max-fare">
                Max Price / Seat (₹)
              </label>
              <input
                id="filter-max-fare"
                type="number"
                min="0"
                step="50"
                inputMode="numeric"
                placeholder="Any price…"
                className="field-input"
                value={prefs.maxFare}
                onChange={(e) => updatePrefs({ maxFare: e.target.value }, false)}
              />
            </div>

            <div className="field-group" style={{ marginBottom: 0 }}>
              <label className="field-label" htmlFor="filter-time-window">
                Departure Window
              </label>
              <select
                id="filter-time-window"
                className="field-select"
                value={prefs.timeWindow}
                onChange={(e) => updatePrefs({ timeWindow: e.target.value })}
              >
                {TIME_WINDOWS.map((win) => (
                  <option key={win} value={win}>
                    {win === 'All' ? 'Any time' : win}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="lounge-filters__comfort-head">
              <span className="field-label" style={{ marginBottom: 0 }}>
                Saved Comfort Preferences
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={resetFilters}
                >
                  Clear filters
                </button>
              )}
            </div>
            <ComfortChipsPicker
              selected={prefs.features}
              onChange={(features) => updatePrefs({ features }, false)}
              ariaLabel="Comfort feature filters"
            />
            <div className="filter-pills" role="group" aria-label="Safety filters" style={{ marginTop: '10px' }}>
              <button
                type="button"
                aria-pressed={Boolean(prefs.womenOnly)}
                className={`filter-pill ${prefs.womenOnly ? 'is-active' : ''}`}
                onClick={() => updatePrefs({ womenOnly: !prefs.womenOnly })}
              >
                Women-Only Ride
              </button>
              <button
                type="button"
                aria-pressed={Boolean(prefs.womenDriver)}
                className={`filter-pill ${prefs.womenDriver ? 'is-active' : ''}`}
                onClick={() => updatePrefs({ womenDriver: !prefs.womenDriver })}
              >
                Woman Driver
              </button>
              <button
                type="button"
                aria-pressed={Boolean(prefs.verifiedDriver)}
                className={`filter-pill ${prefs.verifiedDriver ? 'is-active' : ''}`}
                onClick={() => updatePrefs({ verifiedDriver: !prefs.verifiedDriver })}
              >
                Verified Driver
              </button>
            </div>
          </div>
        </section>
      )}

      {comparedRides.length > 0 && (
        <section className="surface-card compare-panel" aria-label="Compare selected cabs">
          <div className="section-heading section-heading--inline">
            <div>
              <h3>Compare Cabs ({comparedRides.length}/{MAX_COMPARE})</h3>
              <p>Side-by-side overview of your top choices.</p>
            </div>
            <PillButton
              variant="ghost"
              size="sm"
              onClick={() => setCompareIds([])}
            >
              Clear Compare
            </PillButton>
          </div>

          <div className="compare-grid">
            {comparedRides.map((ride) => (
              <div key={ride.id} className="compare-col">
                <div className="compare-col__head">
                  <VehicleSvg vehicle={ride.vehicle} width={52} height={30} />
                  <strong>{ride.vehicle}</strong>
                  <span className="tabular-nums">{formatFare(ride.fare)}</span>
                </div>
                <dl className="compare-col__list">
                  <div>
                    <dt>Driver</dt>
                    <dd>{ride.driverName}</dd>
                  </div>
                  <div>
                    <dt>Departure</dt>
                    <dd className="tabular-nums">
                      {ride.departureTime || 'Not specified'}
                    </dd>
                  </div>
                  <div>
                    <dt>Pickup</dt>
                    <dd>{ride.pickupPoint || 'Not specified'}</dd>
                  </div>
                  <div>
                    <dt>Seats Left</dt>
                    <dd className="tabular-nums">{ride.availableSeats}</dd>
                  </div>
                  <div>
                    <dt>Comfort</dt>
                    <dd>
                      {ride.features?.length
                        ? ride.features.join(', ')
                        : 'Standard'}
                    </dd>
                  </div>
                </dl>
                <PillButton
                  variant="primary"
                  size="sm"
                  fullWidth
                  onClick={() => handleViewRide(ride)}
                >
                  Choose Cab
                </PillButton>
              </div>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <div className="rides-stack" aria-busy="true" aria-label="Loading cabs">
          <SkeletonCard variant="card" />
          <SkeletonCard variant="card" />
          <SkeletonCard variant="card" />
        </div>
      ) : !lastSearch || !lastSearch.date ? (
        <EmptyState
          title="Start a cab search"
          description="Choose your cities, date, and seats to browse comfortable options."
          actionLabel="Go to Search"
          onAction={() => navigate('/passenger/search')}
        />
      ) : filteredRides.length === 0 && hasActiveFilters && baseMatches.length > 0 ? (
        <EmptyState
          title="No cabs match these filters"
          description={`${baseMatches.length} cab${
            baseMatches.length === 1 ? '' : 's'
          } are available on this date with looser filters.`}
          actionLabel="Clear Filters"
          onAction={resetFilters}
        />
      ) : filteredRides.length === 0 ? (
        <EmptyState
          title="No rides on this date"
          description="No cabs match this route, date, and seat requirement."
          actionLabel="Change Date"
          onAction={() =>
            navigate('/passenger/search', {
              state: { focusField: 'search-date' },
            })
          }
        />
      ) : (
        <div className="lounge-cards-grid">
          {filteredRides.map((ride) => {
            const isCompared = compareIds.includes(ride.id);
            const isBooked = confirmedRideIds.has(ride.id);
            const driverRating = computeRatingStats(ride.driverId, ratings);
            const initials = (ride.driverName || 'D')
              .split(/\s+/)
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <article key={ride.id} className="cab-card">
                <div className="cab-card__top">
                  <div className="cab-card__art">
                    <VehicleSvg
                      vehicle={ride.vehicle}
                      color={ride.vehicleColor}
                      width={76}
                      height={42}
                    />
                  </div>
                  <div className="cab-card__price">
                    <span className="cab-card__fare tabular-nums">
                      {formatFare(ride.fare)}
                    </span>
                    <span className="cab-card__per">per seat</span>
                  </div>
                </div>

                <div className="cab-card__body">
                  <div className="driver-preview-row">
                    <span className="avatar-badge" aria-hidden="true">
                      {initials}
                    </span>
                    <div>
                      <div className="ride-card__top">
                        <span className="ride-card__route">
                          {ride.driverName} · {ride.vehicleModel || ride.vehicle}
                        </span>
                        {ride.driverVerified && (
                          <span className="badge-status badge-status--ok">
                            ID Checked
                          </span>
                        )}
                        {ride.womenOnly && (
                          <span className="badge-status badge-status--ok">
                            Women-only
                          </span>
                        )}
                        {isBooked && <span className="badge-booked">Booked</span>}
                      </div>
                      <div className="field-hint">
                        {driverRating.average
                          ? `${driverRating.average} ★ (${driverRating.count})`
                          : 'New driver (no ratings yet)'}
                        {ride.registration ? ` · Plate: ${ride.registration}` : ''}
                      </div>
                    </div>
                  </div>

                  <p className="cab-card__meta">
                    <span className="tabular-nums">
                      Departs {ride.departureTime || 'Not specified'}
                    </span>
                    <span aria-hidden="true">•</span>
                    <span>Pickup: {ride.pickupPoint || 'Not specified'}</span>
                  </p>

                  <div className="ride-card__chips">
                    <span className="chip tabular-nums">
                      {ride.availableSeats}{' '}
                      {ride.availableSeats === 1 ? 'seat left' : 'seats left'}
                    </span>
                    {(ride.features || []).map((feat) => (
                      <span key={feat} className="chip">
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="cab-card__actions">
                  <PillButton
                    variant={isCompared ? 'secondary' : 'ghost'}
                    size="sm"
                    aria-pressed={isCompared}
                    onClick={() => toggleCompare(ride.id)}
                  >
                    {isCompared ? 'Comparing ✓' : 'Compare'}
                  </PillButton>
                  <PillButton
                    variant="primary"
                    size="sm"
                    onClick={() => handleViewRide(ride)}
                  >
                    View &amp; Book
                  </PillButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
