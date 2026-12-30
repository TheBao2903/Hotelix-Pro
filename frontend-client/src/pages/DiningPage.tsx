import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, Search, Plus, Minus, ShoppingBag, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { useHotel } from '@/context/HotelContext';
import { useGuestSession } from '@/context/GuestSessionContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { onImageFallback, resolveImageUrl } from '@/utils/image';
import type { ServiceItem } from '@/types/hotel';
import { InRoomAccessBar, ServiceActionModal } from '@/components/common/InRoomAccessBar';
import { ServiceCartDrawer } from '@/components/drawers/ServiceCartDrawer';

const PAGE_SIZE = 20;

type DiningGroupKey = 'all' | 'dalat' | 'western' | 'coffee-soda' | 'tea-smoothie';

function classifyDish(dish: ServiceItem): Exclude<DiningGroupKey, 'all'> {
  const s = `${dish.slug} ${dish.nameVi} ${dish.nameEn}`.toLowerCase();
  if (s.includes('pizza') || s.includes('burger') || s.includes('hamburger')) {
    return 'western';
  }
  if (
    s.includes('ca-phe') ||
    s.includes('cà phê') ||
    s.includes('bac-xiu') ||
    s.includes('bạc xỉu') ||
    s.includes('cappuccino') ||
    s.includes('macchiato') ||
    s.includes('cold-brew') ||
    s.includes('7up') ||
    s.includes('pepsi') ||
    s.includes('coffee')
  ) {
    return 'coffee-soda';
  }
  if (
    s.includes('tra-') ||
    s.includes('trà ') ||
    s.includes('sinh-to') ||
    s.includes('sinh tố') ||
    s.includes('nuoc-ep') ||
    s.includes('nước ép') ||
    s.includes('sua-dau-nanh') ||
    s.includes('kem-bo') ||
    s.includes('tea') ||
    s.includes('smoothie')
  ) {
    return 'tea-smoothie';
  }
  return 'dalat';
}

