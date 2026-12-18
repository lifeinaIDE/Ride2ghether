import { formatRideDate } from '../../utils/rideStorage';
import { formatFare } from './RideCard';

export default function RideSummaryList({ rows: customRows = null, ride = null, availableSeats }) {
  let rows = Array.isArray(customRows) ? customRows : null;

  if (!rows) {
    if (!ride) return null;
    const seatsLeft =
      typeof availableSeats === 'number' ? availableSeats : ride.seats;

    rows = [
      { label: 'Driver', value: ride.driverName || 'RideTogether Driver' },
      { label: 'Vehicle', value: ride.vehicle },
      { label: 'From', value: ride.from },
      { label: 'To', value: ride.to },
      { label: 'Date', value: formatRideDate(ride.date) },
      {
        label: 'Departure Time',
        value: ride.departureTime || 'Not specified',
        numeric: true,
      },
      { label: 'Pickup Point', value: ride.pickupPoint || 'Not specified' },
      { label: 'Fare per Seat', value: formatFare(ride.fare), numeric: true },
      {
        label: typeof availableSeats === 'number' ? 'Seats Left' : 'Seats Available',
        value: seatsLeft,
        numeric: true,
      },
    ];
  }

  return (
    <dl className="detail-list">
      {rows.map(({ label, value, numeric }) => (
        <div className="detail-row" key={label}>
          <dt className="detail-label">{label}</dt>
          <dd className={`detail-value ${numeric ? 'tabular-nums' : ''}`.trim()}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
