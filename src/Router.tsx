import { useEffect } from 'react';
import App from '@/App';
import LoginPage from '@/pages/LoginPage';
import HoursPage from '@/pages/HoursPage';
import DashboardPage from '@/pages/DashboardPage';
import AdminPage from '@/pages/AdminPage';
import AccountPage from '@/pages/AccountPage';
import { HelperWidget } from '@/components/HelperWidget';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_EMAILS } from '@/lib/constants';

export default function Router() {
  const path = window.location.pathname;
  const { user, profile, loading } = useAuth();
  const protectedAdmin = path.startsWith('/admin');
  const isAdminEmail = (email?: string) => !!email && ADMIN_EMAILS.includes(email.toLowerCase());
  const isAdminRole = !!profile && ['admin', 'owner'].includes(profile.role) && profile.status === 'active';

  useEffect(() => {
    if (loading) return;
    if (protectedAdmin && (!user || (!isAdminRole && !isAdminEmail(user.email)))) {
      window.location.replace(user ? '/hours' : '/login');
    }
  }, [loading, user, profile, protectedAdmin]);

  let page = <App />;
  if (path === '/login') {
    if (!loading && user && (isAdminRole || isAdminEmail(user.email))) {
      page = <AdminPage />;
    } else {
      page = <LoginPage />;
    }
  } else if (path === '/hours') {
    page = <HoursPage />;
  } else if (path === '/account') {
    page = user ? <AccountPage /> : <LoginPage />;
  } else if (protectedAdmin) {
    page = <AdminPage />;
  } else if (path.startsWith('/dashboard')) {
    page = <DashboardPage />;
  }

  return <>{page}<HelperWidget /></>;
}
