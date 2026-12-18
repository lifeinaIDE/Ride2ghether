import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  evaluateMaintenanceAlerts,
  getAvailableSeats,
  getConfirmedBookedSeats,
  getLocalTodayISO,
  isPastDate,
} from '../../utils/rideLogic';
import {
  cancelBookingWithRefund,
  completeBookingTrip,
  deletePostedRide,
  getAllRatings,
  getBookings,
  getDriverMaintenanceRecords,
  getDriverRides,
  getDriverVehicles,
  getUserNotifications,
  markAllNotificationsRead,
  restorePostedRide,
  submitTripRating,
  verifyBookingStartCode,
} from '../../utils/rideStorage';
import { playDeleteThud, playHoldTick, playToggleClick } from '../../utils/sfx';
import { useStorageSync } from '../../utils/useStorageSync';
import EmptyState from '../../components/ui/EmptyState';
import HoldToDeleteButton from '../../components/ui/HoldToDeleteButton';
import PillButton from '../../components/ui/PillButton';
import RideCard, { formatFare } from '../../components/ui/RideCard';
import ReportBlockPanel from '../safety/ReportBlockModal';
import TripChat from '../safety/TripChat';

export default function DriverDashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const syncTick = useStorageSync();
  const [localTick, setLocalTick] = useState(0);
  const [codeInputs, setCodeInputs] = useState({});
  const [openChatId, setOpenChatId] = useState(null);
  const [openReportId, setOpenReportId] = useState(null);
  const [ratingTarget, setRatingTarget] = useState(null);
  const [ratingScore, setRatingScore] = useState(5);

  const today = getLocalTodayISO();
  const version = syncTick + localTick;

  const { rides, bookings, vehicles, alerts, notifications, ratings, stats } =
    useMemo(() => {
      const driverRides = getDriverRides(user?.id);
      const allBookings = getBookings();
      const driverVehicles = getDriverVehicles(user?.id);
      const maintRecords = getDriverMaintenanceRecords(user?.id);
      const notifs = getUserNotifications(user?.id);
      const allRatings = getAllRatings();

      const activeAlerts = [];
      maintRecords.forEach((rec) => {
        const veh = driverVehicles.find((v) => v.id === rec.vehicleId);
        evaluateMaintenanceAlerts(rec, today)
          .filter((a) => a.status !== 'ok')
          .forEach((alert) => {
            activeAlerts.push({
              ...alert,
              vehicleLabel: veh
                ? `${veh.model} (${veh.registration})`
                : 'Vehicle',
            });
          });
      });

      const upcomingRides = driverRides.filter((r) => !isPastDate(r.date, today));
      let totalSeatsBooked = 0;
      let estimatedEarnings = 0;

      upcomingRides.forEach((ride) => {
        const booked = getConfirmedBookedSeats(ride.id, allBookings);
        totalSeatsBooked += booked;
        if (typeof ride.fare === 'number') {
          estimatedEarnings += booked * ride.fare;
        }
      });

      return {
        rides: driverRides,
        bookings: allBookings,
        vehicles: driverVehicles,
        alerts: activeAlerts,
        notifications: notifs,
        ratings: allRatings,
        stats: {
          upcomingCount: upcomingRides.length,
          totalSeatsBooked,
          estimatedEarnings,
          alertCount: activeAlerts.length,
        },
      };
    }, [user?.id, today, version]);

  const unreadNotifs = notifications.filter((n) => !n.read);

  function handleMarkAllRead() {
    markAllNotificationsRead(user?.id);
    playToggleClick();
    setLocalTick((t) => t + 1);
  }

  function handleDeleteRide(rideId) {
    // Refund any confirmed bookings cleanly under driver-cancel rules first
    const confirmedOnRide = bookings.filter(
      (b) => b.rideId === rideId && b.status === 'confirmed'
    );
    confirmedOnRide.forEach((b) => {
      cancelBookingWithRefund({
        bookingId: b.id,
        actorId: user?.id,
        byDriver: true,
      });
    });

    const result = deletePostedRide(rideId, user?.id);
    if (!result) return;
    playDeleteThud();
    setLocalTick((t) => t + 1);

    const count = confirmedOnRide.length || result.affectedBookingIds?.length || 0;
    showToast({
      message:
        count > 0
          ? `Cancelled ${result.deletedRide.from} → ${result.deletedRide.to} (${count} booking${count === 1 ? '' : 's'} refunded 100% in Test Mode)`
          : `Removed ${result.deletedRide.from} → ${result.deletedRide.to}`,
      actionLabel: count === 0 ? 'Undo' : undefined,
      durationMs: 5000,
      onAction:
        count === 0
          ? () => {
              playToggleClick();
              restorePostedRide(
                result.deletedRide,
                result.index,
                result.affectedBookingIds
              );
              setLocalTick((t) => t + 1);
            }
          : undefined,
    });
  }

  function handleVerifyCode(bookingId) {
    const code = codeInputs[bookingId] || '';
    const res = verifyBookingStartCode({
      bookingId,
      driverId: user?.id,
      code,
    });
    if (!res.ok) {
      showToast({ message: res.error });
      return;
    }
    playToggleClick();
    setLocalTick((t) => t + 1);
    showToast({ message: 'Start code matched. Boarding confirmed!' });
  }

  function handleCompleteTrip(bookingId) {
    const res = completeBookingTrip({
      bookingId,
      driverId: user?.id,
    });
    if (!res.ok) {
      showToast({ message: res.error || 'Could not complete trip.' });
      return;
    }
    playToggleClick();
    setLocalTick((t) => t + 1);
    showToast({ message: 'Trip marked completed. You can now rate the passenger.' });
  }

  function handleSubmitRating(booking) {
    const res = submitTripRating({
      bookingId: booking.id,
      raterId: user?.id,
      rateeId: booking.passengerId,
      score: ratingScore,
      comment: 'Rated by driver',
    });
    if (!res.ok) {
      showToast({ message: res.error });
      return;
    }
    playToggleClick();
    setRatingTarget(null);
    setLocalTick((t) => t + 1);
    showToast({ message: `Submitted ${ratingScore}-star rating.` });
  }

  return (
    <div className="cockpit-stack">
      <section className="cluster-grid" aria-label="Driver metrics">
        <div className="cluster-tile">
          <span className="cluster-tile__label">Upcoming Rides</span>
          <strong className="cluster-tile__value tabular-nums">
            {stats.upcomingCount}
          </strong>
        </div>
        <div className="cluster-tile">
          <span className="cluster-tile__label">Seats Booked</span>
          <strong className="cluster-tile__value tabular-nums">
            {stats.totalSeatsBooked}
          </strong>
        </div>
        <div className="cluster-tile">
          <span className="cluster-tile__label">Est. Earnings</span>
          <strong className="cluster-tile__value tabular-nums">
            {formatFare(stats.estimatedEarnings)}
          </strong>
        </div>
        <div className="cluster-tile">
          <span className="cluster-tile__label">Vehicle Alerts</span>
          <strong
            className={`cluster-tile__value tabular-nums ${
              stats.alertCount > 0 ? 'cluster-tile__value--warn' : ''
            }`}
          >
            {stats.alertCount}
          </strong>
        </div>
      </section>

      {unreadNotifs.length > 0 && (
        <section className="surface-card" aria-labelledby="notifs-heading">
          <div className="section-heading section-heading--inline">
            <div>
              <h2 id="notifs-heading">Recent Notifications ({unreadNotifs.length})</h2>
              <p>Latest bookings and safety updates.</p>
            </div>
            <PillButton variant="ghost" size="sm" onClick={handleMarkAllRead}>
              Mark all read
            </PillButton>
          </div>
          <div className="alert-list">
            {unreadNotifs.slice(0, 4).map((n) => (
              <div key={n.id} className="alert-row">
                <span>
                  <strong>{n.title}:</strong> {n.body || n.message}
                </span>
                <span className="field-hint">
                  {new Date(n.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {alerts.length > 0 && (
        <section className="surface-card" aria-labelledby="alerts-heading">
          <div className="section-heading section-heading--inline">
            <div>
              <h2 id="alerts-heading">Vehicle Alerts</h2>
              <p>Items overdue or due within 30 days / 500 km.</p>
            </div>
            <Link to="/driver/maintenance" className="pill-btn pill-btn--ghost pill-btn--sm">
              Open Maintenance
            </Link>
          </div>
          <div className="alert-list">
            {alerts.map((alert, idx) => (
              <div
                key={`${alert.key}-${idx}`}
                className={`alert-row alert-row--${alert.status}`}
              >
                <span>
                  <strong>{alert.vehicleLabel}</strong> · {alert.detail}
                </span>
                <span className="badge-status badge-status--danger">
                  {alert.status === 'overdue' ? 'Overdue' : 'Due Soon'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="surface-card" aria-labelledby="driver-rides-heading">
        <div className="section-heading section-heading--inline">
          <div>
            <h2 id="driver-rides-heading">My Posted Rides</h2>
            <p>
              {vehicles.length} vehicle{vehicles.length === 1 ? '' : 's'} in Garage · Live passenger updates across tabs.
            </p>
          </div>
          <Link to="/driver/post" className="pill-btn pill-btn--primary pill-btn--sm">
            + Post Ride
          </Link>
        </div>

        {rides.length === 0 ? (
          <EmptyState
            title="No posted rides yet"
            description="Calculate a split highway fare or publish your next inter-city departure."
            actionLabel="Post a Ride"
            onAction={() => navigate('/driver/post')}
          />
        ) : (
          <div className="rides-stack">
            {rides.map((ride) => {
              const bookedSeats = getConfirmedBookedSeats(ride.id, bookings);
              const seatsLeft = getAvailableSeats(ride, bookings);
              const rideBookings = bookings.filter(
                (b) =>
                  b.rideId === ride.id &&
                  ['confirmed', 'completed'].includes(b.status)
              );
              const hasBookings = bookedSeats > 0;

              return (
                <div key={ride.id} className="driver-ride-item">
                  <RideCard
                    ride={ride}
                    availableSeats={seatsLeft}
                    bookedSeats={bookedSeats}
                    statusBadge={
                      <>
                        {ride.womenOnly && (
                          <span className="badge-status badge-status--ok">
                            Women-only
                          </span>
                        )}
                        {ride.womenReservedSeats > 0 && !ride.womenOnly && (
                          <span className="chip">
                            {ride.womenReservedSeats} women-reserved
                          </span>
                        )}
                      </>
                    }
                    warningText={
                      hasBookings
                        ? `${bookedSeats} ${bookedSeats === 1 ? 'seat is' : 'seats are'} booked. Cancelling refunds passengers 100%.`
                        : ''
                    }
                    actions={
                      <HoldToDeleteButton
                        label={hasBookings ? 'Cancel ride' : 'Hold to delete'}
                        ariaLabel={
                          hasBookings
                            ? `Hold to cancel ride ${ride.from} to ${ride.to} and refund ${bookedSeats} booked seats`
                            : `Hold to delete ride ${ride.from} to ${ride.to}`
                        }
                        onHoldTick={(step) => playHoldTick(step)}
                        onDelete={() => handleDeleteRide(ride.id)}
                      />
                    }
                  />

                  {rideBookings.length > 0 && (
                    <div className="driver-passengers-panel">
                      {rideBookings.map((bk) => {
                        const alreadyRated = ratings.some(
                          (r) =>
                            r.bookingId === bk.id && r.raterId === user?.id
                        );
                        return (
                          <div key={bk.id} className="driver-passenger-row">
                            <div className="driver-passenger-row__head">
                              <div>
                                <strong>{bk.passengerName}</strong>{' '}
                                <span className="chip tabular-nums">
                                  {bk.seats} {bk.seats === 1 ? 'seat' : 'seats'}
                                </span>
                                {bk.companions?.length > 0 && (
                                  <span className="field-hint" style={{ marginLeft: '8px' }}>
                                    Companions:{' '}
                                    {bk.companions
                                      .map((c) => c?.gender || c)
                                      .join(', ')}
                                  </span>
                                )}
                              </div>

                              <div className="driver-passenger-row__tools">
                                <PillButton
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setOpenChatId((id) =>
                                      id === bk.id ? null : bk.id
                                    )
                                  }
                                >
                                  {openChatId === bk.id ? 'Hide Chat' : 'Chat'}
                                </PillButton>
                                <PillButton
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setOpenReportId((id) =>
                                      id === bk.id ? null : bk.id
                                    )
                                  }
                                >
                                  Safety
                                </PillButton>
                              </div>
                            </div>

                            {bk.status === 'confirmed' && !bk.completedAt && !bk.rideStartedAt && (
                              <div className="start-code-verify">
                                <label className="sr-only" htmlFor={`code-${bk.id}`}>
                                  4-digit Ride Start Code from {bk.passengerName}
                                </label>
                                <input
                                  id={`code-${bk.id}`}
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={4}
                                  placeholder="4-digit Start Code"
                                  className="field-input start-code-verify__input"
                                  value={codeInputs[bk.id] || ''}
                                  onChange={(e) =>
                                    setCodeInputs((prev) => ({
                                      ...prev,
                                      [bk.id]: e.target.value,
                                    }))
                                  }
                                />
                                <PillButton
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleVerifyCode(bk.id)}
                                >
                                  Verify Boarding
                                </PillButton>
                              </div>
                            )}

                            {bk.status === 'confirmed' && !bk.completedAt && bk.rideStartedAt && (
                              <div className="start-code-verify">
                                <span className="badge-status badge-status--ok">
                                  Start code verified ✓
                                </span>
                                <PillButton
                                  variant="primary"
                                  size="sm"
                                  onClick={() => handleCompleteTrip(bk.id)}
                                >
                                  Mark Trip Completed
                                </PillButton>
                              </div>
                            )}

                            {Boolean(bk.completedAt) && (
                              <div className="start-code-verify">
                                <span className="badge-status badge-status--ok">
                                  Completed
                                </span>
                                {!alreadyRated ? (
                                  ratingTarget === bk.id ? (
                                    <div className="inline-rating-box">
                                      <select
                                        aria-label="Passenger rating stars"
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
                                        onClick={() => handleSubmitRating(bk)}
                                      >
                                        Save Rating
                                      </PillButton>
                                    </div>
                                  ) : (
                                    <PillButton
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setRatingTarget(bk.id)}
                                    >
                                      Rate Passenger
                                    </PillButton>
                                  )
                                ) : (
                                  <span className="field-hint">Passenger rated ✓</span>
                                )}
                              </div>
                            )}

                            {openChatId === bk.id && (
                              <TripChat
                                rideId={ride.id}
                                bookingId={bk.id}
                                currentUser={user}
                                isConfirmed
                              />
                            )}

                            {openReportId === bk.id && (
                              <ReportBlockPanel
                                reporterId={user?.id}
                                targetUserId={bk.passengerId}
                                targetName={bk.passengerName}
                                rideId={ride.id}
                                onDone={() => {
                                  setOpenReportId(null);
                                  setLocalTick((t) => t + 1);
                                }}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
