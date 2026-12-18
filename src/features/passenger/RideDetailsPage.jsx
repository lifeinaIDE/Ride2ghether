import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_PLATFORM_FEE_PAISE,
  GENDERS,
  calculateCheckoutAmounts,
  computeRatingStats,
  getAvailableSeats,
  isPastDate,
} from '../../utils/rideLogic';
import {
  SKELETON_DELAY_MS,
  cancelBookingWithRefund,
  confirmSimulatedPayment,
  failSimulatedPayment,
  getAllRatings,
  getBookings,
  getLastSearch,
  getLiveRideById,
  getSelectedRide,
  holdSeatsForCheckout,
} from '../../utils/rideStorage';
import { playEngineWhoosh, playToggleClick } from '../../utils/sfx';
import { useStorageSync } from '../../utils/useStorageSync';
import HighwayRouteSvg from '../../components/graphics/HighwayRouteSvg';
import EmptyState from '../../components/ui/EmptyState';
import PillButton from '../../components/ui/PillButton';
import { formatFare } from '../../components/ui/RideCard';
import RideSummaryList from '../../components/ui/RideSummaryList';
import SkeletonCard from '../../components/ui/SkeletonCard';
import Stepper from '../../components/ui/Stepper';
import SosControl from '../safety/SosControl';
import TripChat from '../safety/TripChat';
import TripShareControl from '../safety/TripShareControl';

