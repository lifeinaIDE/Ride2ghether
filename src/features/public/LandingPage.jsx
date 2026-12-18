import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { CITIES, getEstimatedRoadDistanceKm } from '../../utils/rideLogic';
import { playToggleClick } from '../../utils/sfx';
import AppFooter from '../../components/AppFooter';
import HighwayRouteSvg from '../../components/graphics/HighwayRouteSvg';
import PillButton from '../../components/ui/PillButton';
import ToggleSwitch from '../../components/ui/ToggleSwitch';

const FAQS = [
  {
    q: 'Why are fares capped per seat?',
    a: 'RideTogether India enforces cost-sharing only: drivers split estimated fuel and highway tolls across everyone in the vehicle (passengers + driver) so drivers recover costs without running an unlicensed commercial taxi.',
  },
  {
    q: 'How are payments handled right now?',
    a: 'Payments run in Simulated UPI Test Mode with ₹0 real charge and ₹0 platform fee by default. Seats lock for 10 minutes during checkout and receipts/refunds follow our published cancellation tiers.',
  },
  {
    q: 'How do Women-Only rides and Women-Reserved seats work?',
    a: 'Women drivers can mark an entire ride Women-Only, or reserve seats exclusively for women on mixed rides. Companion genders must also be declared at checkout and are enforced on booking creation.',
  },
  {
    q: 'Does RideTogether collect Aadhaar or monitor SOS calls 24/7?',
    a: 'No. We never collect or store Aadhaar numbers. Pressing Hold-for-SOS opens your device phone dialer for 112 or 181 and copies your trip + GPS details cleanly — a browser cannot silently place calls or text contacts.',
  },
];

