import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/context/ToastContext';

export const ToastContainer: React.FC = () => {
  const { t } = useTranslation();
  const { toasts, dismissToast } = useToast();

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-20 left-1/2 -translate-x-1/2 sm:bottom-auto sm:top-[84px] sm:left-auto sm:right-5 sm:translate-x-0 z-[90] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm shadow-lg animate-step ${
            toast.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-800/70 dark:bg-red-950/90 dark:text-red-200'
              : toast.type === 'info'
              ? 'border-border-hairline bg-surface-card text-on-surface'
              : 'border-primary/25 bg-surface-card text-on-surface'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          ) : toast.type === 'info' ? (
            <Info className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => dismissToast(toast.id)}
            className="w-7 h-7 -mr-1 -mt-1 rounded flex items-center justify-center text-on-surface-muted hover:text-on-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
