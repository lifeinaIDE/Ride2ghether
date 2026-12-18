import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getLocalTodayISO, isPastDate } from '../../utils/rideLogic';
import {
  cancelBookingWithRefund,
  getAllRatings,
  getLiveRideById,
  getPassengerBookings,
  submitTripRating,
} from '../../utils/rideStorage';
import { playDeleteThud, playHoldTick, playToggleClick } from '../../utils/sfx';
import { useStorageSync } from '../../utils/useStorageSync';
import EmptyState from '../../components/ui/EmptyState';
import HoldToDeleteButton from '../../components/ui/HoldToDeleteButton';
import PillButton from '../../components/ui/PillButton';
import RideCard from '../../components/ui/RideCard';
import SegmentedToggle from '../../components/ui/SegmentedToggle';
import ReportBlockPanel from '../safety/ReportBlockModal';
import SosControl from '../safety/SosControl';
import TripChat from '../safety/TripChat';
import TripShareControl from '../safety/TripShareControl';

const STATUS_LABELS = {
  held: 'Hold Active (Unpaid)',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  cancelled_by_driver: 'Cancelled by Driver',
};

export default function MyTripsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const syncTick = useStorageSync();
  const [localTick, setLocalTick] = useState(0);
  const [tab, setTab] = useState('upcoming');
  const [openSafetyId, setOpenSafetyId] = useState(null);
  const [openChatId, setOpenChatId] = useState(null);
  const [ratingTarget, setRatingTarget] = useState(null);
  const [ratingScore, setRatingScore] = useState(5);

  const today = getLocalTodayISO();
  const version = syncTick + localTick;

  const { bookings, ratings } = useMemo(() => {
    return {
      bookings: getPassengerBookings(user?.id),
      ratings: getAllRatings(),
    };
  }, [user?.id, version]);

  const grouped = useMemo(() => {
    const upcoming = [];
    const past = [];
    const cancelled = [];

    bookings.forEach((booking) => {
      if (
        booking.status === 'cancelled' ||
        booking.status === 'cancelled_by_driver'
      ) {
        cancelled.push(booking);
      } else if (
        Boolean(booking.completedAt) ||
        isPastDate(booking.rideSnapshot?.date, today)
      ) {
        past.push(booking);
      } else {
        upcoming.push(booking);
      }
    });

    return { upcoming, past, cancelled };
  }, [bookings, today]);

  const tabOptions = [
    { value: 'upcoming', label: `Upcoming (${grouped.upcoming.length})` },
    { value: 'past', label: `Past (${grouped.past.length})` },
    { value: 'cancelled', label: `Cancelled (${grouped.cancelled.length})` },
  ];

  const visibleBookings = grouped[tab] || [];

  function handleCancelBooking(booking) {
    const result = cancelBookingWithRefund({
      bookingId: booking.id,
      actorId: user?.id,
      byDriver: false,
    });
    if (!result.ok) {
      showToast({ message: result.error || 'Could not cancel booking.' });
      return;
    }
    playDeleteThud();
    setLocalTick((t) => t + 1);

    const refundRupees = result.refundInfo
      ? Math.round((result.refundInfo.refundPaise || 0) / 100)
      : 0;
    showToast({
      message: `Cancelled ${booking.rideSnapshot.from} → ${booking.rideSnapshot.to}. Simulated refund: ₹${refundRupees}`,
      durationMs: 5000,
    });
  }

  function handleSubmitRating(booking) {
    const res = submitTripRating({
      bookingId: booking.id,
      raterId: user?.id,
      rateeId: booking.rideSnapshot?.driverId,
      score: ratingScore,
      comment: 'Rated by passenger',
    });
    if (!res.ok) {
      showToast({ message: res.error });
      return;
    }
    playToggleClick();
    setRatingTarget(null);
    setLocalTick((t) => t + 1);
    showToast({ message: `Submitted ${ratingScore}-star rating for driver.` });
  }

  return (
    <div className="lounge-stack">
      <div className="surface-card">
        <div className="section-heading section-heading--inline">
          <div>
            <h2>My Trips</h2>
            <p>
              Start codes, live location share links, emergency SOS, and Test Mode cancellation refunds.
            </p>
          </div>
          <Link to="/passenger/payments" className="pill-btn pill-btn--ghost pill-btn--sm">
            Receipts
          </Link>
        </div>

        <SegmentedToggle
          ariaLabel="Filter bookings by status"
          options={tabOptions}
          value={tab}
          onChange={setTab}
        />

        <div style={{ marginTop: '16px' }}>
          {visibleBookings.length === 0 ? (
            <EmptyState
              title={`No ${tab} trips`}
              description={
                tab === 'upcoming'
                  ? 'Search for an inter-city ride to reserve your seat.'
                  : `You do not have any ${tab} bookings right now.`
              }
              actionLabel={tab === 'upcoming' ? 'Find a Ride' : undefined}
              onAction={
                tab === 'upcoming'
                  ? () => navigate('/passenger/search')
                  : undefined
              }
            />
          ) : (
            <div className="rides-stack">
              {visibleBookings.map((booking) => {
                const liveRide = getLiveRideById(booking.rideId, user?.id);
                const snapshot = liveRide || booking.rideSnapshot;
                const badgeClass =
                  booking.status === 'confirmed' || booking.status === 'completed'
                    ? 'badge-status--ok'
                    : 'badge-status--danger';
                const alreadyRated = ratings.some(
                  (r) => r.bookingId === booking.id && r.raterId === user?.id
                );

                return (
                  <div key={booking.id} className="driver-ride-item">
                    <RideCard
                      ride={snapshot}
                      seatsLabel={`Booked ${booking.seats} ${
                        booking.seats === 1 ? 'seat' : 'seats'
                      }`}
                      statusBadge={
                        <span className={`badge-status ${badgeClass}`}>
                          {STATUS_LABELS[booking.status] || booking.status}
                        </span>
                      }
                      warningText={
                        booking.status === 'cancelled_by_driver'
                          ? 'Cancelled by the driver. 100% Test Mode refund recorded.'
                          : booking.refundPolicyLabel || ''
                      }
                      actions={
                        <div className="trip-card-actions">
                          {(booking.status === 'confirmed' ||
                            booking.status === 'held') && (
                            <HoldToDeleteButton
                              label="Hold to cancel"
                              ariaLabel={`Hold to cancel booking from ${snapshot.from} to ${snapshot.to}`}
                              onHoldTick={(step) => playHoldTick(step)}
                              onDelete={() => handleCancelBooking(booking)}
                            />
                          )}
                          <PillButton
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setOpenChatId((id) =>
                                id === booking.id ? null : booking.id
                              )
                            }
                          >
                            {openChatId === booking.id ? 'Hide Chat' : 'Chat'}
                          </PillButton>
                          <PillButton
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setOpenSafetyId((id) =>
                                id === booking.id ? null : booking.id
                              )
                            }
                          >
                            {openSafetyId === booking.id
                              ? 'Hide Safety'
                              : 'Safety / SOS'}
                          </PillButton>
                        </div>
                      }
                    />

                    {booking.status === 'confirmed' && booking.rideStartCode && (
                      <div className="start-code-banner start-code-banner--compact">
                        <span>
                          Ride Start Code:{' '}
                          <strong className="tabular-nums">
                            {booking.rideStartCode}
                          </strong>{' '}
                          · Plate: <strong>{snapshot.registration || 'Verify on arrival'}</strong>
                          {snapshot.pickupPointExact
                            ? ` · Exact Pickup: ${snapshot.pickupPointExact}`
                            : ''}
                        </span>
                      </div>
                    )}

                    {Boolean(booking.completedAt) && !alreadyRated && (
                      <div className="start-code-verify">
                        {ratingTarget === booking.id ? (
                          <div className="inline-rating-box">
                            <select
                              aria-label="Driver rating stars"
                              className="field-select"
                              value={ratingScore}
                              onChange={(e) =>
                                setRatingScore(Number(e.target.value))
                              }
                            >
                              <option value={5}>5 Stars</option>
                              <option value={4}>4 Stars</option>
                              <option value={3}>3 Stars</option>
                              <option value={2}>2 Stars</option>
                              <option value={1}>1 Star</option>
                            </select>
                            <PillButton
                              variant="primary"
                              size="sm"
                              onClick={() => handleSubmitRating(booking)}
                            >
                              Rate Driver
                            </PillButton>
                          </div>
                        ) : (
                          <PillButton
                            variant="ghost"
                            size="sm"
                            onClick={() => setRatingTarget(booking.id)}
                          >
                            Rate Driver
                          </PillButton>
                        )}
                      </div>
                    )}

                    {openChatId === booking.id && (
                      <TripChat
                        rideId={booking.rideId}
                        bookingId={booking.id}
                        currentUser={user}
                        isConfirmed={
                          booking.status === 'confirmed' ||
                          booking.status === 'completed'
                        }
                      />
                    )}

                    {openSafetyId === booking.id && (
                      <div className="cockpit-stack" style={{ marginTop: '10px' }}>
                        {booking.status === 'confirmed' && (
                          <>
                            <TripShareControl
                              bookingId={booking.id}
                              passengerId={user?.id}
                            />
                            <SosControl
                              ride={snapshot}
                              passengerName={user?.name}
                            />
                          </>
                        )}
                        <ReportBlockPanel
                          reporterId={user?.id}
                          targetUserId={snapshot.driverId}
                          targetName={snapshot.driverName}
                          rideId={booking.rideId}
                          onDone={() => {
                            setOpenSafetyId(null);
                            setLocalTick((t) => t + 1);
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
