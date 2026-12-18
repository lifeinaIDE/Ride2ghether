import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import AppFooter from '../../components/AppFooter';
import AppHeader from '../../components/AppHeader';
import HighwayRouteSvg from '../../components/graphics/HighwayRouteSvg';
import VehicleSvg from '../../components/graphics/VehicleSvg';
import PillButton from '../../components/ui/PillButton';

export default function WelcomePage() {
  const { isLoggedIn, role, user } = useAuth();
  const { setWorkspace } = useTheme();

  useEffect(() => {
    setWorkspace('public');
  }, [setWorkspace]);

  const homeHref = role === 'driver' ? '/driver/dashboard' : '/passenger/search';

  return (
    <div className="page-shell">
      <AppHeader showAuthActions={false} />

      <main id="main-content" className="container welcome-main">
        <section className="welcome-hero" aria-labelledby="welcome-title">
          <HighwayRouteSvg
            fromCity="Delhi"
            toCity="Mumbai"
            vehicle="Sedan"
            mode="loop"
          />

          <div className="welcome-copy">
            <h2 id="welcome-title">Two ways to share the Indian highway</h2>
            <p>
              Step into the Driver cockpit to manage your vehicle and trips, or
              enter the Passenger lounge to find a comfortable seat.
            </p>
          </div>

          {isLoggedIn && (
            <div className="session-banner" role="status">
              <span>
                Signed in on this tab as <strong>{user?.name}</strong> ({role})
              </span>
              <Link to={homeHref} className="pill-btn pill-btn--primary pill-btn--sm">
                Open {role === 'driver' ? 'Cockpit' : 'Lounge'}
              </Link>
            </div>
          )}

          <div className="door-grid">
            <article className="door-card door-card--driver">
              <div className="door-card__top">
                <span className="door-badge">Driver Cockpit</span>
                <VehicleSvg vehicle="SUV" width={82} height={44} />
              </div>
              <h3>Drive &amp; Share Costs</h3>
              <p>
                Log mileage, track service &amp; PUC reminders, calculate split
                highway fares, and publish open seats.
              </p>
              <div className="door-card__actions">
                <Link to="/driver/login" className="pill-btn pill-btn--primary">
                  Drive — Log In
                </Link>
                <Link to="/driver/signup" className="pill-btn pill-btn--ghost">
                  Create Driver Account
                </Link>
              </div>
            </article>

            <article className="door-card door-card--passenger">
              <div className="door-card__top">
                <span className="door-badge door-badge--accent">
                  Passenger Lounge
                </span>
                <VehicleSvg vehicle="Sedan" width={82} height={44} />
              </div>
              <h3>Ride in Comfort</h3>
              <p>
                Filter cabs by comfort, departure window, and fare, compare up to
                3 options side by side, and manage trips.
              </p>
              <div className="door-card__actions">
                <Link to="/passenger/login" className="pill-btn pill-btn--secondary">
                  Ride — Log In
                </Link>
                <Link to="/passenger/signup" className="pill-btn pill-btn--ghost">
                  Create Passenger Account
                </Link>
              </div>
            </article>
          </div>
        </section>
      </main>

      <AppFooter showReset={false} />
    </div>
  );
}
