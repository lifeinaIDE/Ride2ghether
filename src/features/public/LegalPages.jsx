import { Link, useParams } from 'react-router-dom';
import AppFooter from '../../components/AppFooter';

const DOCS = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'Draft — Needs Legal Review (v1.0)',
    sections: [
      {
        heading: '1. Minimum Data Collection',
        body: 'We collect only your display name, login contact (email/phone), hashed authentication credential, declared gender (used strictly when enforcing Women-Only or Women-Reserved seat eligibility), trip history, and driver-submitted vehicle registration/compliance documents.',
      },
      {
        heading: '2. No Aadhaar Policy',
        body: 'RideTogether India never asks for, collects, transmits, or stores Aadhaar numbers or biometric data.',
      },
      {
        heading: '3. Expiring Location Sharing & Retention',
        body: 'Live trip-share coordinates require explicit activation, stop when the browser tab closes or when revoked by you, and expire automatically when the share window ends. Account deletion removes profile, vehicles, chats, and future trips immediately.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    updated: 'Draft — Needs Legal Review (v1.0)',
    sections: [
      {
        heading: '1. Non-Commercial Cost-Sharing Only',
        body: 'Drivers use RideTogether India solely to share direct inter-city fuel and toll expenses on private non-commercial journeys. Offering rides for commercial profit is prohibited and blocked by server fare caps.',
      },
      {
        heading: '2. Academic & Test-Mode Disclosure',
        body: 'This deployment operates in Simulated UPI Test Mode. Real passenger-to-driver payouts are not enabled.',
      },
      {
        heading: '3. Accurate Declarations & Conduct',
        body: 'Both drivers and passengers must declare honest seat counts, companion genders on women-reserved rides, and follow traffic safety laws. Admins may suspend accounts after safety reports.',
      },
    ],
  },
  refund: {
    title: 'Cancellation & Refund Policy',
    updated: 'Draft — Needs Legal Review (v1.0)',
    sections: [
      {
        heading: '1. Passenger Cancellation Tiers',
        body: 'Cancel at least 24 hours before departure for a 100% fare refund; between 2 and 24 hours before departure for a 50% fare refund; less than 2 hours before departure for a 0% refund.',
      },
      {
        heading: '2. Driver Cancellation',
        body: 'If a driver cancels a ride or booking, all affected passengers receive a 100% refund recorded automatically in Test Mode.',
      },
      {
        heading: '3. Hold Expiry',
        body: 'Unpaid 10-minute checkout holds release automatically without charge when the timer expires.',
      },
    ],
  },
  safety: {
    title: 'Safety Guidelines & Limitations',
    updated: 'Draft — Needs Legal Review (v1.0)',
    sections: [
      {
        heading: '1. Before You Board',
        body: 'Always verify the vehicle registration plate and driver profile before getting into the vehicle, then share your 4-digit Ride Start Code.',
      },
      {
        heading: '2. What a Web App Can and Cannot Do',
        body: 'Our Hold-for-SOS button opens your phone dialer to 112 or 181 and prepares an emergency message with GPS coordinates if you grant location permission. A browser app cannot silently place calls, force SMS delivery, or guarantee 24/7 live human monitoring.',
      },
      {
        heading: '3. Reporting & Blocking',
        body: 'Use Report / Block from My Trips or the Driver Cockpit to submit an incident report to Admin review and prevent future matches with that user.',
      },
    ],
  },
};

export default function LegalPages() {
  const { doc = 'privacy' } = useParams();
  const activeDoc = DOCS[doc] || DOCS.privacy;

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
              <h1 translate="no">RideTogether Legal &amp; Trust</h1>
              <p>{activeDoc.updated}</p>
            </div>
          </Link>
          <Link to="/" className="pill-btn pill-btn--ghost pill-btn--sm">
            ← Home
          </Link>
        </div>
      </header>

      <main id="main-content" className="container narrow-container" style={{ paddingBlock: '1.5rem' }}>
        <div className="cockpit-stack">
          <nav className="filter-pills" aria-label="Legal documents">
            <Link to="/legal/privacy" className={`filter-pill ${doc === 'privacy' ? 'is-active' : ''}`}>
              Privacy Policy
            </Link>
            <Link to="/legal/terms" className={`filter-pill ${doc === 'terms' ? 'is-active' : ''}`}>
              Terms
            </Link>
            <Link to="/legal/refund" className={`filter-pill ${doc === 'refund' ? 'is-active' : ''}`}>
              Refund Policy
            </Link>
            <Link to="/legal/safety" className={`filter-pill ${doc === 'safety' ? 'is-active' : ''}`}>
              Safety Guidelines
            </Link>
          </nav>

          <article className="surface-card legal-doc">
            <div className="inline-warning" role="note">
              <strong>{activeDoc.updated}:</strong> These policies are structured for academic SaaS demonstration and require formal legal review before serving real users.
            </div>
            <h2>{activeDoc.title}</h2>
            {activeDoc.sections.map((sec) => (
              <section key={sec.heading} className="legal-section">
                <h3>{sec.heading}</h3>
                <p>{sec.body}</p>
              </section>
            ))}
          </article>
        </div>
      </main>

      <AppFooter showReset={false} />
    </div>
  );
}