function formatCountdown(expiresAt) {
  if (!expiresAt) return '00:00';
  const diff = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const totalSec = Math.floor(diff / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function RideDetailsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const syncTick = useStorageSync();

  const [loading, setLoading] = useState(true);
  const [ride, setRide] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [ratings, setRatings] = useState([]);
  const [seatsToBook, setSeatsToBook] = useState(1);
  const [companions, setCompanions] = useState([]);
  const [activeHold, setActiveHold] = useState(null);
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [paymentReceipt, setPaymentReceipt] = useState(null);
  const [step, setStep] = useState('review'); // 'review' | 'hold_checkout' | 'success'
  const [bookingError, setBookingError] = useState('');
  const [tickNow, setTickNow] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      const selected = getSelectedRide(user?.id);
      const liveRide = selected
        ? getLiveRideById(selected.id, user?.id) || selected
        : null;
      const currentBookings = getBookings();
      const lastSearch = getLastSearch(user?.id);

      setRide(liveRide);
      setBookings(currentBookings);
      setRatings(getAllRatings());

      if (liveRide) {
        const available = getAvailableSeats(liveRide, currentBookings);
        const maxPerBooking =
          liveRide.vehicle === 'Bike' ? 1 : Math.min(4, Math.max(1, available));
        const preferred = lastSearch?.seats || 1;
        const initialSeats = Math.max(1, Math.min(preferred, maxPerBooking));
        setSeatsToBook(initialSeats);

        const existingHold = currentBookings.find(
          (b) =>
            b.rideId === liveRide.id &&
            b.passengerId === user?.id &&
            b.status === 'held' &&
            (!b.holdExpiresAt || new Date(b.holdExpiresAt).getTime() > Date.now())
        );
        if (existingHold) {
          setActiveHold(existingHold);
          setStep('hold_checkout');
        }
      }

      setLoading(false);
    }, SKELETON_DELAY_MS);
    return () => clearTimeout(timer);
  }, [user?.id]);

  useEffect(() => {
    if (syncTick === 0 || !ride) return;
    setBookings(getBookings());
    const live = getLiveRideById(ride.id, user?.id);
    if (live) setRide(live);
  }, [syncTick, ride?.id, user?.id]);

  useEffect(() => {
    if (step !== 'hold_checkout' || !activeHold?.holdExpiresAt) return undefined;
    const interval = setInterval(() => {
      setTickNow((t) => t + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [step, activeHold?.holdExpiresAt]);

  useEffect(() => {
    const companionCount = Math.max(0, seatsToBook - 1);
    setCompanions((prev) => {
      const next = prev.slice(0, companionCount);
      while (next.length < companionCount) {
        next.push(ride?.womenOnly ? 'woman' : 'prefer_not_to_say');
      }
      return next;
    });
  }, [seatsToBook, ride?.womenOnly]);

  const availableSeats = ride ? getAvailableSeats(ride, bookings) : 0;
  const alreadyBooked = ride
    ? bookings.some(
        (b) =>
          b.rideId === ride.id &&
          b.passengerId === user?.id &&
          b.status === 'confirmed'
      )
    : false;
  const isPast = ride ? isPastDate(ride.date) : false;
  const maxSelectableSeats = ride
    ? ride.vehicle === 'Bike'
      ? 1
      : Math.min(4, Math.max(1, availableSeats))
    : 1;

  const driverRating = ride
    ? computeRatingStats(ride.driverId, ratings)
    : { average: null, count: 0 };

  const checkoutAmounts = calculateCheckoutAmounts({
    farePerSeatRupees: ride?.fare || 0,
    seats: activeHold?.seats || seatsToBook,
    platformFeePaise: DEFAULT_PLATFORM_FEE_PAISE,
  });

  function handleCreateHold() {
    setBookingError('');
    const result = holdSeatsForCheckout({
      ride,
      seats: seatsToBook,
      companions: companions.map((gender) => ({ gender })),
      passengerUser: user,
    });
    if (!result.ok) {
      setBookingError(result.error);
      setBookings(getBookings());
      return;
    }
    playToggleClick();
    setActiveHold(result.booking);
    setBookings(result.bookings);
    setStep('hold_checkout');
  }

  function handleConfirmSimulatedUpi() {
    if (!activeHold) return;
    setBookingError('');
    const res = confirmSimulatedPayment({
      bookingId: activeHold.id,
      passengerId: user?.id,
      idempotencyKey: `sim-${activeHold.id}-${activeHold.seats}`,
    });
    if (!res.ok) {
      setBookingError(res.error);
      setBookings(getBookings());
      return;
    }
    playEngineWhoosh();
    setConfirmedBooking(res.booking);
    setPaymentReceipt(res.payment);
    setBookings(res.bookings);
    setActiveHold(null);
    setStep('success');
  }

  function handleSimulateFailure() {
    if (!activeHold) return;
    failSimulatedPayment({
      bookingId: activeHold.id,
      passengerId: user?.id,
    });
    setActiveHold(null);
    setBookings(getBookings());
    setStep('review');
    setBookingError(
      'Simulated payment failed and your seat hold was released. You can reserve seats and try again.'
    );
  }

  function handleReleaseHold() {
    if (!activeHold) return;
    cancelBookingWithRefund({
      bookingId: activeHold.id,
      actorId: user?.id,
      byDriver: false,
    });
    setActiveHold(null);
    setBookings(getBookings());
    setStep('review');
    playToggleClick();
  }

  void tickNow;
  const countdownText = formatCountdown(activeHold?.holdExpiresAt);
  const holdExpired =
    Boolean(activeHold?.holdExpiresAt) &&
    new Date(activeHold.holdExpiresAt).getTime() <= Date.now();

  return (
    <div className="lounge-stack">
      <div className="subpage-topbar">
        <PillButton
          variant="ghost"
          size="sm"
          onClick={() => navigate('/passenger/results')}
        >
          ← Choose Cab
        </PillButton>
        {ride && <span className="pill-badge">Test Mode · Cost-Sharing</span>}
      </div>

      {loading ? (
        <SkeletonCard />
      ) : !ride ? (
        <EmptyState
          title="No cab selected"
          description="Choose a cab from Search Results first to inspect details and reserve seats."
          actionLabel="Go to Search"
          onAction={() => navigate('/passenger/search')}
        />
      ) : (
        <>
          <HighwayRouteSvg
            fromCity={ride.from}
            toCity={ride.to}
            vehicle={ride.vehicle}
            mode={step === 'success' ? 'booking_exit' : 'route'}
          />

          <section className="surface-card" aria-labelledby="cab-details-title">
            <div className="section-heading section-heading--inline">
              <div>
                <h2 id="cab-details-title">
                  {ride.driverName}&apos;s {ride.vehicleModel || ride.vehicle}
                </h2>
                <p>
                  {driverRating.average
                    ? `${driverRating.average} ★ (${driverRating.count} ratings)`
                    : 'New driver (0 ratings yet)'}
                  {ride.driverVerified
                    ? ' · ID & Vehicle Checked'
                    : ' · Self-declared profile'}
                  {ride.registration ? ` · Plate: ${ride.registration}` : ''}
                </p>
              </div>
              <span className="cab-detail-fare tabular-nums">
                {formatFare(ride.fare)}
                <small>/seat</small>
              </span>
            </div>

            {(ride.womenOnly || ride.womenReservedSeats > 0) && (
              <div className="alert-row" style={{ marginBottom: '12px' }}>
                <span>
                  {ride.womenOnly
                    ? 'Women-Only Ride: Woman driver & women passengers/companions only.'
                    : `${ride.womenReservedSeats} seat(s) reserved exclusively for women travellers.`}
                </span>
              </div>
            )}

            <RideSummaryList
              rows={[
                { label: 'Route', value: `${ride.from} → ${ride.to}` },
                { label: 'Date', value: ride.date },
                {
                  label: 'Departure',
                  value: ride.departureTime || 'Not specified',
                },
                {
                  label: 'Public Landmark',
                  value: ride.pickupPoint || 'Not specified',
                },
                ...(step === 'success'
                  ? [
                      {
                        label: 'Exact Pickup Gate (Unlocked)',
                        value:
                          ride.pickupPointExact ||
                          ride.pickupPoint ||
                          'Coordinate via in-app chat',
                      },
                    ]
                  : []),
                {
                  label: 'Seats Left',
                  value: `${availableSeats} of ${ride.seats}`,
                },
              ]}
            />

            {step === 'review' && (
              <div style={{ marginTop: '16px' }}>
                {!alreadyBooked && !isPast && availableSeats > 0 && (
                  <>
                    <Stepper
                      id="book-seats"
                      label="Seats to Reserve"
                      value={seatsToBook}
                      min={1}
                      max={maxSelectableSeats}
                      disabled={ride.vehicle === 'Bike'}
                      hint="Seats are held for 10 minutes while you complete Test Mode UPI confirmation."
                      onChange={setSeatsToBook}
                    />

                    {companions.length > 0 && (
                      <div className="companion-box">
                        <p className="field-label">
                          Companion Declaration (Required for Women-Only / Reserved Seats)
                        </p>
                        {companions.map((compGender, idx) => (
                          <div key={idx} className="field-group">
                            <label
                              className="field-hint"
                              htmlFor={`comp-gender-${idx}`}
                            >
                              Companion #{idx + 1} gender
                            </label>
                            <select
                              id={`comp-gender-${idx}`}
                              className="field-select"
                              value={compGender}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCompanions((prev) =>
                                  prev.map((g, i) => (i === idx ? val : g))
                                );
                              }}
                            >
                              {GENDERS.map((g) => (
                                <option key={g.value} value={g.value}>
                                  {g.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                <div className="refund-policy-box">
                  <strong>Cancellation &amp; Cost-Sharing Policy:</strong> Cancel ≥
                  24h before departure for 100% refund; 2–24h for 50% refund;
                  under 2h for ₹0. Driver cancellation refunds 100%. No real
                  money moves in Simulated UPI Test Mode.
                </div>

                {bookingError && (
                  <div className="form-error" role="alert">
                    {bookingError}
                  </div>
                )}

                <div style={{ marginTop: '14px' }}>
                  {alreadyBooked ? (
                    <div className="booking-status-note">
                      <span>You already hold a confirmed booking for this ride.</span>
                      <PillButton
                        variant="secondary"
                        onClick={() => navigate('/passenger/my-trips')}
                      >
                        View in My Trips
                      </PillButton>
                    </div>
                  ) : isPast ? (
                    <div className="form-error" role="alert">
                      Past rides can no longer be booked.
                    </div>
                  ) : availableSeats <= 0 ? (
                    <div className="form-error" role="alert">
                      This ride is currently full or held.
                    </div>
                  ) : (
                    <PillButton
                      variant="primary"
                      fullWidth
                      onClick={handleCreateHold}
                    >
                      Hold {seatsToBook}{' '}
                      {seatsToBook === 1 ? 'Seat' : 'Seats'} (10 Min) &amp;
                      Review Total (₹{Math.round(checkoutAmounts.amountPaise / 100)})
                    </PillButton>
                  )}
                </div>
              </div>
            )}

            {step === 'hold_checkout' && activeHold && (
              <div className="confirm-panel" role="region" aria-label="Simulated UPI Checkout">
                <div className="section-heading section-heading--inline">
                  <div>
                    <h3>Simulated UPI Checkout</h3>
                    <p>
                      Server-calculated amount · Test Mode (No real bank/UPI charge)
                    </p>
                  </div>
                  <span
                    className={`badge-status ${
                      holdExpired ? 'badge-status--danger' : 'badge-status--ok'
                    } tabular-nums`}
                  >
                    Hold: {holdExpired ? 'Expired' : countdownText}
                  </span>
                </div>

                <RideSummaryList
                  rows={[
                    {
                      label: `Cost-Share (${activeHold.seats} × ₹${ride.fare || 0})`,
                      value: `₹${Math.round(checkoutAmounts.fareSubtotalPaise / 100)}`,
                    },
                    {
                      label: 'Platform Fee',
                      value: `₹${Math.round(checkoutAmounts.platformFeePaise / 100)}`,
                    },
                    {
                      label: 'Total Payable (Test Mode)',
                      value: `₹${Math.round(checkoutAmounts.amountPaise / 100)}`,
                    },
                  ]}
                />

                {bookingError && (
                  <div className="form-error" role="alert">
                    {bookingError}
                  </div>
                )}

                <div className="confirm-panel__actions" style={{ marginTop: '14px' }}>
                  <PillButton
                    variant="primary"
                    disabled={holdExpired}
                    onClick={handleConfirmSimulatedUpi}
                  >
                    Simulate UPI Success · Pay ₹
                    {Math.round(checkoutAmounts.amountPaise / 100)}
                  </PillButton>
                  <PillButton
                    variant="ghost"
                    disabled={holdExpired}
                    onClick={handleSimulateFailure}
                  >
                    Simulate Failure
                  </PillButton>
                  <PillButton variant="danger" onClick={handleReleaseHold}>
                    Cancel Hold
                  </PillButton>
                </div>
              </div>
            )}

            {step === 'success' && confirmedBooking && (
              <div className="booking-confirmed-panel" role="status">
                <div className="start-code-banner">
                  <div>
                    <span className="field-label">Ride Start Code</span>
                    <p className="field-hint">
                      Match plate <strong>{ride.registration || 'shown above'}</strong> before sharing this code with the driver.
                    </p>
                  </div>
                  <strong className="start-code-value tabular-nums">
                    {confirmedBooking.rideStartCode}
                  </strong>
                </div>

                {paymentReceipt && (
                  <p className="field-hint" style={{ marginTop: '8px' }}>
                    Receipt: <strong>{paymentReceipt.id}</strong> · Status: Test Mode Paid{' '}
                    <Link to="/passenger/payments" style={{ fontWeight: 700 }}>
                      View Receipt →
                    </Link>
                  </p>
                )}

                <div className="confirm-panel__actions" style={{ marginTop: '12px' }}>
                  <PillButton
                    variant="primary"
                    onClick={() => navigate('/passenger/my-trips')}
                  >
                    Open My Trips &amp; Safety Tools
                  </PillButton>
                </div>
              </div>
            )}
          </section>

          <TripChat
            rideId={ride.id}
            bookingId={confirmedBooking?.id || null}
            currentUser={user}
            isConfirmed={Boolean(confirmedBooking) || alreadyBooked}
          />

          {confirmedBooking && (
            <>
              <TripShareControl
                bookingId={confirmedBooking.id}
                passengerId={user?.id}
              />
              <SosControl ride={ride} passengerName={user?.name} />
            </>
          )}
        </>
      )}
    </div>
  );
}