export const DiningPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isVi = i18n.language.startsWith('vi');
  const { data, loading } = useHotel();
  const { activeSession, saveSession } = useGuestSession();
  const { addItem, updateQty, getServiceQty, setScopeKey, totalCount, subtotal } = useCart();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<DiningGroupKey>('all');
  const [page, setPage] = useState(1);
  const [actionService, setActionService] = useState<ServiceItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const menuTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeSession?.qrToken) {
      setScopeKey(activeSession.qrToken);
    }
  }, [activeSession?.qrToken, setScopeKey]);

  useEffect(() => {
    setPage(1);
  }, [query, group]);

  const allDishes = useMemo(
    () => (data?.services || []).filter((s) => s.categorySlug === 'fnb'),
    [data?.services]
  );

  const groupCounts = useMemo(() => {
    const counts: Record<DiningGroupKey, number> = {
      all: allDishes.length,
      dalat: 0,
      western: 0,
      'coffee-soda': 0,
      'tea-smoothie': 0,
    };
    for (const d of allDishes) {
      counts[classifyDish(d)] += 1;
    }
    return counts;
  }, [allDishes]);

  const dishes = useMemo(() => {
    const byGroup = group === 'all' ? allDishes : allDishes.filter((d) => classifyDish(d) === group);
    if (!query.trim()) return byGroup;
    const q = query.trim().toLowerCase();
    return byGroup.filter(
      (d) =>
        d.nameVi.toLowerCase().includes(q) ||
        d.nameEn.toLowerCase().includes(q) ||
        d.shortDescVi.toLowerCase().includes(q) ||
        d.shortDescEn.toLowerCase().includes(q)
    );
  }, [allDishes, group, query]);

  const totalPages = Math.max(1, Math.ceil(dishes.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedDishes = useMemo(
    () => dishes.slice(startIndex, startIndex + PAGE_SIZE),
    [dishes, startIndex]
  );

  const goToPage = (next: number) => {
    const clamped = Math.max(1, Math.min(totalPages, next));
    setPage(clamped);
    if (menuTopRef.current) {
      menuTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const groupTabs: { key: DiningGroupKey; label: string }[] = [
    { key: 'all', label: isVi ? 'Tất cả' : 'All' },
    { key: 'dalat', label: isVi ? 'Món Việt & Đà Lạt' : 'Vietnamese & Da Lat' },
    { key: 'western', label: isVi ? 'Pizza & Burger' : 'Pizza & Burgers' },
    { key: 'coffee-soda', label: isVi ? 'Cà phê & Nước ngọt' : 'Coffee & Sodas' },
    { key: 'tea-smoothie', label: isVi ? 'Trà trái cây & Sinh tố' : 'Fruit Teas & Smoothies' },
  ];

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

      <div ref={menuTopRef} className="scroll-mt-24 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {groupTabs.map((tab) => {
            const active = group === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setGroup(tab.key)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors border ${
                  active
                    ? 'bg-primary text-white border-primary shadow-sm'
                    : 'bg-surface-card text-on-surface-muted border-border-hairline hover:border-primary/40 hover:text-on-surface'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`ml-1.5 tabular-nums ${active ? 'text-white/80' : 'text-on-surface-muted/70'}`}>
                  ({groupCounts[tab.key]})
                </span>
              </button>
            );
          })}
        </div>

        {!loading && dishes.length > 0 && (
          <p className="text-xs text-on-surface-muted tabular-nums shrink-0">
            {isVi
              ? `Hiển thị ${startIndex + 1}–${Math.min(startIndex + PAGE_SIZE, dishes.length)} / ${dishes.length} món`
              : `Showing ${startIndex + 1}–${Math.min(startIndex + PAGE_SIZE, dishes.length)} of ${dishes.length} items`}
          </p>
        )}
      </div>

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
            onClick={() => {
              setQuery('');
              setGroup('all');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-primary text-primary text-xs font-semibold hover:bg-primary-tint transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('common.clearFilter')}</span>
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {paginatedDishes.map((dish) => {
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
                        loading="lazy"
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

          {totalPages > 1 && (
            <nav
              aria-label={isVi ? 'Phân trang thực đơn' : 'Menu pagination'}
              className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-border-hairline"
            >
              <p className="text-xs text-on-surface-muted tabular-nums">
                {isVi
                  ? `Trang ${safePage} / ${totalPages} · ${PAGE_SIZE} món mỗi trang`
                  : `Page ${safePage} of ${totalPages} · ${PAGE_SIZE} items per page`}
              </p>

              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => goToPage(safePage - 1)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-border-hairline bg-surface-card text-xs font-semibold text-on-surface hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{isVi ? 'Trước' : 'Prev'}</span>
                </button>

                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => {
                  const isCurrent = pageNum === safePage;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => goToPage(pageNum)}
                      aria-current={isCurrent ? 'page' : undefined}
                      className={`min-w-9 h-9 px-2.5 rounded-md text-xs font-semibold tabular-nums transition-colors border ${
                        isCurrent
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : 'bg-surface-card text-on-surface border-border-hairline hover:border-primary/40'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => goToPage(safePage + 1)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-border-hairline bg-surface-card text-xs font-semibold text-on-surface hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <span>{isVi ? 'Sau' : 'Next'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </nav>
          )}
        </>
      )}

      {totalCount > 0 && (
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
                {activeSession
                  ? `${t('inRoomBar.roomLabel')} ${activeSession.roomNumber}`
                  : isVi
                  ? 'Khách vãng lai'
                  : 'Walk-in Guest'}{' '}
                · {totalCount} {t('guestQr.cartItems')} ·{' '}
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
        onWalkInAdd={(svc) => {
          setScopeKey('walkin_dining');
          addItem(svc);
          setCartOpen(true);
        }}
      />

      <ServiceCartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        qrToken={activeSession?.qrToken || data?.restaurantQr?.qrToken || 'htx_dl_dining_qr02'}
        sessionToken={activeSession?.sessionToken || ''}
        isVerified={Boolean(activeSession)}
        isCheckedIn={Boolean(activeSession)}
        requireRoomPin={data?.utilities?.requireRoomPin ?? true}
        allowWalkIn={!activeSession}
        demoPaymentEnabled={data?.utilities?.demoPaymentEnabled !== false}
        tableSummary={data?.tableSummary || null}
        restaurantTables={data?.restaurantTables || []}
        vouchers={data?.vouchers || []}
        onVerified={(token, guestName) => {
          if (activeSession) {
            saveSession({ ...activeSession, sessionToken: token, guestName });
          }
        }}
        onOrderCreated={() => {
          showToast(t('common.added'), 'success');
        }}
      />
    </div>
  );
};
