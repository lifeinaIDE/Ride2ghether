import { useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { getUserNotifications } from '../../utils/rideStorage';
import { useStorageSync } from '../../utils/useStorageSync';
import AppFooter from '../../components/AppFooter';
import PillButton from '../../components/ui/PillButton';
import ToggleSwitch from '../../components/ui/ToggleSwitch';

const DRIVER_NAV = [
  { to: '/driver/dashboard', label: 'Cockpit' },
  { to: '/driver/garage', label: 'Garage' },
  { to: '/driver/mileage', label: 'Mileage' },
  { to: '/driver/maintenance', label: 'Maintenance' },
  { to: '/driver/fare', label: 'Fare Calc' },
  { to: '/driver/post', label: 'Post Ride' },
  { to: '/driver/earnings', label: 'Earnings' },
  { to: '/account/privacy', label: 'Account' },
];

export default function DriverLayout() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme, soundEnabled, toggleSound, setWorkspace } =
    useTheme();
  const navigate = useNavigate();
  useStorageSync();
  const unreadCount = getUserNotifications(user?.id).filter((n) => !n.read).length;

  useEffect(() => {
    setWorkspace('driver');
  }, [setWorkspace]);

  function handleLogout() {
    logout();
    navigate('/driver/login');
  }

  return (
    <div className="page-shell workspace-cockpit">
      <header className="app-header app-header--cockpit">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        <div className="app-header__inner">
          <Link to="/driver/dashboard" className="brand-mark">
            <span className="brand-badge" aria-hidden="true">
              NH
            </span>
            <div className="brand-text">
              <h1 translate="no">RideTogether Cockpit</h1>
              <p>Driver · {user?.name}</p>
            </div>
          </Link>

          <div className="header-controls">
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

        <nav className="cockpit-nav" aria-label="Driver cockpit navigation">
          {DRIVER_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `nav-pill ${isActive ? 'is-active' : ''}`
              }
            >
              {item.label}
              {item.to === '/driver/dashboard' && unreadCount > 0 && (
                <span className="nav-pill__count tabular-nums">{unreadCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </header>

      <main id="main-content" className="container cockpit-main">
        <Outlet />
      </main>

      <AppFooter />
    </div>
  );
}
