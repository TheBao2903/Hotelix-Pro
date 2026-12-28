import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Wifi,
  Coffee,
  Clock,
  PhoneCall,
  UtensilsCrossed,
  Shirt,
  Car,
  Sparkles,
  BedDouble,
  Droplets,
  Plug,
  Wrench,
  Home,
  ClipboardList,
  BookOpen,
  ShoppingBag,
  Plus,
  Minus,
  Copy,
  Lock,
  Star,
  RefreshCw,
  ArrowLeft,
  CalendarClock,
  Tag,
  QrCode,
  Download,
  XCircle,
  MessageSquare,
} from 'lucide-react';
import { hotelService } from '@/services/hotelService';
import { ApiError } from '@/services/api';
import { useGuestSession } from '@/context/GuestSessionContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { formatDisplayDateTime } from '@/utils/date';
import { onImageFallback, resolveImageUrl } from '@/utils/image';
import { LanguageSwitcher } from '@/components/common/LanguageSwitcher';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { ServiceCartDrawer } from '@/components/drawers/ServiceCartDrawer';
import { ReviewModal } from '@/components/qr/ReviewModal';
import { AiChatWidget } from '@/components/common/AiChatWidget';
import { BackToTopButton } from '@/components/common/BackToTopButton';
import { DialogModal } from '@/components/common/DialogModal';
import { PinInput } from '@/components/common/PinInput';
import logoDark from '@/assets/logo-dark.png';
import type { GuestQrBootstrap, GuestServiceRequest, ServiceItem, ServiceOption } from '@/types/hotel';

type GuestTab = 'home' | 'services' | 'orders' | 'guide';

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  fnb: UtensilsCrossed,
  laundry: Shirt,
  transport: Car,
  'spa-tour': Sparkles,
  housekeeping: BedDouble,
  amenities: Droplets,
  borrow: Plug,
  maintenance: Wrench,
};

const PROGRESS_STEPS = ['pending', 'accepted', 'in_progress', 'completed'] as const;

