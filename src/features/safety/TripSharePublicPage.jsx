import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getBookings, getTripShareByToken } from '../../utils/rideStorage';
import { useStorageSync } from '../../utils/useStorageSync';
import AppFooter from '../../components/AppFooter';
import AppHeader from '../../components/AppHeader';
import EmptyState from '../../components/ui/EmptyState';

export default function TripSharePublicPage() {
  const { token } = useParams();
  const syncTick = useStorageSync();
  const [share, setShare] = useState(() => getTripShareByToken(token));

  useEffect(() => {
    setShare(getTripShareByToken(token));
  }, [token, syncTick]);

  const nowISO = new Date().toISOString();
  const isValid =
    share && !share.revokedAt && share.expiresAt && share.expiresAt > nowISO;
  const booking = isValid
    ? getBookings().find((b) => b.id === share.bookingId)
    : null;

  return (
    <div className="page-shell">
      <AppHeader showAuthActions={false} />

      <main id="main-content" className="container narrow-main">
        {!isValid || !booking ? (
          <EmptyState
            title="Trip share link expired or revoked"
            description="The passenger stopped sharing this trip or the 4-hour link expired."
            actionLabel="Go to Home"
            onAction={() => {
              window.location.href = '/';
            }}
          />
        ) : (
          <section className="surface-card surface-card--wide">
            <div className="section-heading">
              <span className="badge-status badge-status--ok">Live Trip Share</span>
              <h2 style={{ marginTop: '8px' }}>
                {booking.rideSnapshot.from} → {booking.rideSnapshot.to}
              </h2>
              <p>
                Shared by <strong>{booking.passengerName}</strong>
              </p>
            </div>

            <dl className="detail-list">
              <div className="detail-row">
                <dt className="detail-label">Driver</dt>
                <dd className="detail-value">{booking.rideSnapshot.driverName}</dd>
              </div>
              <div className="detail-row">
                <dt className="detail-label">Vehicle &amp; Plate</dt>
                <dd className="detail-value">
                  {booking.rideSnapshot.vehicleModel || booking.rideSnapshot.vehicle}{' '}
                  ({booking.rideSnapshot.registration || 'Not specified'})
                </dd>
              </div>
              <div className="detail-row">
                <dt className="detail-label">Last Location Ping</dt>
                <dd className="detail-value tabular-nums">
                  {share.lastLat !== null && share.lastLng !== null
                    ? `${share.lastLat}, ${share.lastLng}`
                    : 'Waiting for browser location permission'}
                </dd>
              </div>
              <div className="detail-row">
                <dt className="detail-label">Expires At</dt>
                <dd className="detail-value tabular-nums">
                  {new Date(share.expiresAt).toLocaleString('en-IN')}
                </dd>
              </div>
            </dl>

            <Link to="/" className="pill-btn pill-btn--ghost pill-btn--full">
              Back to RideTogether India
            </Link>
          </section>
        )}
      </main>

      <AppFooter showReset={false} />
    </div>
  );
}
