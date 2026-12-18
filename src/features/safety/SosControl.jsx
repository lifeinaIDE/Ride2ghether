import { useState } from 'react';
import { playDeleteThud, playHoldTick, playToggleClick } from '../../utils/sfx';
import HoldToDeleteButton from '../../components/ui/HoldToDeleteButton';
import PillButton from '../../components/ui/PillButton';

export default function SosControl({ ride, passengerName }) {
  const [activated, setActivated] = useState(false);
  const [coords, setCoords] = useState(null);
  const [copied, setCopied] = useState(false);

  function handleActivate() {
    playDeleteThud();
    setActivated(true);
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: pos.coords.latitude.toFixed(5),
            lng: pos.coords.longitude.toFixed(5),
          });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  }

  const locationText = coords
    ? `Location: https://maps.google.com/?q=${coords.lat},${coords.lng}`
    : 'Location: unavailable (enable browser location if needed)';

  const emergencyMessage = `SOS Alert from ${passengerName || 'RideTogether Passenger'}: Travelling ${ride.from} to ${ride.to} on ${ride.date}. Vehicle: ${ride.vehicleModel || ride.vehicle} (${ride.registration || 'plate not listed'}). Driver: ${ride.driverName}. ${locationText}`;

  async function handleCopy() {
    playToggleClick();
    try {
      await navigator.clipboard.writeText(emergencyMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="sos-box">
      {!activated ? (
        <div className="sos-box__idle">
          <div>
            <strong>Emergency SOS</strong>
            <p className="field-hint">
              Hold for 1.2s to open 112 / 181 call links &amp; message.
            </p>
          </div>
          <HoldToDeleteButton
            label="Hold for SOS"
            holdingLabel="Activating SOS…"
            ariaLabel="Hold for 1.2 seconds to activate emergency SOS options"
            onHoldTick={(step) => playHoldTick(step)}
            onDelete={handleActivate}
          />
        </div>
      ) : (
        <div className="sos-box__active" role="region" aria-label="Emergency SOS actions">
          <div className="sos-box__head">
            <strong>Emergency Actions Ready</strong>
            <PillButton variant="ghost" size="sm" onClick={() => setActivated(false)}>
              Close
            </PillButton>
          </div>

          <p className="sos-disclaimer">
            Important: A web browser cannot silently place calls or send SMS in the
            background, and no dispatch center is monitoring this demo. Tap a
            button below to dial or send directly from your device.
          </p>

          <div className="actions-row" style={{ flexWrap: 'wrap' }}>
            <a href="tel:112" className="pill-btn pill-btn--danger">
              Call 112 (Emergency)
            </a>
            <a href="tel:181" className="pill-btn pill-btn--secondary">
              Call 181 (Women Helpline)
            </a>
            <a
              href={`sms:?body=${encodeURIComponent(emergencyMessage)}`}
              className="pill-btn pill-btn--ghost"
            >
              Open SMS for Trusted Contact
            </a>
            <PillButton variant="ghost" size="sm" onClick={handleCopy}>
              {copied ? 'Copied Alert Text ✓' : 'Copy Alert Message'}
            </PillButton>
          </div>
        </div>
      )}
    </div>
  );
}
