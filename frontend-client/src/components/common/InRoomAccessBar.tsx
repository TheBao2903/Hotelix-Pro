import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, KeyRound, CalendarCheck2, LogOut, Sparkles, ArrowRight, UtensilsCrossed } from 'lucide-react';
import { useGuestSession } from '@/context/GuestSessionContext';
import { useHotel } from '@/context/HotelContext';
import { useToast } from '@/context/ToastContext';
import { hotelService } from '@/services/hotelService';
import type { ServiceItem } from '@/types/hotel';
import { DialogModal } from './DialogModal';
import { PinInput } from './PinInput';
import { pickLocalized } from '@/i18n/localize';

interface InRoomAccessBarProps {
  onUnlocked?: () => void;
}

export const InRoomAccessBar: React.FC<InRoomAccessBarProps> = ({ onUnlocked }) => {
  const { t } = useTranslation();
  const { data } = useHotel();
  const { activeSession, saveSession, clearActiveSession } = useGuestSession();
  const { showToast } = useToast();

  const [unlockOpen, setUnlockOpen] = useState(false);
  const [roomNumber, setRoomNumber] = useState('305');
  const [pinCode, setPinCode] = useState('4829');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!roomNumber.trim() || pinCode.length < 4) {
      setErrorMsg(t('qrAccess.errRoomPin'));
      return;
    }
    setVerifying(true);
    try {
      const res = await hotelService.verifyRoomPin({
        roomNumber: roomNumber.trim(),
        pinCode,
        hotelSlug: data?.hotel?.slug || 'hotelix',
      });
      saveSession({
        sessionToken: res.sessionToken,
        qrToken: res.qrToken,
        roomNumber: res.roomNumber,
        guestName: res.guestName,
      });
      showToast(`${t('guestQr.pinVerifiedSuccess')} (${t('inRoomBar.roomLabel')} ${res.roomNumber})`, 'success');
      setUnlockOpen(false);
      setRoomNumber('305');
      setPinCode('4829');
      onUnlocked?.();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  if (activeSession) {
    return (
      <div className="rounded-xl bg-primary dark:border dark:border-accent/25 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-step">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-lg bg-white/10 border border-accent/40 flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5 text-accent" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-snug">
              {t('inRoomBar.connectedPrefix')} {t('inRoomBar.roomLabel')} {activeSession.roomNumber}
              {activeSession.guestName ? ` · ${activeSession.guestName}` : ''}
            </p>
            <p className="text-xs text-white/80 mt-0.5">{t('inRoomBar.addedToRoom')} {activeSession.roomNumber}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to={`/h/${data?.hotel?.slug || 'hotelix'}/q/${activeSession.qrToken}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md btn-champagne text-xs font-semibold"
          >
            <span>{t('inRoomBar.openPortal')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={clearActiveSession}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/25 text-white/90 text-xs font-medium hover:bg-white/10 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('inRoomBar.switchRoom')}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="rounded-xl border border-border-hairline bg-surface-card px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-lg bg-primary-tint text-primary flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5" />
          </span>
          <p className="text-xs sm:text-sm text-on-surface leading-relaxed">
            {t('inRoomBar.notConnectedText')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setUnlockOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary-hover transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5 text-accent" />
            <span>{t('inRoomBar.unlockBtn')}</span>
          </button>
          {data?.demoRoom?.qrPath && (
            <Link
              to={data.demoRoom.qrPath}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md border border-border-hairline bg-surface text-xs font-medium text-on-surface hover:border-primary/40 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-accent-ink" />
              <span>{t('inRoomBar.demoBtn')}</span>
            </Link>
          )}
        </div>
      </div>

      <DialogModal
        open={unlockOpen}
        onClose={() => setUnlockOpen(false)}
        title={t('qrAccess.title')}
        subtitle={t('qrAccess.subtitle')}
      >
        <form onSubmit={handleUnlock} noValidate className="p-5 space-y-4">
          <div>
            <label htmlFor="inroom-bar-room" className="block text-xs font-medium text-on-surface-muted mb-1.5">
              {t('qrAccess.roomNumberLabel')}
            </label>
            <input
              id="inroom-bar-room"
              type="text"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder={t('qrAccess.roomPlaceholder')}
              autoFocus
              className="w-full rounded-md border border-border-hairline bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary"
            />
          </div>
          <div>
            <label htmlFor="inroom-bar-pin-1" className="block text-xs font-medium text-on-surface-muted mb-1.5">
              {t('qrAccess.pinLabel')}
            </label>
            <PinInput
              value={pinCode}
              onChange={setPinCode}
              labelPrefix={t('qrAccess.pinLabel')}
              idPrefix="inroom-bar-pin"
            />
          </div>
          {errorMsg && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 rounded-md px-3 py-2">
              {errorMsg}
            </p>
          )}
          <button
            type="submit"
            disabled={verifying}
            className="w-full py-3 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 transition-colors"
          >
            {verifying ? t('common.loading') : t('qrAccess.openBtn')}
          </button>
        </form>
      </DialogModal>
    </>
  );
};

interface ServiceActionModalProps {
  service: ServiceItem | null;
  onClose: () => void;
  onUnlockedAndAdd: (service: ServiceItem) => void;
  onWalkInAdd?: (service: ServiceItem) => void;
}

export const ServiceActionModal: React.FC<ServiceActionModalProps> = ({
  service,
  onClose,
  onUnlockedAndAdd,
  onWalkInAdd,
}) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { data } = useHotel();
  const { saveSession } = useGuestSession();
  const { showToast } = useToast();

  const [roomNumber, setRoomNumber] = useState('305');
  const [pinCode, setPinCode] = useState('4829');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!service) return null;
  const serviceName = pickLocalized(service as unknown as Record<string, unknown>, 'name', i18n.language);

  const handleStayUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!roomNumber.trim() || pinCode.length < 4) {
      setErrorMsg(t('qrAccess.errRoomPin'));
      return;
    }
    setVerifying(true);
    try {
      const res = await hotelService.verifyRoomPin({
        roomNumber: roomNumber.trim(),
        pinCode,
        hotelSlug: data?.hotel?.slug || 'hotelix',
      });
      saveSession({
        sessionToken: res.sessionToken,
        qrToken: res.qrToken,
        roomNumber: res.roomNumber,
        guestName: res.guestName,
      });
      showToast(`${t('guestQr.pinVerifiedSuccess')} (${t('inRoomBar.roomLabel')} ${res.roomNumber})`, 'success');
      onUnlockedAndAdd(service);
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <DialogModal
      open={Boolean(service)}
      onClose={onClose}
      title={serviceName}
      subtitle={t('inRoomBar.modalSubtitle')}
      maxWidthClass="max-w-lg"
    >
      <div className="p-5 space-y-5">
        <form onSubmit={handleStayUnlock} noValidate className="rounded-lg border border-border-hairline bg-surface p-4 space-y-3.5">
          <div className="flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-on-surface">{t('inRoomBar.optionStayTitle')}</h3>
              <p className="text-xs text-on-surface-muted mt-0.5">{t('inRoomBar.optionStayDesc')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label htmlFor="svc-action-room" className="block text-xs font-medium text-on-surface-muted mb-1">
                {t('qrAccess.roomNumberLabel')}
              </label>
              <input
                id="svc-action-room"
                type="text"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                placeholder={t('qrAccess.roomPlaceholder')}
                className="w-full h-12 rounded-md border border-border-hairline bg-surface-card px-3 text-sm text-on-surface focus:border-primary"
              />
            </div>
            <div className="sm:col-span-8">
              <label htmlFor="svc-action-pin-1" className="block text-xs font-medium text-on-surface-muted mb-1">
                {t('qrAccess.pinLabel')}
              </label>
              <PinInput
                value={pinCode}
                onChange={setPinCode}
                labelPrefix={t('qrAccess.pinLabel')}
                idPrefix="svc-action-pin"
              />
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 rounded-md px-3 py-2">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={verifying}
            className="w-full py-2.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 transition-colors"
          >
            {verifying ? t('common.loading') : t('qrAccess.openBtn')}
          </button>
        </form>

        {!service.isFree && onWalkInAdd && (
          <div className="rounded-lg border border-primary/35 bg-primary-tint/45 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <UtensilsCrossed className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-on-surface">
                  {i18n.language.startsWith('en')
                    ? 'Walk-in Guest · Order & Auto-Assign Table'
                    : 'Khách vãng lai · Đặt món & Tự xếp bàn ngay'}
                </h3>
                <p className="text-xs text-on-surface-muted mt-0.5">
                  {i18n.language.startsWith('en')
                    ? 'No room booking needed. Pick VietQR or 10-minute table hold & pay after dining.'
                    : 'Không cần đặt phòng. Chọn trả trước VietQR hoặc giữ bàn 10 phút & thanh toán sau khi ăn.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onWalkInAdd(service);
                onClose();
              }}
              className="w-full py-2.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>
                {i18n.language.startsWith('en')
                  ? 'Order Now as Walk-in Guest'
                  : 'Đặt món ngay (Khách vãng lai)'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {!service.isFree && (
          <div className="rounded-lg border border-border-hairline bg-surface-card p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <CalendarCheck2 className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-on-surface">{t('inRoomBar.optionBookTitle')}</h3>
                <p className="text-xs text-on-surface-muted mt-0.5">{t('inRoomBar.optionBookDesc')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/booking?addon=${service.id}`);
              }}
              className="w-full py-2.5 rounded-md btn-champagne text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>{t('inRoomBar.optionBookBtn')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </DialogModal>
  );
};
