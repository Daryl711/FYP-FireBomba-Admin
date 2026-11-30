import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { setUnauthorizedHandler } from '../config/api';
import { supabase } from '../config/supabase';

const AppContext = createContext(null);
const USER_KEY = 'firebomba_user';
const SETTINGS_KEY = 'firebomba_settings';
// Same key as in AppNavigator/AdminProfile: the sidebar's last-open tab.
const ACTIVE_TAB_KEY = 'firebomba_active_tab';

export const DEFAULT_SETTINGS = {
  // How often the Sensors and Pump pages re-fetch in the background. 0 = off.
  refreshIntervalSec: 60,
  // Page shown first after logging in.
  defaultTab: 'AdminUsers',
  // UI language: 'en' (English) or 'ms' (Bahasa Malaysia).
  language: 'en',
};

// expiresAt is the Supabase session's expires_at (Unix seconds). A user saved
// before expiresAt was stored has no way to be checked, so it counts as expired.
function isExpired(u) {
  return !u?.expiresAt || u.expiresAt * 1000 <= Date.now();
}

function loadUser() {
  if (Platform.OS === 'web') {
    try {
      const raw = localStorage.getItem(USER_KEY);
      const u = raw ? JSON.parse(raw) : null;
      if (u && isExpired(u)) {
        localStorage.removeItem(USER_KEY);
        return null;
      }
      return u;
    } catch {}
  }
  return null;
}

function loadSettings() {
  if (Platform.OS === 'web') {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {}
  }
  return DEFAULT_SETTINGS;
}

export function AppProvider({ children }) {
  const [user, setUserState] = useState(() => loadUser());
  const [sensorReading, setSensorReading] = useState(null);
  const [settings, setSettingsState] = useState(() => loadSettings());
  // Set when the app logs the admin out by itself, so the login screen can
  // say why. Cleared on the next login.
  const [sessionExpired, setSessionExpired] = useState(false);

  const setUser = useCallback((u) => {
    if (Platform.OS === 'web') {
      try {
        if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
        else localStorage.removeItem(USER_KEY);
      } catch {}
    }
    if (u) setSessionExpired(false);
    setUserState(u);
  }, []);

  // Several requests can 401 at once; only act on the first.
  const userRef = useRef(user);
  userRef.current = user;

  const expireSession = useCallback(() => {
    if (!userRef.current) return;
    userRef.current = null;
    if (Platform.OS === 'web') {
      try {
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(ACTIVE_TAB_KEY);
      } catch {}
    }
    // Local sign-out only; the token is already invalid server-side.
    supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    setSessionExpired(true);
    setUserState(null);
  }, []);

  // Any 401 from an apiFetch call logs the admin out.
  useEffect(() => {
    setUnauthorizedHandler(expireSession);
    return () => setUnauthorizedHandler(null);
  }, [expireSession]);

  // Log out when the access token's lifetime runs out, even if the admin is
  // idle and no request would hit the 401 path.
  useEffect(() => {
    if (!user) return undefined;
    if (isExpired(user)) {
      expireSession();
      return undefined;
    }
    const timer = setTimeout(expireSession, user.expiresAt * 1000 - Date.now());
    return () => clearTimeout(timer);
  }, [user, expireSession]);

  const updateSettings = (patch) => {
    setSettingsState((prev) => {
      // Reset (patch = null) keeps the chosen language so the admin isn't
      // suddenly switched to a language they may not read.
      const next = patch
        ? { ...prev, ...patch }
        : { ...DEFAULT_SETTINGS, language: prev.language };
      if (Platform.OS === 'web') {
        try {
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  };

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        sessionExpired,
        sensorReading,
        setSensorReading,
        settings,
        updateSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
