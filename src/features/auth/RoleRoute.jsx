import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

function homeForRole(role) {
  if (role === 'admin') return '/admin';
  if (role === 'driver') return '/driver/dashboard';
  return '/passenger/search';
}

function loginForRole(role) {
  if (role === 'admin') return '/admin/login';
  if (role === 'driver') return '/driver/login';
  return '/passenger/login';
}

export default function RoleRoute({ requiredRole, children }) {
  const { isLoggedIn, role } = useAuth();

  if (!isLoggedIn) {
    return <Navigate to={requiredRole ? loginForRole(requiredRole) : '/'} replace />;
  }

  if (requiredRole && role !== requiredRole) {
    return <Navigate to={homeForRole(role)} replace />;
  }

  return children;
}