export default function LandingPage() {
  const { isLoggedIn, role } = useAuth();
  const { isDark, toggleTheme, soundEnabled, toggleSound, setWorkspace } =
    useTheme();
  const navigate = useNavigate();
  const [cityIdx, setCityIdx] = useState(0);

  useEffect(() => {
    setWorkspace('public');
  }, [setWorkspace]);

  const fromCity = CITIES[cityIdx % CITIES.length];
  const toCity = CITIES[(cityIdx + 1) % CITIES.length];
  const sampleDistance = getEstimatedRoadDistanceKm(fromCity, toCity) || 1400;

  function goToDoor(path) {
    playToggleClick();
    navigate(path);
  }

  return (
    <div className="page-shell workspace-public">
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
              <p>Inter-City Cost-Sharing Carpool · Academic SaaS</p>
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
            <Link to="/admin/login" className="pill-btn pill-btn--ghost pill-btn--sm">
              Admin
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="container landing-main">
        <section className="landing-hero surface-card">
          <HighwayRouteSvg
            fromCity={fromCity}
            toCity={toCity}
            vehicle={cityIdx % 2 === 0 ? 'Car' : 'SUV'}
            mode="loop"
          />

          <div className="landing-hero__copy">
            <span className="pill-badge">
              Delhi · Mumbai · Bengaluru · Hyderabad · Pune ({sampleDistance} km sample corridor)
            </span>
            <h2>Calm inter-city cost sharing, built for passenger safety.</h2>
            <p>
              Verified driver vehicle documents, server-capped fuel &amp; toll splitting, women-only seat controls, boarding start codes, and expiring live trip-share links.
            </p>
            <div className="landing-hero__actions">
              <PillButton
                variant="primary"
                onClick={() =>
                  goToDoor(
                    isLoggedIn && role === 'passenger'
                      ? '/passenger/search'
                      : '/passenger/login'
                  )
                }
              >
                {isLoggedIn && role === 'passenger'
                  ? 'Open Passenger Lounge'
                  : 'Find a Ride'}
              </PillButton>
              <PillButton
                variant="secondary"
                onClick={() =>
                  goToDoor(
                    isLoggedIn && role === 'driver'
                      ? '/driver/dashboard'
                      : '/driver/login'
                  )
                }
              >
                {isLoggedIn && role === 'driver'
                  ? 'Open Driver Cockpit'
                  : 'Offer a Ride'}
              </PillButton>
              <PillButton
                variant="ghost"
                size="sm"
                onClick={() => setCityIdx((i) => i + 1)}
              >
                Preview Next Highway
              </PillButton>
            </div>
          </div>
        </section>

        <section className="doors-grid" aria-label="Choose your portal">
          <div className="door-card door-card--driver">
            <div className="door-card__tag">Driver Cockpit</div>
            <h3>Share highway costs &amp; track mileage</h3>
            <p>
              Dark instrument workspace: multi-vehicle Garage with RC/Insurance/PUC expiry checks, fuel economy log, and strict cost-sharing fare cap.
            </p>
            <div className="door-card__actions">
              <PillButton
                variant="primary"
                onClick={() => goToDoor('/driver/login')}
              >
                Driver Login
              </PillButton>
              <PillButton
                variant="ghost"
                onClick={() => goToDoor('/driver/signup')}
              >
                Driver Sign Up
              </PillButton>
            </div>
          </div>

          <div className="door-card door-card--passenger">
            <div className="door-card__tag">Passenger Lounge</div>
            <h3>Compare safe inter-city rides</h3>
            <p>
              Bright comfort workspace: filter by women-only or verified drivers, hold seats for 10 minutes, check plate &amp; start code before boarding.
            </p>
            <div className="door-card__actions">
              <PillButton
                variant="primary"
                onClick={() => goToDoor('/passenger/login')}
              >
                Passenger Login
              </PillButton>
              <PillButton
                variant="ghost"
                onClick={() => goToDoor('/passenger/signup')}
              >
                Passenger Sign Up
              </PillButton>
            </div>
          </div>
        </section>

        <section className="surface-card landing-section" aria-labelledby="how-heading">
          <div className="section-heading">
            <h2 id="how-heading">How It Works &amp; Cost-Sharing Math</h2>
            <p>Transparent rules enforced before a single seat is reserved.</p>
          </div>
          <div className="landing-grid-3">
            <div className="mini-card">
              <strong>1. Verify Garage First</strong>
              <p>
                Drivers upload Licence, RC, Insurance, and PUC metadata. Unverified or expired vehicles are blocked from posting rides.
              </p>
            </div>
            <div className="mini-card">
              <strong>2. Cost-Share Cap Only</strong>
              <p>
                Maximum fare per seat is capped at estimated fuel cost + highway tolls divided by all people in the vehicle (seats + driver).
              </p>
            </div>
            <div className="mini-card">
              <strong>3. Safe Boarding &amp; Checkout</strong>
              <p>
                Seats hold for 10 minutes during Test Mode UPI checkout. Exact pickup gates and the 4-digit Start Code unlock only after confirmation.
              </p>
            </div>
          </div>
        </section>

        <section className="surface-card landing-section" aria-labelledby="safety-heading">
          <div className="section-heading">
            <h2 id="safety-heading">Passenger &amp; Women&apos;s Safety Controls</h2>
            <p>Honest safeguards without exaggerated promises or fake badges.</p>
          </div>
          <div className="landing-grid-3">
            <div className="mini-card">
              <strong>Women-Only &amp; Reserved Seats</strong>
              <p>
                Women drivers can restrict a trip to women only or reserve specific seats. Accompanying companions must also be declared.
              </p>
            </div>
            <div className="mini-card">
              <strong>Hold-for-SOS &amp; Live Share</strong>
              <p>
                Hold-to-trigger SOS opens dialers for <strong>112</strong> /{' '}
                <strong>181</strong> and prepares an SMS/share payload. Trip share links expire automatically and can be revoked anytime.
              </p>
            </div>
            <div className="mini-card">
              <strong>No Pre-Booking Contact Leaks</strong>
              <p>
                Phone numbers, emails, and UPI handles typed in pre-booking chat are masked automatically. Blocked pairs never match again.
              </p>
            </div>
          </div>
        </section>

        <section className="surface-card landing-section" aria-labelledby="faq-heading">
          <div className="section-heading">
            <h2 id="faq-heading">Frequently Asked Questions</h2>
          </div>
          <div className="faq-list">
            {FAQS.map((item) => (
              <details key={item.q} className="faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="surface-card landing-section" aria-labelledby="grievance-heading">
          <div className="section-heading">
            <h2 id="grievance-heading">Support &amp; Grievance Officer</h2>
            <p>
              Academic SaaS prototype support and draft IT Rules grievance contact (replace before public launch).
            </p>
          </div>
          <div className="summary-rows">
            <div className="summary-row">
              <span className="summary-row__label">Support Desk</span>
              <span className="summary-row__value">support@ridetogether.example</span>
            </div>
            <div className="summary-row">
              <span className="summary-row__label">Grievance Officer (Draft)</span>
              <span className="summary-row__value">grievance@ridetogether.example · Response target 48h</span>
            </div>
            <div className="summary-row">
              <span className="summary-row__label">Emergency Helplines (India)</span>
              <span className="summary-row__value">112 (Emergency) · 181 (Women Helpline)</span>
            </div>
          </div>
        </section>
      </main>

      <AppFooter />
    </div>
  );
}
