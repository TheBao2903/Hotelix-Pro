import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';

export interface AdminToast {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

interface ToastContextValue {
  toasts: AdminToast[];
  showToast: (type: AdminToast['type'], title: string, message?: string) => void;
  dismissToast: (id: string) => void;
  pauseToast: (id: string) => void;
  resumeToast: (id: string, type: AdminToast['type']) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<AdminToast[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const clearTimer = useCallback((id: string) => {
    const handle = timersRef.current.get(id);
    if (handle !== undefined) {
      window.clearTimeout(handle);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimer]
  );

  const scheduleDismiss = useCallback(
    (id: string, durationMs: number) => {
      clearTimer(id);
      const handle = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
      timersRef.current.set(id, handle);
    },
    [clearTimer]
  );

  const showToast = useCallback(
    (type: AdminToast['type'], title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const duration = type === 'error' || type === 'warning' ? 6000 : 3800;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message }]);
      scheduleDismiss(id, duration);
    },
    [scheduleDismiss]
  );

  const pauseToast = useCallback(
    (id: string) => {
      clearTimer(id);
    },
    [clearTimer]
  );

  const resumeToast = useCallback(
    (id: string, type: AdminToast['type']) => {
      scheduleDismiss(id, type === 'error' || type === 'warning' ? 3000 : 2000);
    },
    [scheduleDismiss]
  );

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      map.forEach((handle) => window.clearTimeout(handle));
      map.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast, pauseToast, resumeToast }}>
      {children}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
};
