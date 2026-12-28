import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

export interface GuestSessionRecord {
  sessionToken: string;
  qrToken: string;
  roomNumber: string;
  guestName: string;
  updatedAt?: number;
}

interface GuestSessionContextValue {
  activeSession: GuestSessionRecord | null;
  getSession: (qrToken: string) => GuestSessionRecord | null;
  getSessionToken: (qrToken: string) => string;
  saveSession: (record: GuestSessionRecord) => void;
  clearSession: (qrToken: string) => void;
  clearActiveSession: () => void;
}

const STORAGE_KEY = 'hotelix_guest_sessions';
const ACTIVE_KEY = 'hotelix_active_qr_token';

function readAll(): Record<string, GuestSessionRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, GuestSessionRecord>) : {};
  } catch {
    return {};
  }
}

function readActiveKey(all: Record<string, GuestSessionRecord>): string {
  try {
    const saved = localStorage.getItem(ACTIVE_KEY) || '';
    if (saved && all[saved]) return saved;
  } catch {
    return '';
  }
  const keys = Object.keys(all);
  return keys.length > 0 ? keys[keys.length - 1] : '';
}

const GuestSessionContext = createContext<GuestSessionContextValue | null>(null);

export const GuestSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessions, setSessions] = useState<Record<string, GuestSessionRecord>>(readAll);
  const [activeQrToken, setActiveQrToken] = useState<string>(() => readActiveKey(readAll()));

  const getSession = useCallback(
    (qrToken: string) => sessions[qrToken] || null,
    [sessions]
  );

  const getSessionToken = useCallback(
    (qrToken: string) => sessions[qrToken]?.sessionToken || '',
    [sessions]
  );

  const saveSession = useCallback((record: GuestSessionRecord) => {
    const stamped: GuestSessionRecord = { ...record, updatedAt: Date.now() };
    setSessions((prev) => {
      const next = { ...prev, [record.qrToken]: stamped };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        localStorage.setItem(ACTIVE_KEY, record.qrToken);
      } catch {
        return next;
      }
      return next;
    });
    setActiveQrToken(record.qrToken);
  }, []);

  const clearSession = useCallback((qrToken: string) => {
    setSessions((prev) => {
      const next = { ...prev };
      delete next[qrToken];
      const nextActive = Object.keys(next)[0] || '';
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        if (nextActive) localStorage.setItem(ACTIVE_KEY, nextActive);
        else localStorage.removeItem(ACTIVE_KEY);
      } catch {
        return next;
      }
      setActiveQrToken((cur) => (cur === qrToken ? nextActive : cur));
      return next;
    });
  }, []);

  const clearActiveSession = useCallback(() => {
    if (activeQrToken) {
      clearSession(activeQrToken);
    }
  }, [activeQrToken, clearSession]);

  const activeSession = useMemo(
    () => (activeQrToken && sessions[activeQrToken] ? sessions[activeQrToken] : null),
    [activeQrToken, sessions]
  );

  return (
    <GuestSessionContext.Provider
      value={{
        activeSession,
        getSession,
        getSessionToken,
        saveSession,
        clearSession,
        clearActiveSession,
      }}
    >
      {children}
    </GuestSessionContext.Provider>
  );
};

export function useGuestSession(): GuestSessionContextValue {
  const ctx = useContext(GuestSessionContext);
  if (!ctx) {
    throw new Error('useGuestSession must be used within GuestSessionProvider');
  }
  return ctx;
}
