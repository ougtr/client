import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { login as apiLogin, refreshSession } from '../api/auth';

const AuthContext = createContext(null);

const TOKEN_KEY = 'gm_token';
const USER_KEY = 'gm_user';

const getStoredUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(getStoredUser);

  const saveSession = useCallback((nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    if (nextToken && nextUser) {
      localStorage.setItem(TOKEN_KEY, nextToken);
      localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await apiLogin(credentials);
    saveSession(data.token, data.user);
    return data.user;
  }, [saveSession]);

  const logout = useCallback(() => {
    saveSession(null, null);
  }, [saveSession]);

  useEffect(() => {
    if (!token) return undefined;
    let disposed = false;
    let renewing = false;
    let lastActivity = Date.now();
    let lastRefresh = 0;
    let lastAttempt = 0;

    const renew = async () => {
      const now = Date.now();
      if (document.visibilityState === 'hidden' || renewing || now - lastActivity > 5 * 60 * 1000 ||
        now - lastRefresh < 15 * 60 * 1000 || now - lastAttempt < 60 * 1000) return;
      const currentToken = localStorage.getItem(TOKEN_KEY);
      if (!currentToken) return;
      renewing = true;
      lastAttempt = now;
      try {
        const data = await refreshSession(currentToken);
        if (!disposed && localStorage.getItem(TOKEN_KEY) === currentToken) {
          // Keep the context token stable: changing it reloads mission forms and their unsaved inputs.
          localStorage.setItem(TOKEN_KEY, data.token);
        }
        lastRefresh = Date.now();
      } catch (error) {
        // Network failures are retried during activity; HTTP 401 keeps the existing logout behavior.
      } finally {
        renewing = false;
      }
    };
    const noteActivity = () => {
      lastActivity = Date.now();
      renew();
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'focus'];
    events.forEach((event) => window.addEventListener(event, noteActivity, { passive: true }));
    document.addEventListener('visibilitychange', noteActivity);
    const interval = window.setInterval(renew, 60 * 1000);
    renew();
    return () => {
      disposed = true;
      window.clearInterval(interval);
      events.forEach((event) => window.removeEventListener(event, noteActivity));
      document.removeEventListener('visibilitychange', noteActivity);
    };
  }, [token]);

  const value = useMemo(
    () => ({
      token,
      user,
      login,
      logout,
      isManager: user?.role === 'GESTIONNAIRE',
      isAgent: user?.role === 'AGENT',
    }),
    [token, user, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth doit etre utilise dans AuthProvider');
  }
  return context;
};
