import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import AppFooter from '../../components/AppFooter';
import AppHeader from '../../components/AppHeader';
import EmptyState from '../../components/ui/EmptyState';

export default function NotFoundPage() {
  const { isLoggedIn, role } = useAuth();
  const navigate = useNavigate();

  const homeTarget = !isLoggedIn
    ? '/'
    : role === 'driver'
      ? '/driver/dashboard'
      : '/passenger/search';

  return (
    <div className="page-shell">
      <AppHeader showAuthActions={false} />

      <main id="main-content" className="container narrow-main">
        <EmptyState
          title="Milestone not found (404)"
          description="This highway exit does not exist. Head back to continue your journey."
          actionLabel={isLoggedIn ? 'Back to Workspace' : 'Back to Welcome'}
          onAction={() => navigate(homeTarget)}
        />
      </main>

      <AppFooter showReset={false} />
    </div>
  );
}
