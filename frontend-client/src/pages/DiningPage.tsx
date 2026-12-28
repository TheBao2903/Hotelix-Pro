import React, { useMemo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, Search, Plus, Minus, ShoppingBag, RotateCcw } from 'lucide-react';
import { useHotel } from '@/context/HotelContext';
import { useGuestSession } from '@/context/GuestSessionContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { onImageFallback, resolveImageUrl } from '@/utils/image';
import type { ServiceItem } from '@/types/hotel';
import { InRoomAccessBar, ServiceActionModal } from '@/components/common/InRoomAccessBar';
import { ServiceCartDrawer } from '@/components/drawers/ServiceCartDrawer';

export const DiningPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { data, loading } = useHotel();
  const { activeSession, saveSession } = useGuestSession();
  const { addItem, updateQty, getServiceQty, setScopeKey, totalCount, subtotal } = useCart();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [actionService, setActionService] = useState<ServiceItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    if (activeSession?.qrToken) {
      setScopeKey(activeSession.qrToken);
    }
  }, [activeSession?.qrToken, setScopeKey]);

  const dishes = useMemo(() => {
    const list = (data?.services || []).filter((s) => s.categorySlug === 'fnb');
    if (!query.trim()) return list;
    const q = query.trim().toLowerCase();
    return list.filter(
      (d) =>
        d.nameVi.toLowerCase().includes(q) ||
        d.nameEn.toLowerCase().includes(q) ||
        d.shortDescVi.toLowerCase().includes(q) ||
        d.shortDescEn.toLowerCase().includes(q)
    );
  }, [data?.services, query]);

  const handleQuickAdd = (dish: ServiceItem) => {
    if (!activeSession) {
      setActionService(dish);
      return;
    }
    addItem(dish);
    showToast(`${t('common.added')}: ${pickLocalized(dish as unknown as Record<string, unknown>, 'name', i18n.language)}`, 'success');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 py-12 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-on-surface tracking-[-0.015em]">
            {t('dining.title')}
          </h1>
          <p className="text-sm text-on-surface-muted mt-2 leading-relaxed">{t('dining.subtitle')}</p>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink mt-3">
            <Clock className="w-3.5 h-3.5" />
            <span>{t('dining.hoursLabel')}</span>
          </p>
        </div>

        <div className="relative self-start lg:self-end w-full sm:w-72">
          <label htmlFor="dining-search" className="sr-only">
            {t('dining.searchLabel')}
          </label>
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="dining-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('common.search')}
            aria-label={t('dining.searchLabel')}
            className="w-full pl-9 pr-3 py-2.5 rounded-md border border-border-hairline bg-surface-card text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary"
          />
        </div>
      </div>

      <InRoomAccessBar />

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 rounded-xl bg-surface-warm animate-pulse border border-border-hairline" />
          ))}
        </div>
      ) : dishes.length === 0 ? (
        <div className="rounded-xl border border-border-hairline bg-surface-card p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-on-surface">{t('common.emptySearchTitle')}</p>
          <p className="text-xs text-on-surface-muted">{t('common.emptySearchDesc')}</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-primary text-primary text-xs font-semibold hover:bg-primary-tint transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('common.clearFilter')}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {dishes.map((dish) => {
            const name = pickLocalized(dish as unknown as Record<string, unknown>, 'name', i18n.language);
            const desc =
              pickLocalized(dish as unknown as Record<string, unknown>, 'description', i18n.language) ||
              pickLocalized(dish as unknown as Record<string, unknown>, 'shortDesc', i18n.language);
            const unit = pickLocalized(dish as unknown as Record<string, unknown>, 'unit', i18n.language);
            const qty = activeSession ? getServiceQty(dish.id, 0) : 0;

            return (
              <article key={dish.id} className="card-editorial">
                <div className="card-surface h-full rounded-xl bg-surface-card border border-border-hairline overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-surface-warm overflow-hidden">
                    <img
                      src={resolveImageUrl(dish.imageUrl, dish.slug)}
                      onError={onImageFallback}
                      alt={name}
                      className="card-media w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-on-surface leading-snug">{name}</h2>
                      <p className="text-xs text-on-surface-muted mt-1.5 leading-relaxed">{desc}</p>
                    </div>
                    <div className="pt-3 border-t border-border-hairline flex items-center justify-between gap-2">
                      <div>
                        <span className="text-base font-semibold text-primary tabular-nums whitespace-nowrap">
                          {formatVnd(dish.price, i18n.language)}
                          {unit ? <span className="text-xs font-normal text-on-surface-muted"> / {unit}</span> : null}
                        </span>
                        {dish.availableFrom && dish.availableTo && (
                          <div className="text-xs text-on-surface-muted mt-0.5 tabular-nums">
                            {dish.availableFrom.slice(0, 5)} – {dish.availableTo.slice(0, 5)}
                          </div>
                        )}
                      </div>

                      {activeSession && qty > 0 ? (
                        <div className="inline-flex items-center rounded-md border border-primary/40 bg-primary-tint shrink-0">
                          <button
                            type="button"
                            aria-label={`${t('guestQr.decreaseQtyAria')} ${name}`}
                            onClick={() => updateQty(`${dish.id}_0`, qty - 1)}
                            className="w-9 h-9 flex items-center justify-center text-primary"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-semibold text-primary tabular-nums">{qty}</span>
                          <button
                            type="button"
                            aria-label={`${t('guestQr.increaseQtyAria')} ${name}`}
                            onClick={() => addItem(dish)}
                            className="w-9 h-9 flex items-center justify-center text-primary"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleQuickAdd(dish)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-primary/35 bg-primary-tint/50 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition-colors shrink-0"
                        >
                          {activeSession ? <Plus className="w-3.5 h-3.5" /> : null}
                          <span>{activeSession ? t('common.add') : `${t('common.orderNow')} →`}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeSession && totalCount > 0 && (
        <div className="sticky bottom-5 z-30 max-w-lg mx-auto animate-sheet">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full rounded-xl bg-primary text-white px-5 py-3.5 shadow-xl flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-xs">
              <span className="w-8 h-8 rounded-md bg-white/15 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4 text-accent" />
              </span>
              <span className="font-semibold text-left">
                {t('inRoomBar.roomLabel')} {activeSession.roomNumber} · {totalCount} {t('guestQr.cartItems')} ·{' '}
                <span className="tabular-nums">
                  {subtotal === 0 ? t('common.free') : formatVnd(subtotal, i18n.language)}
                </span>
              </span>
            </div>
            <span className="px-3.5 py-1.5 rounded-md btn-champagne text-xs font-semibold shrink-0">
              {t('inRoomBar.roomCartCta')} →
            </span>
          </button>
        </div>
      )}

      <ServiceActionModal
        service={actionService}
        onClose={() => setActionService(null)}
        onUnlockedAndAdd={(svc) => {
          addItem(svc);
          setCartOpen(true);
        }}
      />

      {activeSession && (
        <ServiceCartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          qrToken={activeSession.qrToken}
          sessionToken={activeSession.sessionToken}
          isVerified={true}
          isCheckedIn={true}
          requireRoomPin={data?.utilities?.requireRoomPin ?? true}
          vouchers={data?.vouchers || []}
          onVerified={(token, guestName) =>
            saveSession({ ...activeSession, sessionToken: token, guestName })
          }
          onOrderCreated={() => {
            showToast(t('common.added'), 'success');
          }}
        />
      )}
    </div>
  );
};
