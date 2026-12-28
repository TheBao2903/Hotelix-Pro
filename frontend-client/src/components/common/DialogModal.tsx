import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface DialogModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'center' | 'sheet';
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const DialogModal: React.FC<DialogModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  variant = 'center',
  maxWidthClass = 'max-w-md',
  children,
}) => {
  const { t } = useTranslation();
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-[75] flex ${
        variant === 'sheet' ? 'items-end justify-center' : 'items-center justify-center p-4'
      } bg-black/50 backdrop-blur-[2px] animate-backdrop`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${maxWidthClass} bg-surface-card border border-border-hairline shadow-2xl overflow-hidden flex flex-col animate-sheet ${
          variant === 'sheet' ? 'rounded-t-2xl max-h-[90vh]' : 'rounded-xl max-h-[88vh]'
        }`}
      >
        <div className="px-5 py-4 border-b border-border-hairline flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-lg font-semibold text-on-surface leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-on-surface-muted mt-1 leading-relaxed">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="w-10 h-10 -mr-2 -mt-1.5 rounded-full flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-warm transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};
