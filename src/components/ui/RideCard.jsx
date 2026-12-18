import { formatRideDate } from '../../utils/rideStorage';
import VehicleSvg from '../graphics/VehicleSvg';

export function formatFare(fare) {
  if (typeof fare !== 'number' || !Number.isFinite(fare)) {
    return 'Not specified';
  }
  return `₹${new Intl.NumberFormat('en-IN').format(fare)}`;
}

export default function RideCard({
  ride,
  availableSeats,
  seatsLabel = '',
  bookedSeats = 0,
  isAlreadyBooked = false,
  statusBadge = null,
  warningText = '',
  actions,
}) {
  const seatsToShow =
    typeof availableSeats === 'number'
      ? availableSeats
      : Number(ride.seats) || 1;
  const resolvedSeatsLabel =
    seatsLabel || `${seatsToShow} ${seatsToShow === 1 ? 'seat left' : 'seats left'}`;
  const departureLabel = ride.departureTime || 'Not specified';
  const pickupLabel = ride.pickupPoint || 'Not specified';
  const fareLabel = formatFare(ride.fare);

  return (
    <article className="ride-card">
      <div className="ride-card__main">
        <div className="ride-card__icon-wrap">
          <VehicleSvg vehicle={ride.vehicle} width={44} height={26} />
        </div>

        <div className="ride-card__info">
          <div className="ride-card__top">
            <span className="ride-card__route">
              {ride.from} → {ride.to}
            </span>
            {ride.source === 'driver' && (
              <span className="badge-driver">Driver Posted</span>
            )}
            {isAlreadyBooked && (
              <span className="badge-booked">Already Booked</span>
            )}
            {statusBadge}
          </div>

          <div className="ride-card__meta">
            <span>{ride.vehicle}</span>
            <span aria-hidden="true">•</span>
            <span>{formatRideDate(ride.date)}</span>
            <span aria-hidden="true">•</span>
            <span className="tabular-nums">Time: {departureLabel}</span>
          </div>

          <div className="ride-card__meta ride-card__meta--secondary">
            <span>Pickup: {pickupLabel}</span>
            <span aria-hidden="true">•</span>
            <span className="tabular-nums">Fare: {fareLabel}</span>
          </div>

          <div className="ride-card__chips">
            <span className="chip">{resolvedSeatsLabel}</span>
            {bookedSeats > 0 && (
              <span className="chip chip--accent">
                {bookedSeats} booked
              </span>
            )}
          </div>

          {warningText && (
            <p className="ride-card__warning" role="note">
              {warningText}
            </p>
          )}
        </div>
      </div>

      {actions && <div className="ride-card__actions">{actions}</div>}
    </article>
  );
}
