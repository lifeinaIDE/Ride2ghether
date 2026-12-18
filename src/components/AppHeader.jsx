import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getLocalTodayISO, isPastDate } from '../utils/rideLogic';
import { getBookings } from '../utils/rideStorage';
import PillButton from './ui/PillButton';
import ToggleSwitch from './ui/ToggleSwitch';

export default function AppHeader({ subNav = null, showAuthActions = true }) {
  const { role, logout } = useAuth();
  const { isDark, toggleTheme, soundEnabled, toggleSound } = useTheme();
  const navigate = useNavigate();

  const today = getLocalTodayISO();
  const upcomingCount = showAuthActions
    ? getBookings().filter(
        (b) => b.status === 'confirmed' && !isPastDate(b.rideSnapshot.date, today)
      ).length
    : 0;

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="app-header">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="app-header__inner">
        <Link to="/" className="brand-mark">
          <span className="brand-badge" aria-hidden="true">
            NH
          </span>
          <div className="brand-text">
            <h1 translate="no">RideTogether India</h1>
            <p>Inter-city car &amp; bike pooling</p>
          </div>
        </Link>

        <div className="header-controls">
          {showAuthActions && (
            <nav className="primary-nav" aria-label="Primary navigation">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `nav-pill ${isActive ? 'is-active' : ''}`
                }
              >
                {role === 'driver' ? 'Post' : 'Search'}
              </NavLink>
              <NavLink
                to="/my-trips"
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
            </nav>
          )}

          <ToggleSwitch
            checked={isDark}
            onChange={toggleTheme}
            label={isDark ? 'Dark' : 'Light'}
            ariaLabel="Toggle dark mode"
            icon={
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {isDark ? (
                  <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
                ) : (
                  <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                  </>
                )}
              </svg>
            }
          />

          <ToggleSwitch
            checked={soundEnabled}
            onChange={toggleSound}
            label={soundEnabled ? 'Sound' : 'Muted'}
            ariaLabel="Toggle sound effects"
            icon={
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                {soundEnabled ? (
                  <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
                ) : (
                  <path d="M22 9l-6 6M16 9l6 6" />
                )}
              </svg>
            }
          />

          {showAuthActions && (
            <PillButton variant="ghost" size="sm" onClick={handleLogout}>
              Logout
            </PillButton>
          )}
        </div>
      </div>

      {subNav && <div className="app-header__subnav">{subNav}</div>}
    </header>
  );
}