export const GuestQrAppPage: React.FC = () => {
  const { qrToken = '' } = useParams<{ hotelSlug: string; qrToken: string }>();
  const { t, i18n } = useTranslation();
  const { getSessionToken, saveSession, clearSession } = useGuestSession();
  const { items: cartItems, totalCount, subtotal, addItem, updateQty, getServiceQty, setScopeKey } = useCart();
  const { showToast } = useToast();

  const [bootstrap, setBootstrap] = useState<GuestQrBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<GuestTab>('home');
  const [pricingGroup, setPricingGroup] = useState<'paid' | 'free'>('paid');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [selectedOptions, setSelectedOptions] = useState<Record<number, ServiceOption | null>>({});

  const [orders, setOrders] = useState<GuestServiceRequest[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [folioSummary, setFolioSummary] = useState({ total: 0, paid: 0, balance: 0 });
  const [cancellingCode, setCancellingCode] = useState<string | null>(null);

  const [cartOpen, setCartOpen] = useState(false);
  const [cartVoucherPreset, setCartVoucherPreset] = useState('');
  const [wifiOpen, setWifiOpen] = useState(false);
  const [breakfastOpen, setBreakfastOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('4829');
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [reviewOrderCode, setReviewOrderCode] = useState<string | null>(null);
  const [qrOrderModal, setQrOrderModal] = useState<GuestServiceRequest | null>(null);

  const sessionToken = getSessionToken(qrToken);

  useEffect(() => {
    if (qrToken) {
      setScopeKey(qrToken);
    }
  }, [qrToken, setScopeKey]);

  const loadBootstrap = useCallback(
    async (silent = false) => {
      if (!qrToken) return;
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }
      try {
        const res = await hotelService.resolveQr(qrToken, sessionToken || undefined);
        setBootstrap(res);
        setFolioSummary({
          total: res.stay.folioTotal,
          paid: res.stay.folioPaid,
          balance: res.stay.folioBalance,
        });
      } catch (e) {
        if (!silent) {
          setErrorMsg((e as Error).message);
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [qrToken, sessionToken]
  );

  const loadOrders = useCallback(async () => {
    if (!bootstrap?.stay.isCheckedIn) return;
    if (bootstrap.utilities.requireRoomPin && !sessionToken && !bootstrap.stay.isVerified) return;

    setOrdersLoading(true);
    try {
      const res = await hotelService.getGuestRequests(sessionToken || undefined, qrToken);
      setOrders(res.items);
      setFolioSummary({
        total: res.stay.folioTotal,
        paid: res.stay.folioPaid,
        balance: res.stay.folioBalance,
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearSession(qrToken);
      }
    } finally {
      setOrdersLoading(false);
    }
  }, [bootstrap, sessionToken, qrToken, clearSession]);

  useEffect(() => {
    loadBootstrap(false);
  }, [loadBootstrap]);

  useEffect(() => {
    if (!bootstrap) return;
    const roomLabel = pickLocalized(bootstrap.room as unknown as Record<string, unknown>, 'displayName', i18n.language);
    document.title = `${roomLabel} — ${bootstrap.hotel.name}`;
  }, [bootstrap, i18n.language]);

  useEffect(() => {
    if (bootstrap && (bootstrap.stay.isVerified || !bootstrap.utilities.requireRoomPin)) {
      loadOrders();
    }
  }, [bootstrap, loadOrders]);

  useEffect(() => {
    if (activeTab === 'orders' && bootstrap?.stay.isCheckedIn) {
      loadOrders();
    }
  }, [activeTab, bootstrap?.stay.isCheckedIn, loadOrders]);

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput.trim())) {
      showToast(t('guestQr.pinRequiredErr'), 'error');
      return;
    }
    setVerifyingPin(true);
    try {
      const res = await hotelService.verifyRoomPin({ qrToken, pinCode: pinInput.trim() });
      saveSession({
        sessionToken: res.sessionToken,
        qrToken: res.qrToken,
        roomNumber: res.roomNumber,
        guestName: res.guestName,
      });
      setPinModalOpen(false);
      setPinInput('');
      showToast(t('guestQr.pinVerifiedSuccess'), 'success');
      await loadBootstrap(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleCancelOrder = async (requestCode: string) => {
    setCancellingCode(requestCode);
    try {
      await hotelService.cancelGuestRequest(requestCode, { qrToken }, sessionToken || undefined);
      showToast(t('guestQr.cancelOrderSuccess'), 'success');
      await loadOrders();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setCancellingCode(null);
    }
  };

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val);
    showToast(t('common.copied'), 'info');
  };

  const handleAddService = (svc: ServiceItem) => {
    const defaultOpt = svc.options.length > 0 ? selectedOptions[svc.id] ?? svc.options[0] : null;
    addItem(svc, defaultOpt, 1);
    const name = pickLocalized(svc as unknown as Record<string, unknown>, 'name', i18n.language);
    showToast(`${t('common.added')}: ${name}`, 'success');
  };

  const openCategory = (group: 'paid' | 'free', catSlug: string) => {
    setPricingGroup(group);
    setSelectedCat(catSlug);
    setActiveTab('services');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const visibleCategories = useMemo(
    () => (bootstrap?.categories || []).filter((c) => c.pricingGroup === pricingGroup),
    [bootstrap?.categories, pricingGroup]
  );

  const visibleServices = useMemo(() => {
    return (bootstrap?.services || []).filter((s) => {
      if (s.pricingGroup !== pricingGroup) return false;
      if (selectedCat !== 'all' && s.categorySlug !== selectedCat) return false;
      return true;
    });
  }, [bootstrap?.services, pricingGroup, selectedCat]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-warm flex items-center justify-center p-6">
        <p className="text-sm text-on-surface-muted">{t('common.loading')}</p>
      </div>
    );
  }

  if (errorMsg || !bootstrap) {
    return (
      <div className="min-h-screen bg-surface-warm flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-xl bg-surface-card border border-border-hairline p-6 text-center space-y-4">
          <p className="text-sm text-on-surface">{errorMsg || t('common.loadErrorTitle')}</p>
          <Link to="/qr" className="inline-block px-5 py-2.5 rounded-md bg-primary text-white text-xs font-semibold">
            {t('common.backHome')}
          </Link>
        </div>
      </div>
    );
  }

  const { hotel, utilities, room, stay, categories, vouchers, compendium } = bootstrap;
  const roomDisplay = pickLocalized(room as unknown as Record<string, unknown>, 'displayName', i18n.language);
  const roomTypeDisplay = pickLocalized(room as unknown as Record<string, unknown>, 'roomTypeName', i18n.language);
  const zoneDisplay = pickLocalized(room as unknown as Record<string, unknown>, 'zoneName', i18n.language);

  const paidCategories = categories.filter((c) => c.pricingGroup === 'paid');
  const freeCategories = categories.filter((c) => c.pricingGroup === 'free');
  const openOrdersCount = orders.filter((o) => !['completed', 'cancelled'].includes(o.status)).length;
  const serviceVoucher = vouchers.find((v) => v.appliesTo === 'service' || v.appliesTo === 'all');

  return (
    <div className="min-h-screen bg-surface-warm flex justify-center">
      <div className="w-full max-w-[480px] min-h-screen bg-surface shadow-sm relative flex flex-col pb-32">
        <header className="bg-primary text-white px-5 pt-4 pb-6 rounded-b-2xl">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2 min-w-0">
              {activeTab !== 'home' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  aria-label={t('guestQr.backToRoomHome')}
                  className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              ) : (
                <Link
                  to="/"
                  aria-label={t('guestQr.backToHotelSite')}
                  className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Link>
              )}
              <img
                src={logoDark}
                alt={`DevnMarket · ${hotel.name}`}
                className="h-7 w-auto object-contain shrink-0"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <ThemeToggle variant="dark" />
              <AiChatWidget mode="icon-button" />
              <LanguageSwitcher variant="dark" />
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-semibold leading-tight">{roomDisplay}</h1>
              <p className="text-xs text-white/80 mt-0.5">
                {roomTypeDisplay ? `${roomTypeDisplay} · ` : ''}
                {zoneDisplay}
              </p>
              <p className="text-xs text-white/95 mt-2 font-medium">
                {t('guestQr.welcome')}, {stay.guestName || t('guestQr.guestDefault')}
              </p>
            </div>

            {stay.isCheckedIn && utilities.requireRoomPin && !stay.isVerified && (
              <button
                type="button"
                onClick={() => setPinModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md btn-champagne text-xs font-semibold shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{t('guestQr.verifyPinBtnLabel')}</span>
              </button>
            )}
          </div>
        </header>

        <div className="px-4 -mt-3 relative z-10">
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setWifiOpen(true)}
              className="rounded-xl bg-surface-card border border-border-hairline py-2.5 px-1 flex flex-col items-center gap-1 hover:border-primary/40 transition-colors min-h-[64px] justify-center"
            >
              <Wifi className="w-4 h-4 text-primary" />
              <span className="text-xs font-medium text-on-surface leading-tight">{t('guestQr.wifi')}</span>
            </button>
            <button
              type="button"
              onClick={() => setBreakfastOpen(true)}
              className="rounded-xl bg-surface-card border border-border-hairline py-2.5 px-1 flex flex-col items-center gap-1 hover:border-primary/40 transition-colors min-h-[64px] justify-center"
            >
              <Coffee className="w-4 h-4 text-primary" />
              <span className="text-xs font-medium text-on-surface leading-tight">{t('guestQr.breakfast')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className="rounded-xl bg-surface-card border border-border-hairline py-2.5 px-1 flex flex-col items-center gap-1 hover:border-primary/40 transition-colors min-h-[64px] justify-center"
            >
              <Clock className="w-4 h-4 text-primary" />
              <span className="text-[11px] font-medium text-on-surface leading-tight text-center">
                {t('guestQr.checkout')} {utilities.checkOutTime}
              </span>
            </button>
            <a
              href={`tel:${hotel.phone.replace(/\s+/g, '')}`}
              className="rounded-xl bg-surface-card border border-border-hairline py-2.5 px-1 flex flex-col items-center gap-1 hover:border-primary/40 transition-colors min-h-[64px] justify-center"
            >
              <PhoneCall className="w-4 h-4 text-primary" />
              <span className="text-xs font-medium text-on-surface leading-tight">{t('guestQr.frontDesk')}</span>
            </a>
          </div>
        </div>

        <main className="flex-1 px-4 pt-5 space-y-6">
          {!stay.isCheckedIn && (
            <div className="rounded-xl border border-accent/60 bg-accent-soft p-4 text-xs text-on-surface leading-relaxed">
              {t('guestQr.roomVacantNotice')}
            </div>
          )}

          {activeTab === 'home' && (
            <div className="space-y-6 animate-step">
              {serviceVoucher && (
                <div className="rounded-xl border border-accent/60 bg-accent-soft px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Tag className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wider text-accent-ink">
                        {t('guestQr.promoTag')} · {serviceVoucher.code}
                      </p>
                      <p className="text-xs text-on-surface leading-snug mt-0.5 line-clamp-2">
                        {pickLocalized(serviceVoucher as unknown as Record<string, unknown>, 'title', i18n.language)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCartVoucherPreset(serviceVoucher.code);
                      if (cartItems.length > 0) {
                        setCartOpen(true);
                      } else {
                        openCategory('paid', 'all');
                        showToast(`${t('booking.voucherQuickUse')}: ${serviceVoucher.code}`, 'info');
                      }
                    }}
                    className="px-3 py-2 rounded-md bg-surface-card border border-accent/70 text-xs font-semibold text-accent-ink hover:bg-primary hover:text-white hover:border-primary transition-colors shrink-0"
                  >
                    {t('guestQr.useVoucherBtn')}
                  </button>
                </div>
              )}

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-on-surface">{t('guestQr.tabPaid')}</h2>
                  <button
                    type="button"
                    onClick={() => openCategory('paid', 'all')}
                    className="text-xs font-semibold text-primary hover:text-accent-ink"
                  >
                    {t('common.viewAll')}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {paidCategories.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat.slug] || Sparkles;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => openCategory('paid', cat.slug)}
                        className="rounded-xl bg-surface-card border border-border-hairline p-4 text-left space-y-2 hover:border-primary/45 transition-colors"
                      >
                        <div className="w-9 h-9 rounded-lg bg-primary-tint text-primary flex items-center justify-center">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-on-surface leading-snug">
                            {pickLocalized(cat as unknown as Record<string, unknown>, 'name', i18n.language)}
                          </p>
                          <p className="text-xs text-on-surface-muted mt-0.5 line-clamp-2 leading-relaxed">
                            {pickLocalized(cat as unknown as Record<string, unknown>, 'description', i18n.language)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-on-surface">{t('guestQr.tabFree')}</h2>
                  <button
                    type="button"
                    onClick={() => openCategory('free', 'all')}
                    className="text-xs font-semibold text-primary hover:text-accent-ink"
                  >
                    {t('common.viewAll')}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {freeCategories.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat.slug] || BedDouble;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => openCategory('free', cat.slug)}
                        className="rounded-xl bg-surface-card border border-border-hairline p-3.5 text-left flex items-center gap-3 hover:border-primary/45 transition-colors min-h-[60px]"
                      >
                        <div className="w-9 h-9 rounded-lg bg-surface-warm text-primary flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <p className="text-xs font-semibold text-on-surface leading-snug">
                          {pickLocalized(cat as unknown as Record<string, unknown>, 'name', i18n.language)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'services' && (
            <div className="space-y-4 animate-step">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border-hairline bg-surface-card p-1">
                <button
                  type="button"
                  onClick={() => {
                    setPricingGroup('paid');
                    setSelectedCat('all');
                  }}
                  className={`py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    pricingGroup === 'paid' ? 'bg-primary text-white' : 'text-on-surface-muted'
                  }`}
                >
                  {t('guestQr.tabPaid')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPricingGroup('free');
                    setSelectedCat('all');
                  }}
                  className={`py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    pricingGroup === 'free' ? 'bg-primary text-white' : 'text-on-surface-muted'
                  }`}
                >
                  {t('guestQr.tabFree')}
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCat('all')}
                  className={`px-3.5 py-2 rounded-full text-xs font-medium border shrink-0 transition-colors ${
                    selectedCat === 'all'
                      ? 'bg-primary-tint border-primary/35 text-primary font-semibold'
                      : 'bg-surface-card border-border-hairline text-on-surface-muted'
                  }`}
                >
                  {t('common.all')}
                </button>
                {visibleCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCat(cat.slug)}
                    className={`px-3.5 py-2 rounded-full text-xs font-medium border shrink-0 transition-colors ${
                      selectedCat === cat.slug
                        ? 'bg-primary-tint border-primary/35 text-primary font-semibold'
                        : 'bg-surface-card border-border-hairline text-on-surface-muted'
                    }`}
                  >
                    {pickLocalized(cat as unknown as Record<string, unknown>, 'name', i18n.language)}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {visibleServices.map((svc) => {
                  const name = pickLocalized(svc as unknown as Record<string, unknown>, 'name', i18n.language);
                  const desc = pickLocalized(svc as unknown as Record<string, unknown>, 'shortDesc', i18n.language);
                  const activeOpt = svc.options.length > 0 ? selectedOptions[svc.id] ?? svc.options[0] : null;
                  const unitPrice = svc.isFree ? 0 : Math.max(0, svc.price + (activeOpt?.priceDelta || 0));
                  const cartKey = `${svc.id}_${activeOpt?.id || 0}`;
                  const inCartQty = getServiceQty(svc.id, activeOpt?.id || 0);

                  return (
                    <div
                      key={svc.id}
                      className="rounded-xl bg-surface-card border border-border-hairline p-3.5 flex gap-3.5 items-start"
                    >
                      {!svc.isFree && (
                        <div className="w-20 h-20 rounded-lg overflow-hidden bg-surface-warm shrink-0">
                          <img
                            src={resolveImageUrl(svc.imageUrl, svc.slug)}
                            onError={onImageFallback}
                            alt={name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-on-surface leading-snug">{name}</h3>
                            <p className="text-xs text-on-surface-muted mt-0.5 leading-relaxed">{desc}</p>
                            {svc.slaMinutes > 0 && (
                              <p className="text-[11px] text-on-surface-muted mt-1 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>
                                  {t('guestQr.slaPrefix')} {svc.slaMinutes} {t('guestQr.slaUnit')}
                                </span>
                              </p>
                            )}
                          </div>
                          {svc.requiresSchedule && (
                            <CalendarClock className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" aria-label={t('servicesPage.scheduleBadge')} />
                          )}
                        </div>

                        {svc.options.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {svc.options.map((opt) => {
                              const picked = activeOpt?.id === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setSelectedOptions((prev) => ({ ...prev, [svc.id]: opt }))}
                                  className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${
                                    picked
                                      ? 'border-primary bg-primary-tint text-primary font-semibold'
                                      : 'border-border-hairline bg-surface text-on-surface-muted'
                                  }`}
                                >
                                  {pickLocalized(opt as unknown as Record<string, unknown>, 'name', i18n.language)}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-sm font-semibold text-primary tabular-nums">
                            {unitPrice === 0 ? t('common.free') : formatVnd(unitPrice, i18n.language)}
                          </span>

                          {inCartQty > 0 ? (
                            <div className="inline-flex items-center rounded-lg border border-primary/40 bg-primary-tint">
                              <button
                                type="button"
                                aria-label={`${t('guestQr.decreaseQtyAria')} ${name}`}
                                onClick={() => updateQty(cartKey, inCartQty - 1)}
                                className="w-10 h-10 flex items-center justify-center text-primary"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="w-7 text-center text-xs font-semibold text-primary tabular-nums">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                aria-label={`${t('guestQr.increaseQtyAria')} ${name}`}
                                onClick={() => handleAddService(svc)}
                                className="w-10 h-10 flex items-center justify-center text-primary"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`${t('guestQr.addToCartAria')} ${name}`}
                              onClick={() => handleAddService(svc)}
                              className="w-10 h-10 rounded-lg bg-primary text-white flex items-center justify-center hover:bg-primary-hover active:scale-95 transition-transform"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-4 animate-step">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-on-surface">{t('guestQr.ordersTitle')}</h2>
                <button
                  type="button"
                  onClick={loadOrders}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-accent-ink"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                  <span>{t('common.refresh')}</span>
                </button>
              </div>

              {stay.isCheckedIn && utilities.requireRoomPin && !stay.isVerified ? (
                <div className="rounded-xl border border-border-hairline bg-surface-card p-6 text-center space-y-3">
                  <Lock className="w-7 h-7 text-accent-ink mx-auto" />
                  <p className="text-sm font-semibold text-on-surface">{t('guestQr.verifyPinTitle')}</p>
                  <p className="text-xs text-on-surface-muted leading-relaxed">{t('guestQr.verifyPinDesc')}</p>
                  <button
                    type="button"
                    onClick={() => setPinModalOpen(true)}
                    className="px-5 py-2.5 rounded-md bg-primary text-white text-xs font-semibold"
                  >
                    {t('guestQr.verifyBtn')}
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-primary text-white p-4 grid grid-cols-3 gap-2">
                    <div className="flex flex-col justify-between">
                      <p className="text-[11px] text-white/80 leading-snug">{t('guestQr.folioSummary')}</p>
                      <p className="text-sm sm:text-base font-semibold tabular-nums mt-1.5">
                        {formatVnd(folioSummary.total, i18n.language)}
                      </p>
                    </div>
                    <div className="flex flex-col justify-between text-center">
                      <p className="text-[11px] text-white/80 leading-snug">{t('guestQr.folioPaid')}</p>
                      <p className="text-sm sm:text-base font-semibold tabular-nums mt-1.5 text-white/95">
                        {formatVnd(folioSummary.paid, i18n.language)}
                      </p>
                    </div>
                    <div className="flex flex-col justify-between text-right">
                      <p className="text-[11px] text-white/80 leading-snug">{t('guestQr.folioBalance')}</p>
                      <p className="text-sm sm:text-base font-semibold text-accent tabular-nums mt-1.5">
                        {formatVnd(folioSummary.balance, i18n.language)}
                      </p>
                    </div>
                  </div>

                  {orders.length === 0 ? (
                    <div className="rounded-xl border border-border-hairline bg-surface-card p-6 text-center text-xs text-on-surface-muted">
                      {t('guestQr.emptyOrders')}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {orders.map((ord) => {
                        const deptLabel = t(`guestQr.departments.${ord.departmentCode}` as never, {
                          defaultValue: ord.departmentCode,
                        });
                        const statusLabel = t(`guestQr.status.${ord.status}` as never, {
                          defaultValue: ord.status,
                        });
                        const payStatusLabel = t(`guestQr.paymentStatus.${ord.paymentStatus}` as never, {
                          defaultValue: ord.paymentStatus,
                        });
                        const stepIdx = PROGRESS_STEPS.indexOf(ord.status as (typeof PROGRESS_STEPS)[number]);
                        const canOpenQr =
                          ord.paymentMethod === 'vietqr_sepay' &&
                          ord.paymentStatus === 'unpaid' &&
                          Boolean(ord.vietQrUrl) &&
                          ord.status !== 'cancelled';

                        return (
                          <article
                            key={ord.id}
                            className="rounded-xl bg-surface-card border border-border-hairline p-4 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs font-semibold text-primary">{ord.requestCode}</span>
                                  <span className="text-xs px-2 py-0.5 rounded-full bg-surface-warm text-on-surface-muted">
                                    {deptLabel}
                                  </span>
                                </div>
                                <p className="text-[11px] text-on-surface-muted mt-1 tabular-nums">
                                  {t('guestQr.orderCreatedLabel')}: {formatDisplayDateTime(ord.createdAt, i18n.language)}
                                </p>
                              </div>
                              <span
                                className={`text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 ${
                                  ord.status === 'completed'
                                    ? 'bg-primary-tint text-primary'
                                    : ord.status === 'cancelled'
                                    ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                    : 'bg-accent-soft text-accent-ink'
                                }`}
                              >
                                {statusLabel}
                              </span>
                            </div>

                            {ord.scheduledAt && (
                              <div className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md bg-primary-tint/70 text-primary font-medium tabular-nums">
                                <CalendarClock className="w-3.5 h-3.5" />
                                <span>
                                  {t('guestQr.orderScheduledLabel')}: {formatDisplayDateTime(ord.scheduledAt, i18n.language)}
                                </span>
                              </div>
                            )}

                            <div className="space-y-1 text-xs text-on-surface">
                              {ord.items.map((it) => (
                                <div key={it.id} className="flex justify-between gap-2">
                                  <span>
                                    <strong>{it.quantity}×</strong>{' '}
                                    {pickLocalized(it as unknown as Record<string, unknown>, 'serviceName', i18n.language)}
                                    {it.optionName ? ` (${it.optionName})` : ''}
                                  </span>
                                  {it.lineTotal > 0 && (
                                    <span className="tabular-nums text-on-surface-muted shrink-0">
                                      {formatVnd(it.lineTotal, i18n.language)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>

                            {ord.guestNote && (
                              <p className="text-xs text-on-surface-muted bg-surface rounded-md px-3 py-2 border border-border-hairline">
                                <strong>{t('common.note')}:</strong> {ord.guestNote}
                              </p>
                            )}

                            {ord.staffNote && (
                              <p className="text-xs text-primary bg-primary-tint/60 rounded-md px-3 py-2 flex items-start gap-1.5">
                                <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>
                                  <strong>{t('guestQr.staffNoteLabel')}:</strong> {ord.staffNote}
                                </span>
                              </p>
                            )}

                            {ord.status !== 'cancelled' && (
                              <div className="grid grid-cols-4 gap-1 pt-1" aria-label={statusLabel}>
                                {PROGRESS_STEPS.map((st, idx) => (
                                  <div
                                    key={st}
                                    className={`h-1.5 rounded-full transition-colors ${
                                      idx <= stepIdx ? 'bg-primary' : 'bg-border-hairline'
                                    }`}
                                  />
                                ))}
                              </div>
                            )}

                            <div className="pt-2.5 border-t border-border-hairline flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-primary tabular-nums">
                                  {ord.totalAmount === 0 ? t('common.free') : formatVnd(ord.totalAmount, i18n.language)}
                                </span>
                                {ord.totalAmount > 0 && (
                                  <span className="text-[11px] px-2 py-0.5 rounded bg-surface-warm text-on-surface-muted">
                                    {payStatusLabel}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                {canOpenQr && (
                                  <button
                                    type="button"
                                    onClick={() => setQrOrderModal(ord)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md btn-champagne text-xs font-semibold"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                    <span>{t('guestQr.openVietQrBtn')}</span>
                                  </button>
                                )}

                                {ord.status === 'pending' && (
                                  <button
                                    type="button"
                                    disabled={cancellingCode === ord.requestCode}
                                    onClick={() => handleCancelOrder(ord.requestCode)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 text-xs font-medium disabled:opacity-50"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>{t('guestQr.cancelOrderBtn')}</span>
                                  </button>
                                )}

                                {ord.status === 'completed' && !ord.review && (
                                  <button
                                    type="button"
                                    onClick={() => setReviewOrderCode(ord.requestCode)}
                                    className="inline-flex items-center gap-1 text-accent-ink font-semibold hover:underline"
                                  >
                                    <Star className="w-3.5 h-3.5 fill-accent-deep text-accent-deep" />
                                    <span>{t('guestQr.rateService')}</span>
                                  </button>
                                )}

                                {ord.review && (
                                  <span className="inline-flex items-center gap-1 text-primary font-semibold">
                                    <Star className="w-3.5 h-3.5 fill-accent-deep text-accent-deep" />
                                    {ord.review.rating}/5
                                  </span>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === 'guide' && (
            <div className="space-y-4 animate-step">
              <h2 className="font-display text-lg font-semibold text-on-surface">{t('guestQr.guideTitle')}</h2>
              <div className="space-y-3">
                {compendium.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-surface-card border border-border-hairline p-4 space-y-1.5"
                  >
                    <h3 className="text-sm font-semibold text-on-surface">
                      {pickLocalized(item as unknown as Record<string, unknown>, 'title', i18n.language)}
                    </h3>
                    <p className="text-xs text-on-surface-muted leading-relaxed">
                      {pickLocalized(item.data as unknown as Record<string, unknown>, 'body', i18n.language)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>

        {totalCount > 0 && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 w-full max-w-[448px] px-4 z-30 animate-sheet">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="w-full rounded-xl bg-primary text-white px-4 py-3.5 shadow-xl flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 text-xs min-w-0">
                <span className="w-7 h-7 rounded-md bg-white/15 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4 text-accent" />
                </span>
                <span className="font-semibold truncate">
                  {totalCount} {t('guestQr.cartItems')} ·{' '}
                  <span className="tabular-nums">
                    {subtotal === 0 ? t('common.free') : formatVnd(subtotal, i18n.language)}
                  </span>
                </span>
              </div>
              <span className="px-3 py-1.5 rounded-md btn-champagne text-xs font-semibold shrink-0">
                {t('guestQr.checkoutCart')} →
              </span>
            </button>
          </div>
        )}

        <BackToTopButton bottomClass={totalCount > 0 ? 'bottom-36' : 'bottom-20'} />

        <nav
          aria-label="Room portal navigation"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-surface-card border-t border-border-hairline grid grid-cols-4 h-16 z-30"
        >
          {[
            { key: 'home' as const, icon: Home, label: t('guestQr.navHome') },
            { key: 'services' as const, icon: UtensilsCrossed, label: t('guestQr.navServices') },
            { key: 'orders' as const, icon: ClipboardList, label: t('guestQr.navOrders'), badge: openOrdersCount },
            { key: 'guide' as const, icon: BookOpen, label: t('guestQr.navGuide') },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.key)}
                className={`flex flex-col items-center justify-center gap-1 text-xs relative transition-colors ${
                  active ? 'text-primary font-semibold' : 'text-on-surface-muted'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {tab.badge && tab.badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-accent text-on-accent text-[10px] font-bold flex items-center justify-center">
                      {tab.badge}
                    </span>
                  ) : null}
                </div>
                <span className="leading-none">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <ServiceCartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          qrToken={qrToken}
          sessionToken={sessionToken}
          isVerified={stay.isVerified}
          isCheckedIn={stay.isCheckedIn}
          requireRoomPin={utilities.requireRoomPin}
          vouchers={vouchers}
          initialVoucherCode={cartVoucherPreset}
          onVerified={(token, guestName) => {
            saveSession({
              sessionToken: token,
              qrToken,
              roomNumber: room.roomNumber,
              guestName,
            });
            loadBootstrap(true);
          }}
          onOrderCreated={() => {
            loadOrders();
            setActiveTab('orders');
          }}
        />

        <ReviewModal
          open={Boolean(reviewOrderCode)}
          requestCode={reviewOrderCode || ''}
          qrToken={qrToken}
          sessionToken={sessionToken}
          onClose={() => setReviewOrderCode(null)}
          onSubmitted={loadOrders}
        />

        <DialogModal
          open={wifiOpen}
          onClose={() => setWifiOpen(false)}
          title={t('guestQr.wifiModalTitle')}
          maxWidthClass="max-w-sm"
        >
          <div className="p-5 space-y-3 text-sm">
            <div className="rounded-lg bg-surface border border-border-hairline p-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-on-surface-muted">{t('guestQr.wifiNetwork')}</p>
                <p className="font-semibold text-on-surface mt-0.5">{utilities.wifiSsid}</p>
              </div>
              <button
                type="button"
                aria-label={`${t('common.copy')} ${t('guestQr.wifiNetwork')}`}
                onClick={() => copyText(utilities.wifiSsid)}
                className="w-10 h-10 rounded-md border border-border-hairline bg-surface-card flex items-center justify-center text-primary hover:bg-primary-tint"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-lg bg-surface border border-border-hairline p-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-on-surface-muted">{t('guestQr.wifiPass')}</p>
                <p className="font-mono font-semibold text-on-surface mt-0.5">{utilities.wifiPassword}</p>
              </div>
              <button
                type="button"
                aria-label={`${t('common.copy')} ${t('guestQr.wifiPass')}`}
                onClick={() => copyText(utilities.wifiPassword)}
                className="w-10 h-10 rounded-md border border-border-hairline bg-surface-card flex items-center justify-center text-primary hover:bg-primary-tint"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        </DialogModal>

        <DialogModal
          open={breakfastOpen}
          onClose={() => setBreakfastOpen(false)}
          title={t('guestQr.breakfastModalTitle')}
          maxWidthClass="max-w-sm"
        >
          <div className="p-5 space-y-4">
            <div className="rounded-lg bg-primary-tint/70 border border-primary/20 p-4 text-center">
              <p className="text-xs text-on-surface-muted">{t('guestQr.breakfast')}</p>
              <p className="font-display text-2xl font-semibold text-primary mt-1 tabular-nums">
                {utilities.breakfastHours}
              </p>
            </div>
            <p className="text-xs text-on-surface-muted leading-relaxed">{t('guestQr.breakfastModalDesc')}</p>
            <button
              type="button"
              onClick={() => {
                setBreakfastOpen(false);
                openCategory('paid', 'fnb');
              }}
              className="w-full py-3 rounded-md btn-champagne text-xs font-semibold"
            >
              {t('guestQr.orderBreakfastBtn')}
            </button>
          </div>
        </DialogModal>

        <DialogModal
          open={pinModalOpen}
          onClose={() => setPinModalOpen(false)}
          title={t('guestQr.verifyPinTitle')}
          subtitle={t('guestQr.verifyPinDesc')}
          maxWidthClass="max-w-sm"
        >
          <form onSubmit={handleVerifyPin} className="p-5 space-y-4">
            <PinInput
              value={pinInput}
              onChange={setPinInput}
              labelPrefix={t('qrAccess.pinLabel')}
              idPrefix="guest-modal-pin"
              autoFocus
            />
            <button
              type="submit"
              disabled={verifyingPin}
              className="w-full py-3 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 transition-colors"
            >
              {verifyingPin ? t('common.loading') : t('guestQr.verifyBtn')}
            </button>
          </form>
        </DialogModal>

        <DialogModal
          open={Boolean(qrOrderModal)}
          onClose={() => setQrOrderModal(null)}
          title={t('guestQr.vietQrModalTitle')}
          subtitle={qrOrderModal ? `${t('guestQr.orderCodeLabel')}: ${qrOrderModal.requestCode}` : undefined}
          maxWidthClass="max-w-sm"
        >
          {qrOrderModal && (
            <div className="p-5 space-y-4 text-center">
              {qrOrderModal.vietQrUrl && (
                <img
                  src={qrOrderModal.vietQrUrl}
                  alt={`VietQR ${qrOrderModal.requestCode}`}
                  className="w-56 h-56 mx-auto rounded-lg border border-border-hairline bg-white p-2 object-contain"
                />
              )}
              <div className="rounded-lg bg-surface border border-border-hairline p-3.5 space-y-2 text-xs text-left">
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-muted">{t('common.total')}</span>
                  <button
                    type="button"
                    onClick={() => copyText(String(qrOrderModal.totalAmount))}
                    className="inline-flex items-center gap-1 font-semibold text-primary tabular-nums"
                  >
                    <span>{formatVnd(qrOrderModal.totalAmount, i18n.language)}</span>
                    <Copy className="w-3.5 h-3.5 text-accent-ink" />
                  </button>
                </div>
                {qrOrderModal.bankInfo && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-on-surface-muted">{t('booking.accountNo')} ({qrOrderModal.bankInfo.bankCode})</span>
                      <button
                        type="button"
                        onClick={() => copyText(qrOrderModal.bankInfo!.accountNo)}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-on-surface"
                      >
                        <span>{qrOrderModal.bankInfo.accountNo}</span>
                        <Copy className="w-3.5 h-3.5 text-accent-ink" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-on-surface-muted">{t('booking.transferContent')}</span>
                      <button
                        type="button"
                        onClick={() => copyText(qrOrderModal.bankInfo!.transferContent)}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-primary"
                      >
                        <span>{qrOrderModal.bankInfo.transferContent}</span>
                        <Copy className="w-3.5 h-3.5 text-accent-ink" />
                      </button>
                    </div>
                  </>
                )}
              </div>
              {qrOrderModal.vietQrUrl && (
                <a
                  href={qrOrderModal.vietQrUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={`VietQR-${qrOrderModal.requestCode}.png`}
                  className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-md border border-border-hairline bg-surface text-xs font-semibold text-on-surface hover:border-primary/40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('booking.downloadQr')}</span>
                </a>
              )}
            </div>
          )}
        </DialogModal>
      </div>
    </div>
  );
};
