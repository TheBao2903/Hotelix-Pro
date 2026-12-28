import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { adminApi } from '@/services/adminApi';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { playNotificationChime } from '@/utils/format';

interface LiveOpsState {
  pending: number;
  inProgress: number;
  open: number;
  overdue: number;
  syncedAt: string;
  online: boolean;
  tick: number;
  muted: boolean;
  soundAlertEnabled: boolean;
  toggleMuted: () => void;
  setSoundAlertEnabled: (enabled: boolean) => void;
  refreshNow: () => Promise<void>;
}

const LiveOpsContext = createContext<LiveOpsState | null>(null);

export const LiveOpsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [state, setState] = useState({
    pending: 0,
    inProgress: 0,
    open: 0,
    overdue: 0,
    syncedAt: '',
    online: true,
    tick: 0,
  });
  const [muted, setMuted] = useState(false);
  const [soundAlertEnabled, setSoundAlertEnabledState] = useState(true);

  const mutedRef = useRef(false);
  const soundEnabledRef = useRef(true);
  const prevPendingRef = useRef<number | null>(null);

  const toggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      return next;
    });
  }, []);

  const setSoundAlertEnabled = useCallback((enabled: boolean) => {
    soundEnabledRef.current = enabled;
    setSoundAlertEnabledState(enabled);
  }, []);

  useEffect(() => {
    if (!hasPermission('settings')) return;
    adminApi
      .getNotificationSettings()
      .then((res) => {
        if (typeof res?.soundAlertEnabled === 'boolean') {
          soundEnabledRef.current = res.soundAlertEnabled;
          setSoundAlertEnabledState(res.soundAlertEnabled);
        }
      })
      .catch(() => undefined);
  }, [hasPermission]);

  const pollPulse = useCallback(async () => {
    if (!hasPermission('operations')) return;
    try {
      const res = await adminApi.listRequests({ status: 'active', page: 1, page_size: 5 });
      const pending = Number(res?.metrics?.pendingCount || 0);
      const inProgress = Number(res?.metrics?.inProgressCount || 0);
      const overdue = Number(res?.metrics?.overdueCount || 0);
      const nowLabel = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

      if (prevPendingRef.current !== null && pending > prevPendingRef.current) {
        if (soundEnabledRef.current && !mutedRef.current) {
          playNotificationChime();
        }
        showToast('info', 'Có yêu cầu QR mới từ phòng', `Hiện có ${pending} đơn đang chờ tiếp nhận.`);
      }
      prevPendingRef.current = pending;
      setState((prev) => ({
        pending,
        inProgress,
        open: pending + inProgress,
        overdue,
        syncedAt: nowLabel,
        online: true,
        tick: prev.tick + 1,
      }));
    } catch {
      setState((prev) => ({ ...prev, online: false }));
    }
  }, [hasPermission, showToast]);

  useEffect(() => {
    pollPulse();
    const id = window.setInterval(pollPulse, 15000);
    return () => window.clearInterval(id);
  }, [pollPulse]);

  return (
    <LiveOpsContext.Provider
      value={{
        ...state,
        muted,
        soundAlertEnabled,
        toggleMuted,
        setSoundAlertEnabled,
        refreshNow: pollPulse,
      }}
    >
      {children}
    </LiveOpsContext.Provider>
  );
};

export function useLiveOps(): LiveOpsState {
  const ctx = useContext(LiveOpsContext);
  if (!ctx) {
    return {
      pending: 0,
      inProgress: 0,
      open: 0,
      overdue: 0,
      syncedAt: '',
      online: true,
      tick: 0,
      muted: false,
      soundAlertEnabled: true,
      toggleMuted: () => undefined,
      setSoundAlertEnabled: () => undefined,
      refreshNow: async () => undefined,
    };
  }
  return ctx;
}
