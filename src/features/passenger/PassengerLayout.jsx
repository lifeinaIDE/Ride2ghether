import { useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { getLocalTodayISO, isPastDate } from '../../utils/rideLogic';
import { getPassengerBookings } from '../../utils/rideStorage';
import { useStorageSync } from '../../utils/useStorageSync';
import AppFooter from '../../components/AppFooter';
import PillButton from '../../components/ui/PillButton';
import ToggleSwitch from '../../components/ui/ToggleSwitch';

export default function PassengerLayout() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme, soundEnabled, toggleSound, setWorkspace } =
    useTheme();
  const navigate = useNavigate();
  useStorageSync();

  useEffect(() => {
    setWorkspace('passenger');
  }, [setWorkspace]);

  const today = getLocalTodayISO();
  const upcomingCount = getPassengerBookings(user?.id).filter(
    (b) => b.status === 'confirmed' && !isPastDate(b.rideSnapshot?.date, today)
  ).length;

  function handleLogout() {
    logout();
    navigate('/passenger/login');
  }

  return (
    <div className="page-shell workspace-lounge">
      <header className="app-header">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        <div className="app-header__inner">
          <Link to="/passenger/search" className="brand-mark">
            <span className="brand-badge" aria-hidden="true">
              NH
            </span>
            <div className="brand-text">
              <h1 translate="no">RideTogether Lounge</h1>
              <p>Passenger · {user?.name}</p>
            </div>
          </Link>

          <div className="header-controls">
            <nav className="primary-nav" aria-label="Passenger navigation">
              <NavLink
                to="/passenger/search"
                className={({ isActive }) =>
                  `nav-pill ${isActive ? 'is-active' : ''}`
                }
              >
                Search
              </NavLink>
              <NavLink
                to="/passenger/results"
                className={({ isActive }) =>
                  `nav-pill ${isActive ? 'is-active' : ''}`
                }
              >
                Choose Cab
              </NavLink>
              <NavLink
                to="/passenger/my-trips"
                className={({ isActive }) =>
                  `nav-pill ${isActive ? 'is-active' : ''}`
                }
              >
                <span>My Trips</span>
                {upcomingCount > 0 && (
                  <span className="nav-pill__count tabular-nums">
                    {upcomingCount}
                  </span>
                )}
              </NavLink>
              <NavLink
                to="/passenger/payments"
                className={({ isActive }) =>
                  `nav-pill ${isActive ? 'is-active' : ''}`
                }
              >
                Receipts
              </NavLink>
              <NavLink
                to="/account/privacy"
                className={({ isActive }) =>
                  `nav-pill ${isActive ? 'is-active' : ''}`
                }
              >
                Account
              </NavLink>
            </nav>

            <ToggleSwitch
              checked={isDark}
              onChange={toggleTheme}
              label={isDark ? 'Dark' : 'Light'}
              ariaLabel="Toggle dark mode"
            />
            <ToggleSwitch
              checked={soundEnabled}
              onChange={toggleSound}
              label={soundEnabled ? 'Sound' : 'Muted'}
              ariaLabel="Toggle sound effects"
            />
            <PillButton variant="ghost" size="sm" onClick={handleLogout}>
              Logout
            </PillButton>
          </div>
        </div>
      </header>

      <main id="main-content" className="container lounge-main">
        <Outlet />
      </main>

      <AppFooter />
    </div>
  );
}
