import { useEffect, useRef, useState } from 'react';
import {
  createTripShareLink,
  getTripShares,
  revokeTripShare,
  updateTripShareLocation,
} from '../../utils/rideStorage';
import { playToggleClick } from '../../utils/sfx';
import PillButton from '../../components/ui/PillButton';

export default function TripShareControl({ bookingId, passengerId }) {
  const [consent, setConsent] = useState(false);
  const [share, setShare] = useState(() => {
    const nowISO = new Date().toISOString();
    return (
      getTripShares().find(
        (s) =>
          s.bookingId === bookingId &&
          s.passengerId === passengerId &&
          !s.revokedAt &&
          s.expiresAt > nowISO
      ) || null
    );
  });
  const [copied, setCopied] = useState(false);
  const watchIdRef = useRef(null);

  useEffect(() => {
    if (!share || share.revokedAt) return undefined;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return undefined;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        updateTripShareLocation(
          share.token,
          Number(pos.coords.latitude.toFixed(5)),
          Number(pos.coords.longitude.toFixed(5))
        );
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 15000 }
    );

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [share]);

  function handleStartShare() {
    if (!consent) return;
    playToggleClick();
    const created = createTripShareLink({ bookingId, passengerId });
    setShare(created);
  }

  function handleRevoke() {
    if (!share) return;
    playToggleClick();
    revokeTripShare(share.token, passengerId);
    setShare(null);
    setConsent(false);
  }

  const shareUrl = share
    ? `${window.location.origin}/trip-share/${share.token}`
    : '';

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="safety-subcard">
      <strong>Share My Trip</strong>

      {!share ? (
        <>
          <label className="checkbox-row" style={{ marginBottom: '8px' }}>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              I consent to create an expiring (4h) trip link sharing my live
              browser location. Tracking stops if I close this tab or revoke.
            </span>
          </label>
          <PillButton
            variant="ghost"
            size="sm"
            disabled={!consent}
            onClick={handleStartShare}
          >
            Create Share Link
          </PillButton>
        </>
      ) : (
        <div className="share-active">
          <p className="field-hint">
            Active until {new Date(share.expiresAt).toLocaleTimeString('en-IN')}.
            Live updates stop if you close this tab.
          </p>
          <code className="share-url">{shareUrl}</code>
          <div className="actions-row">
            <PillButton variant="ghost" size="sm" onClick={handleCopy}>
              {copied ? 'Link Copied ✓' : 'Copy Link'}
            </PillButton>
            <PillButton variant="danger" size="sm" onClick={handleRevoke}>
              Revoke Link
            </PillButton>
          </div>
        </div>
      )}
    </div>
  );
}
