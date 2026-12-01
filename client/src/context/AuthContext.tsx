import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, getToken, rotateSessionId, setToken } from '../lib/api';

export type UserRole = 'ADMIN' | 'MANAGER' | 'ANALYST' | 'STAFF';

export interface AuthUser {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  department?: string;
  permissions: string[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  hasPermission: (perm: string) => boolean;
  notifications: Array<{ id: string; title: string; type: 'info' | 'success' | 'warning' | 'error'; time: string }>;
  pushNotification: (title: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
  clearNotifications: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('webintentos_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [notifications, setNotifications] = useState<
    Array<{ id: string; title: string; type: 'info' | 'success' | 'warning' | 'error'; time: string }>
  >([
    {
      id: 'init-1',
      title: 'Shortest-Valid-Workflow Engine ready across 15 registered actions.',
      type: 'info',
      time: 'Just now'
    }
  ]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('webintentos_theme', theme);
  }, [theme]);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest<{ user: AuthUser }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const pushNotification = (title: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    setNotifications((prev) => [
      { id: `${Date.now()}-${Math.random()}`, title, type, time: new Date().toLocaleTimeString() },
      ...prev.slice(0, 14)
    ]);
  };

  const clearNotifications = () => setNotifications([]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    setToken(res.token);
    rotateSessionId(); // isolate conversational context per login session
    setUser(res.user);
    pushNotification(`Authenticated as ${res.user.name} (${res.user.role})`, 'success');
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    rotateSessionId();
  };

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  const hasPermission = (perm: string) => Boolean(user?.permissions.includes(perm));

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        theme,
        toggleTheme,
        login,
        logout,
        hasPermission,
        notifications,
        pushNotification,
        clearNotifications
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
