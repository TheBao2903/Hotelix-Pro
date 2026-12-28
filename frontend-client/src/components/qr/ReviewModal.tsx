import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Star } from 'lucide-react';
import { hotelService } from '@/services/hotelService';
import { useToast } from '@/context/ToastContext';
import { DialogModal } from '../common/DialogModal';

interface ReviewModalProps {
  open: boolean;
  requestCode: string;
  qrToken: string;
  sessionToken: string;
  onClose: () => void;
  onSubmitted: () => void;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  open,
  requestCode,
  qrToken,
  sessionToken,
  onClose,
  onSubmitted,
}) => {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await hotelService.submitReview(requestCode, { rating, comment, qrToken }, sessionToken);
      showToast(t('guestQr.reviewThanks'), 'success');
      setComment('');
      onSubmitted();
      onClose();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogModal
      open={open}
      onClose={onClose}
      title={t('guestQr.rateService')}
      subtitle={`${t('guestQr.orderCodeLabel')}: ${requestCode}`}
      maxWidthClass="max-w-sm"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="flex items-center justify-center gap-1 py-2" role="radiogroup" aria-label={t('guestQr.rateService')}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={rating === star}
              aria-label={`${star} / 5`}
              onClick={() => setRating(star)}
              className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-accent-soft transition-transform active:scale-95"
            >
              <Star
                className={`w-7 h-7 transition-colors ${
                  star <= rating ? 'fill-accent-deep text-accent-deep' : 'text-border-hairline'
                }`}
              />
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('guestQr.reviewPlaceholder')}
          aria-label={t('guestQr.reviewPlaceholder')}
          className="w-full rounded-md border border-border-hairline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary"
        />

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 transition-colors"
        >
          {submitting ? t('common.loading') : t('guestQr.submitReview')}
        </button>
      </form>
    </DialogModal>
  );
};
