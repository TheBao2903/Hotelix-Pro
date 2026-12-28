import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Maximize2, Users, BedDouble, Eye, Check, ShieldCheck } from 'lucide-react';
import { hotelService } from '@/services/hotelService';
import { useHotel } from '@/context/HotelContext';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { onImageFallback, resolveImageUrl } from '@/utils/image';
import type { RoomTypeItem } from '@/types/hotel';

export const RoomDetailPage: React.FC = () => {
  const { slug, roomSlug: legacyRoomSlug } = useParams<{ slug?: string; roomSlug?: string }>();
  const roomSlug = slug || legacyRoomSlug;
  const { t, i18n } = useTranslation();
  const { data: hotelData } = useHotel();
  const [room, setRoom] = useState<RoomTypeItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const utils = hotelData?.utilities;
  const depositPct = utils?.depositPercent ?? 30;
  const bookingPolicy = utils?.checkInTime
    ? i18n.language.startsWith('en')
      ? `Online ${depositPct}% VietQR deposit · Check-in from ${utils.checkInTime}, check-out before ${utils.checkOutTime}.`
      : `Đặt cọc trực tuyến ${depositPct}% qua VietQR · Nhận phòng từ ${utils.checkInTime}, trả phòng trước ${utils.checkOutTime}.`
    : t('booking.roomPolicySummary');

  useEffect(() => {
    if (!roomSlug) {
      setRoom(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setActivePhotoIdx(0);
    hotelService
      .getRoomDetail(roomSlug)
      .then((res) => setRoom(res))
      .catch(() => setRoom(null))
      .finally(() => setLoading(false));
  }, [roomSlug]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-16">
        <div className="h-96 rounded-xl bg-surface-warm animate-pulse border border-border-hairline" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-on-surface-muted">{t('common.emptySearchTitle')}</p>
        <Link to="/booking" className="text-sm font-semibold text-primary hover:underline">
          {t('common.backRooms')}
        </Link>
      </div>
    );
  }

  const name = pickLocalized(room as unknown as Record<string, unknown>, 'name', i18n.language);
  const desc = pickLocalized(room as unknown as Record<string, unknown>, 'description', i18n.language);
  const bed = pickLocalized(room as unknown as Record<string, unknown>, 'bedType', i18n.language);
  const view = pickLocalized(room as unknown as Record<string, unknown>, 'view', i18n.language);
  const gallery = (room.images && room.images.length > 0 ? room.images : ['']).map((img) =>
    resolveImageUrl(img, room.slug)
  );
  const currentImg = gallery[activePhotoIdx] || gallery[0];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 lg:px-14 py-10 space-y-8 animate-step">
      <Link
        to="/booking"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-accent-ink transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t('common.backRooms')}</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-xl overflow-hidden bg-surface-warm border border-border-hairline aspect-[16/11]">
            <img
              src={currentImg}
              onError={onImageFallback}
              alt={name}
              className="w-full h-full object-cover"
            />
          </div>

          {gallery.length > 1 && (
            <div className="grid grid-cols-4 gap-2.5">
              {gallery.map((src, idx) => (
                <button
                  key={`${src}-${idx}`}
                  type="button"
                  onClick={() => setActivePhotoIdx(idx)}
                  aria-label={`${name} ${idx + 1}`}
                  aria-current={idx === activePhotoIdx ? 'true' : undefined}
                  className={`aspect-[4/3] rounded-md overflow-hidden border transition-opacity ${
                    idx === activePhotoIdx
                      ? 'border-primary ring-2 ring-primary/30 opacity-100'
                      : 'border-border-hairline opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={src} onError={onImageFallback} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl bg-surface-card border border-border-hairline p-6 sm:p-7 space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold text-on-surface leading-tight">{name}</h1>
            <p className="text-sm text-on-surface-muted leading-relaxed">{desc}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg bg-surface border border-border-hairline p-3 space-y-1">
              <span className="text-on-surface-muted flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5 text-primary" />
                {t('booking.roomArea')}
              </span>
              <p className="font-semibold text-on-surface">{room.areaSqm} m²</p>
            </div>
            <div className="rounded-lg bg-surface border border-border-hairline p-3 space-y-1">
              <span className="text-on-surface-muted flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-primary" />
                {t('booking.roomCapacity')}
              </span>
              <p className="font-semibold text-on-surface">
                {room.maxGuests} {t('common.guests')}
              </p>
            </div>
            <div className="rounded-lg bg-surface border border-border-hairline p-3 space-y-1">
              <span className="text-on-surface-muted flex items-center gap-1.5">
                <BedDouble className="w-3.5 h-3.5 text-primary" />
                {t('booking.roomBed')}
              </span>
              <p className="font-semibold text-on-surface">{bed}</p>
            </div>
            <div className="rounded-lg bg-surface border border-border-hairline p-3 space-y-1">
              <span className="text-on-surface-muted flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-primary" />
                {t('booking.roomView')}
              </span>
              <p className="font-semibold text-on-surface">{view}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
              {t('booking.roomAmenities')}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {(room.amenities || []).map((am) => (
                <div key={am} className="flex items-center gap-2 text-xs text-on-surface">
                  <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>{am}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-border-hairline space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="whitespace-nowrap">
                <span className="text-2xl font-semibold text-primary tabular-nums">
                  {formatVnd(room.basePrice, i18n.language)}
                </span>
                <span className="text-xs text-on-surface-muted ml-1">{t('common.perNight')}</span>
              </span>
            </div>

            <Link
              to={`/booking?roomTypeId=${room.id}`}
              className="w-full py-3.5 rounded-md btn-champagne text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>{t('common.bookNow')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <p className="text-xs text-on-surface-muted flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span>{bookingPolicy}</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
