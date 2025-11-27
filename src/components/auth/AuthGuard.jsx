import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { AlertCircle, ShieldX, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function AuthGuard({ children }) {
  const [authState, setAuthState] = useState('checking'); // 'checking' | 'authorized' | 'denied' | 'not_logged_in'
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    checkUserAccess();
  }, []);

  const checkUserAccess = async () => {
    try {
      // Check if user is authenticated
      const isAuthenticated = await base44.auth.isAuthenticated();
      
      if (!isAuthenticated) {
        setAuthState('not_logged_in');
        return;
      }

      // Get current user
      const user = await base44.auth.me();
      
      if (!user) {
        setAuthState('denied');
        setErrorMessage('Access restricted. Please contact the administrator to activate your account.');
        return;
      }

      // Check if user has a role assigned
      if (!user.role_id) {
        setAuthState('denied');
        setErrorMessage('Access restricted. Your account has no role assigned. Please contact the administrator.');
        await base44.auth.logout();
        return;
      }

      // Check if user account is active
      if (user.active === false) {
        setAuthState('denied');
        setErrorMessage('Access restricted. Your account is not active. Please contact the administrator to activate your account.');
        await base44.auth.logout();
        return;
      }

      // Check status field as well
      if (user.status === 'inactive' || user.status === 'suspended') {
        setAuthState('denied');
        setErrorMessage(`Access restricted. Your account is ${user.status}. Please contact the administrator.`);
        await base44.auth.logout();
        return;
      }

      // User is authorized - update last login
      try {
        await base44.auth.updateMe({ last_login: new Date().toISOString() });
      } catch (e) {
        // Ignore update errors
      }

      setAuthState('authorized');
    } catch (error) {
      console.error('Auth check error:', error);
      setAuthState('denied');
      setErrorMessage('Access restricted. Please contact the administrator to activate your account.');
    }
  };

  const handleLogin = () => {
    base44.auth.redirectToLogin();
  };

  const handleLogout = () => {
    base44.auth.logout();
  };

  // Loading state
  if (authState === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600">Verifying access...</p>
        </div>
      </div>
    );
  }

  // Not logged in state
  if (authState === 'not_logged_in') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <ShieldX className="w-8 h-8 text-indigo-600" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Welcome</h1>
          <p className="text-slate-600 mb-8">
            Please sign in with your Google account to continue.
          </p>
          <Button 
            onClick={handleLogin}
            className="w-full bg-indigo-600 hover:bg-indigo-700"
          >
            Sign in with Google
          </Button>
          <p className="text-xs text-slate-400 mt-6">
            Only pre-authorized accounts can access this platform.
          </p>
        </div>
      </div>
    );
  }

  // Access denied state
  if (authState === 'denied') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Access Denied</h1>
          <p className="text-slate-600 mb-6">
            {errorMessage}
          </p>
          <div className="bg-slate-50 rounded-lg p-4 mb-6 text-left">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Mail className="w-4 h-4" />
              <span>Contact your administrator to request access.</span>
            </div>
          </div>
          <Button 
            onClick={handleLogin}
            variant="outline"
            className="w-full"
          >
            Try Another Account
          </Button>
        </div>
      </div>
    );
  }

  // Authorized - render children
  return children;
}