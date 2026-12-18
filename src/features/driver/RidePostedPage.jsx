import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getLastRide } from '../../utils/rideStorage';
import HighwayRouteSvg from '../../components/graphics/HighwayRouteSvg';
import EmptyState from '../../components/ui/EmptyState';
import PillButton from '../../components/ui/PillButton';
import RideSummaryList from '../../components/ui/RideSummaryList';

export default function RidePostedPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const ride = getLastRide(user?.id);

  return (
    <div className="narrow-main">
      {ride ? (
        <section
          className="surface-card surface-card--wide"
          aria-labelledby="posted-title"
        >
          <HighwayRouteSvg
            fromCity={ride.from}
            toCity={ride.to}
            vehicle={ride.vehicle}
            mode="drive-in"
          />

          <div className="confirm-header">
            <svg
              className="checkmark-svg"
              width="48"
              height="48"
              viewBox="0 0 48 48"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="24"
                cy="24"
                r="21"
                stroke="var(--primary)"
                strokeWidth="3"
              />
              <path
                className="checkmark-path"
                d="M14 25l7 7 13-14"
                stroke="var(--primary)"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <h2 id="posted-title">Ride Published</h2>
            <p>Passengers in the lounge can now search and book seats on this trip.</p>
          </div>

          <RideSummaryList ride={ride} />

          <div className="actions-row">
            <PillButton
              variant="ghost"
              onClick={() => navigate('/driver/dashboard')}
            >
              Go to Cockpit
            </PillButton>
            <PillButton variant="primary" onClick={() => navigate('/driver/post')}>
              Post Another Ride
            </PillButton>
          </div>
        </section>
      ) : (
        <EmptyState
          title="No recently posted ride"
          description="Publish a trip from Post Ride to see your confirmation summary."
          actionLabel="Post a Ride"
          onAction={() => navigate('/driver/post')}
        />
      )}
    </div>
  );
}
