import { useEffect, useState } from 'react';
import App from '@/App';
import LoginPage from '@/pages/LoginPage';
import HoursPage from '@/pages/HoursPage';
import DashboardPage from '@/pages/DashboardPage';
import AdminPage from '@/pages/AdminPage';
import AccountPage from '@/pages/AccountPage';
import { HelperWidget } from '@/components/HelperWidget';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_EMAILS } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { useVisitTracking } from '@/hooks/useVisitTracking';
import { supabase } from '@/lib/supabase';

export default function Router() {
  const path = window.location.pathname;
  const { user, profile, loading } = useAuth();
  const isPublicPage = !['/login', '/admin', '/account', '/dashboard'].some((p) => path.startsWith(p));
  useVisitTracking(isPublicPage ? path : '');
  const protectedAdmin = path.startsWith('/admin');
  // Frontend check is a convenience only; the backend (admin-auth function
  // and database policies) is the authority.
  const isAdminEmail = (email?: string) => !!email && ADMIN_EMAILS.includes(email.toLowerCase());
  const isAdminRole = !!profile && ['admin', 'owner'].includes(profile.role) && profile.status === 'active';
  const [backendAuthorized, setBackendAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!protectedAdmin) return;
    if (!user) {
      window.location.replace('/login');
      return;
    }
    if (isAdminRole || isAdminEmail(user.email)) {
      setBackendAuthorized(true);
      return;
    }
    // Not recognized locally: ask the backend whether this Google account
    // was authorized by the Owner.
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        window.location.replace('/login');
        return;
      }
      try {
        const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-auth`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({ action: 'whoami' }),
        });
        const body = await resp.json().catch(() => null);
        if (resp.ok && body?.authorized) {
          setBackendAuthorized(true);
        } else {
          window.location.replace('/login');
        }
      } catch {
        window.location.replace('/login');
      }
    })();
  }, [loading, user, profile, protectedAdmin, isAdminRole, isAdminEmail]);

  let page = <App />;
  if (path === '/login') {
    if (!loading && user && (isAdminRole || isAdminEmail(user.email) || backendAuthorized)) {
      page = <AdminPage />;
    } else {
      page = <LoginPage />;
    }
  } else if (path === '/hours') {
    page = <HoursPage />;
  } else if (path === '/account') {
    page = user ? <AccountPage /> : <LoginPage />;
  } else if (protectedAdmin) {
    page = backendAuthorized || isAdminRole || isAdminEmail(user?.email) ? <AdminPage /> : null;
  } else if (path.startsWith('/dashboard')) {
    page = <DashboardPage />;
  }

  return <>{page}<HelperWidget /></>;
}
