import { Component, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { resetAllAppData } from './utils/rideStorage';
import AdminDashboardPage from './features/admin/AdminDashboardPage';
import AccountPrivacyPage from './features/auth/AccountPrivacyPage';
import AuthPage from './features/auth/AuthPage';
import NotFoundPage from './features/auth/NotFoundPage';
import RoleRoute from './features/auth/RoleRoute';
import WelcomePage from './features/auth/WelcomePage';
import DriverDashboardPage from './features/driver/DriverDashboardPage';
import DriverEarningsPage from './features/driver/DriverEarningsPage';
import DriverLayout from './features/driver/DriverLayout';
import FareCalculatorPage from './features/driver/FareCalculatorPage';
import GaragePage from './features/driver/GaragePage';
import MaintenancePage from './features/driver/MaintenancePage';
import MileagePage from './features/driver/MileagePage';
import PostRidePage from './features/driver/PostRidePage';
import RidePostedPage from './features/driver/RidePostedPage';
import MyTripsPage from './features/passenger/MyTripsPage';
import PassengerLayout from './features/passenger/PassengerLayout';
import PassengerPaymentsPage from './features/passenger/PassengerPaymentsPage';
import ResultsPage from './features/passenger/ResultsPage';
import RideDetailsPage from './features/passenger/RideDetailsPage';
import SearchPage from './features/passenger/SearchPage';
import LandingPage from './features/public/LandingPage';
import LegalPages from './features/public/LegalPages';
import TripSharePublicPage from './features/safety/TripSharePublicPage';

const ROUTE_TITLES = {
  '/': 'RideTogether India | Inter-City Cost-Sharing Carpool',
  '/welcome': 'Drive or Ride | RideTogether India',
  '/driver/login': 'Driver Login | RideTogether Cockpit',
  '/driver/signup': 'Driver Signup | RideTogether Cockpit',
  '/passenger/login': 'Passenger Login | RideTogether Lounge',
  '/passenger/signup': 'Passenger Signup | RideTogether Lounge',
  '/admin/login': 'Admin Login | RideTogether Moderation',
  '/admin': 'Admin Console | RideTogether Moderation',
  '/account/privacy': 'Account & Privacy | RideTogether India',
  '/driver/dashboard': 'Cockpit | RideTogether Driver',
  '/driver/garage': 'Garage | RideTogether Driver',
  '/driver/mileage': 'Mileage Log | RideTogether Driver',
  '/driver/maintenance': 'Maintenance | RideTogether Driver',
  '/driver/fare': 'Fare Calculator | RideTogether Driver',
  '/driver/post': 'Post Ride | RideTogether Driver',
  '/driver/ride-posted': 'Ride Published | RideTogether Driver',
  '/driver/earnings': 'Earnings Ledger | RideTogether Driver',
  '/passenger/search': 'Search Cabs | RideTogether Lounge',
  '/passenger/results': 'Choose Your Cab | RideTogether Lounge',
  '/passenger/ride-details': 'Cab Details | RideTogether Lounge',
  '/passenger/my-trips': 'My Trips | RideTogether Lounge',
  '/passenger/payments': 'Payment Receipts | RideTogether Lounge',
  '/legal/privacy': 'Privacy Policy (Draft) | RideTogether India',
  '/legal/terms': 'Terms of Service (Draft) | RideTogether India',
  '/legal/refund': 'Refund Policy (Draft) | RideTogether India',
  '/legal/safety': 'Safety Guidelines (Draft) | RideTogether India',
};

function RouteEffects() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname.startsWith('/trip-share/')) {
      document.title = 'Live Trip Share | RideTogether India';
    } else {
      document.title =
        ROUTE_TITLES[pathname] || 'Page Not Found | RideTogether India';
    }
  }, [pathname]);

  return null;
}

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <main className="container narrow-container" style={{ paddingBlock: '2rem' }}>
          <section className="surface-card">
            <h2>Something went wrong</h2>
            <p className="field-hint" style={{ marginTop: '8px' }}>
              {this.state.error?.message || 'An unexpected rendering error occurred.'}
            </p>
            <div className="confirm-panel__actions" style={{ marginTop: '16px' }}>
              <button
                type="button"
                className="pill-btn pill-btn--primary"
                onClick={() => window.location.reload()}
              >
                Reload Page
              </button>
              <button
                type="button"
                className="pill-btn pill-btn--danger"
                onClick={() => {
                  resetAllAppData();
                  window.location.href = '/';
                }}
              >
                Reset Local Demo Data
              </button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <RouteEffects />
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/welcome" element={<WelcomePage />} />
              <Route path="/login" element={<Navigate to="/" replace />} />

              <Route path="/legal" element={<Navigate to="/legal/privacy" replace />} />
              <Route path="/legal/:doc" element={<LegalPages />} />
              <Route path="/trip-share/:token" element={<TripSharePublicPage />} />

              <Route
                path="/driver/login"
                element={<AuthPage role="driver" mode="login" />}
              />
              <Route
                path="/driver/signup"
                element={<AuthPage role="driver" mode="signup" />}
              />
              <Route
                path="/passenger/login"
                element={<AuthPage role="passenger" mode="login" />}
              />
              <Route
                path="/passenger/signup"
                element={<AuthPage role="passenger" mode="signup" />}
              />
              <Route
                path="/admin/login"
                element={<AuthPage role="admin" mode="login" />}
              />

              <Route
                path="/admin"
                element={
                  <RoleRoute requiredRole="admin">
                    <AdminDashboardPage />
                  </RoleRoute>
                }
              />

              <Route
                path="/account/privacy"
                element={
                  <RoleRoute>
                    <AccountPrivacyPage />
                  </RoleRoute>
                }
              />

              <Route
                path="/driver"
                element={
                  <RoleRoute requiredRole="driver">
                    <DriverLayout />
                  </RoleRoute>
                }
              >
                <Route index element={<Navigate to="/driver/dashboard" replace />} />
                <Route path="dashboard" element={<DriverDashboardPage />} />
                <Route path="garage" element={<GaragePage />} />
                <Route path="mileage" element={<MileagePage />} />
                <Route path="maintenance" element={<MaintenancePage />} />
                <Route path="fare" element={<FareCalculatorPage />} />
                <Route path="post" element={<PostRidePage />} />
                <Route path="ride-posted" element={<RidePostedPage />} />
                <Route path="earnings" element={<DriverEarningsPage />} />
              </Route>

              <Route
                path="/passenger"
                element={
                  <RoleRoute requiredRole="passenger">
                    <PassengerLayout />
                  </RoleRoute>
                }
              >
                <Route index element={<Navigate to="/passenger/search" replace />} />
                <Route path="search" element={<SearchPage />} />
                <Route path="results" element={<ResultsPage />} />
                <Route path="ride-details" element={<RideDetailsPage />} />
                <Route path="my-trips" element={<MyTripsPage />} />
                <Route path="payments" element={<PassengerPaymentsPage />} />
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
    </AppErrorBoundary>
  );
}
