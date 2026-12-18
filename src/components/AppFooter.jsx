import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { playDeleteThud, playHoldTick } from '../utils/sfx';
import HoldToDeleteButton from './ui/HoldToDeleteButton';

export default function AppFooter({ showReset = true }) {
  const { resetSessionAndData } = useAuth();
  const { resetPreferences } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  function handleResetDemo() {
    playDeleteThud();
    resetSessionAndData();
    resetPreferences();
    showToast({ message: 'Demo data reset to defaults.', durationMs: 4000 });
    navigate('/');
  }

  return (
    <footer className="app-footer">
      <div className="app-footer__inner">
        <div>
          <p>© 2026 RideTogether India · Academic Cost-Sharing SaaS Prototype</p>
          <nav className="footer-links" aria-label="Legal and support">
            <Link to="/legal/privacy">Privacy (Draft)</Link>
            <Link to="/legal/terms">Terms (Draft)</Link>
            <Link to="/legal/refund">Refund Policy</Link>
            <Link to="/legal/safety">Safety</Link>
          </nav>
        </div>
        {showReset && (
          <HoldToDeleteButton
            label="Hold to reset demo data"
            holdingLabel="Resetting…"
            ariaLabel="Hold for 1.2 seconds to reset RideTogether demo data"
            onHoldTick={(step) => playHoldTick(step)}
            onDelete={handleResetDemo}
          />
        )}
      </div>
    </footer>
  );
}
