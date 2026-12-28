import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  CalendarCheck2,
  QrCode,
  Wifi,
  UtensilsCrossed,
  Sparkles,
  BedDouble,
  Car,
  Shirt,
  Coffee,
  Headphones,
  Maximize2,
  Users,
  Pause,
  Play,
  MapPin,
} from 'lucide-react';
import { useHotel } from '@/context/HotelContext';
import { formatVnd, pickLocalized } from '@/i18n/localize';
import { DALAT_PINE_VALLEY_IMAGE, onImageFallback, resolveImageUrl } from '@/utils/image';
import { Reveal } from '@/components/common/Reveal';

export const HomePage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { data, loading } = useHotel();
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const slides = useMemo(() => {
    if (data?.heroSlides && data.heroSlides.length > 0) {
      return data.heroSlides;
    }
    return [
      {
        id: 1,
        slug: 'slide-1-room',
        titleVi: t('home.heroTitle'),
        titleEn: t('home.heroTitle'),
        data: { image: '/uploads/hero-room-305.jpg', captionVi: t('home.heroSubtitle'), captionEn: t('home.heroSubtitle') },
      },
    ];
  }, [data?.heroSlides, t]);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [slides.length, paused]);

  const site = (data?.siteProfile || {}) as Record<string, unknown>;
  const heroTitle = pickLocalized(site, 'heroTitle', i18n.language) || t('home.heroTitle');
  const heroSubtitleDefault = pickLocalized(site, 'heroSubtitle', i18n.language) || t('home.heroSubtitle');
  const roomsTitle = pickLocalized(site, 'roomsTitle', i18n.language) || t('home.roomsTitle');
  const roomsSubtitle = pickLocalized(site, 'roomsSubtitle', i18n.language) || t('home.roomsSubtitle');
  const diningTitle = pickLocalized(site, 'diningTitle', i18n.language) || t('home.diningTitle');
  const amenitiesTitle = pickLocalized(site, 'amenitiesTitle', i18n.language) || t('home.servicesTitle');
  const amenitiesSubtitle = pickLocalized(site, 'amenitiesSubtitle', i18n.language) || t('home.servicesSubtitle');
  const amenitiesPhoto = data?.siteProfile?.amenitiesImage
    ? resolveImageUrl(data.siteProfile.amenitiesImage)
    : DALAT_PINE_VALLEY_IMAGE;
  const hotelAddressShort = data?.hotel
    ? pickLocalized(data.hotel as unknown as Record<string, unknown>, 'address', i18n.language)
    : '18 Trần Hưng Đạo · Đà Lạt';

  const activeSlide = slides[slideIdx] || slides[0];
  const activeImage = resolveImageUrl(activeSlide?.data?.image, activeSlide?.slug);
  const activeCaption = activeSlide?.data
    ? pickLocalized(activeSlide.data as unknown as Record<string, unknown>, 'caption', i18n.language)
    : heroSubtitleDefault;

  const rooms = data?.roomTypes || [];
  const featuredDining = data?.featuredDining || [];
  const demoQrPath = data?.demoRoom?.qrPath || '/qr';

  const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
    utensils: UtensilsCrossed,
    sparkles: Sparkles,
    car: Car,
    shirt: Shirt,
    coffee: Coffee,
    headphones: Headphones,
    wifi: Wifi,
    bed: BedDouble,
  };

  const defaultAmenities = [
    {
      icon: 'utensils',
      titleVi: 'Ẩm thực Đà Lạt & Trà chiều tại phòng',
      titleEn: 'Da Lat Cuisine & In-Room Afternoon Tea',
      descVi: 'Lẩu gà lá é, bữa sáng kiểu Âu, trà Atisô mật ong và cà phê Cầu Đất phin gỗ giao nóng tận cửa phòng.',
      descEn: 'Chicken hotpot, European breakfast, honey artichoke tea, and Cau Dat phin coffee served warm.',
    },
    {
      icon: 'sparkles',
      titleVi: 'Spa thảo mộc & Tour săn mây bình minh',
      titleEn: 'Herbal Spa & Sunrise Cloud-Hunting Tours',
      descVi: 'Đặt lịch massage tinh dầu thông đỏ hoặc xe Jeep săn mây Cầu Đất linh hoạt theo khung giờ.',
      descEn: 'Schedule red-pine herbal massage or Cau Dat sunrise cloud-hunting tours at your preferred slot.',
    },
    {
      icon: 'car',
      titleVi: 'Xe riêng sân bay Liên Khương & Thuê xe máy',
      titleEn: 'Lien Khuong Airport Transfers & Scooters',
      descVi: 'Đưa đón đúng giờ bằng xe 4–7 chỗ hoặc giao xe tay ga đời mới tận sảnh trong 15 phút.',
      descEn: 'Punctual private airport transfers or modern scooters delivered to the lobby within 15 minutes.',
    },
    {
      icon: 'shirt',
      titleVi: 'Giặt sấy & Ủi hơi nước trong ngày',
      titleEn: 'Same-Day Laundry & Steam Pressing',
      descVi: 'Nhân viên buồng phòng nhận đồ trực tiếp tại phòng, giao trả thơm sạch gọn gàng.',
      descEn: 'Door-to-door garment pickup and crisp same-day return by our housekeeping team.',
    },
    {
      icon: 'coffee',
      titleVi: 'Tiện ích buồng phòng miễn phí 24/7',
      titleEn: 'Complimentary 24/7 Room Care',
      descVi: 'Yêu cầu dọn phòng, thêm khăn, gối lông vũ, mượn máy sấy, bàn ủi hoặc báo kỹ thuật không tốn phí.',
      descEn: 'Request room refresh, extra towels, pillows, hair dryer, iron, or technical support at no cost.',
    },
    {
      icon: 'headphones',
      titleVi: 'Lễ tân & Trợ lý lưu trú song ngữ',
      titleEn: 'Bilingual Front Desk & Stay Concierge',
      descVi: 'Hỗ trợ lịch trình tham quan, nhận phòng linh hoạt và chăm sóc toàn bộ kỳ nghỉ tại số 18 Trần Hưng Đạo.',
      descEn: 'Tailored itinerary advice, seamless check-in, and round-the-clock care at 18 Tran Hung Dao.',
    },
  ];

  const amenitiesList =
    Array.isArray(data?.siteProfile?.amenitiesList) && data.siteProfile.amenitiesList.length > 0
      ? data.siteProfile.amenitiesList
      : defaultAmenities;

  return (
    <div className="bg-surface">
      <section className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 pt-6 pb-14">
        <div
          className="relative rounded-2xl overflow-hidden bg-primary min-h-[520px] lg:min-h-[600px] flex items-end shadow-lg"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <img
            key={activeSlide?.slug || slideIdx}
            src={activeImage}
            onError={onImageFallback}
            alt={t('brand.fullName')}
            className="absolute inset-0 w-full h-full object-cover animate-hero-media"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#102620]/90 via-[#102620]/55 to-[#102620]/15" />

          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-14 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="max-w-xl space-y-5 animate-hero-copy">
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[48px] font-semibold text-white leading-[1.15] tracking-[-0.02em]">
                {heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-white/90 leading-relaxed max-w-lg">
                {activeCaption || heroSubtitleDefault}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/booking"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-md btn-champagne text-sm font-semibold"
                >
                  <CalendarCheck2 className="w-4 h-4" />
                  <span>{t('home.heroPrimaryCta')}</span>
                </Link>
                <a
                  href="#rooms-showcase"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-md bg-white/10 backdrop-blur-sm border border-white/35 text-white text-sm font-medium hover:bg-white/20 transition-colors"
                >
                  <span>{t('home.heroSecondaryCta')}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            {slides.length > 1 && (
              <div className="flex items-center gap-2.5 self-start lg:self-end">
                <div className="flex items-center gap-2">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={pickLocalized(s as unknown as Record<string, unknown>, 'title', i18n.language)}
                      aria-current={idx === slideIdx ? 'true' : undefined}
                      className={`relative w-14 h-10 sm:w-16 sm:h-11 rounded-md overflow-hidden border transition-opacity ${
                        idx === slideIdx
                          ? 'border-accent ring-2 ring-accent/70 opacity-100'
                          : 'border-white/35 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={resolveImageUrl(s.data?.image, s.slug)}
                        onError={onImageFallback}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPaused((v) => !v)}
                  aria-label={paused ? t('home.playSlides') : t('home.pauseSlides')}
                  className="w-10 h-10 rounded-full bg-black/35 backdrop-blur-sm border border-white/30 text-white flex items-center justify-center hover:bg-black/50 transition-colors shrink-0"
                >
                  {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section id="rooms-showcase" className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 py-14">
        <Reveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface tracking-[-0.015em]">
                {roomsTitle}
              </h2>
              <p className="text-sm text-on-surface-muted mt-2 max-w-xl leading-relaxed">
                {roomsSubtitle}
              </p>
            </div>
            <Link
              to="/booking"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-accent-ink transition-colors shrink-0"
            >
              <span>{t('common.bookNow')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
          {(loading ? Array.from({ length: 4 }) : rooms).map((room: any, idx) => {
            if (!room) {
              return (
                <div
                  key={idx}
                  className="h-80 rounded-xl bg-surface-warm animate-pulse border border-border-hairline"
                />
              );
            }
            const name = pickLocalized(room, 'name', i18n.language);
            const view = pickLocalized(room, 'view', i18n.language);
            const bed = pickLocalized(room, 'bedType', i18n.language);
            const img = resolveImageUrl(room.images?.[0], room.slug);

            return (
              <Reveal key={room.id} delayMs={idx * 55}>
                <Link to={`/rooms/${room.slug}`} className="card-editorial block h-full">
                  <article className="card-surface h-full rounded-xl bg-surface-card border border-border-hairline overflow-hidden flex flex-col">
                    <div className="aspect-[16/10] overflow-hidden bg-surface-warm">
                      <img
                        src={img}
                        onError={onImageFallback}
                        alt={name}
                        className="card-media w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-muted mb-2">
                          <span className="inline-flex items-center gap-1">
                            <Maximize2 className="w-3.5 h-3.5 text-primary" />
                            {room.areaSqm} m²
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-primary" />
                            {room.maxGuests} {t('common.guests')}
                          </span>
                          <span>· {bed}</span>
                        </div>
                        <h3 className="font-display text-xl font-semibold text-on-surface">
                          {name}
                        </h3>
                        <p className="text-xs text-on-surface-muted mt-1.5 leading-relaxed">{view}</p>
                      </div>

                      <div className="pt-4 border-t border-border-hairline flex items-baseline justify-between gap-2">
                        <div className="whitespace-nowrap">
                          <span className="text-lg font-semibold text-primary tabular-nums">
                            {formatVnd(room.basePrice, i18n.language)}
                          </span>
                          <span className="text-xs text-on-surface-muted ml-1">{t('common.perNight')}</span>
                        </div>
                        <span className="text-xs font-semibold text-accent-ink inline-flex items-center gap-1">
                          {t('common.viewDetails')}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </article>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 py-14 border-t border-border-hairline">
        <Reveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface tracking-[-0.015em]">
              {diningTitle}
            </h2>
            <Link
              to="/dining"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-accent-ink transition-colors shrink-0"
            >
              <span>{t('home.diningViewMenu')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredDining.map((dish, idx) => {
            const name = pickLocalized(dish as unknown as Record<string, unknown>, 'name', i18n.language);
            const desc = pickLocalized(dish as unknown as Record<string, unknown>, 'shortDesc', i18n.language);
            return (
              <Reveal key={dish.id} delayMs={idx * 45}>
                <Link to="/dining" className="card-editorial block h-full">
                  <article className="card-surface h-full rounded-xl bg-surface-card border border-border-hairline overflow-hidden flex flex-col">
                    <div className="aspect-[4/3] overflow-hidden bg-surface-warm">
                      <img
                        src={resolveImageUrl(dish.imageUrl, dish.slug)}
                        onError={onImageFallback}
                        alt={name}
                        className="card-media w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-on-surface leading-snug">
                          {name}
                        </h3>
                        <p className="text-xs text-on-surface-muted mt-1.5 line-clamp-2 leading-relaxed">{desc}</p>
                      </div>
                      <p className="text-sm font-semibold text-accent-ink tabular-nums">
                        {formatVnd(dish.price, i18n.language)}
                      </p>
                    </div>
                  </article>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="bg-surface-warm border-y border-border-hairline py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14">
          <Reveal>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-28">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-on-surface tracking-[-0.015em]">
                    {amenitiesTitle}
                  </h2>
                  <p className="text-sm text-on-surface-muted mt-2.5 leading-relaxed">
                    {amenitiesSubtitle}
                  </p>
                </div>

                <div className="rounded-xl overflow-hidden border border-border-hairline bg-surface-card">
                  <div className="aspect-[4/3] overflow-hidden bg-surface-warm">
                    <img
                      src={amenitiesPhoto}
                      onError={onImageFallback}
                      alt={t('brand.fullName')}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-2 text-xs text-on-surface-muted">
                    <span className="inline-flex items-center gap-1.5 font-medium text-on-surface truncate">
                      <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="truncate">{hotelAddressShort}</span>
                    </span>
                    <Link
                      to="/services"
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:text-accent-ink shrink-0"
                    >
                      <span>{t('home.servicesViewAll')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 divide-y divide-border-hairline border-t border-b border-border-hairline">
                {amenitiesList.map((item, idx) => {
                  const Icon = iconMap[item.icon || 'sparkles'] || Sparkles;
                  return (
                    <div key={`${item.titleVi}-${idx}`} className="py-5 flex items-start gap-4">
                      <Icon className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-on-surface leading-snug">
                          {pickLocalized(item as unknown as Record<string, unknown>, 'title', i18n.language)}
                        </h3>
                        <p className="text-xs sm:text-sm text-on-surface-muted mt-1 leading-relaxed">
                          {pickLocalized(item as unknown as Record<string, unknown>, 'desc', i18n.language)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 py-16">
        <Reveal>
          <div className="rounded-2xl bg-primary dark:border dark:border-accent/25 text-white p-8 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold leading-snug">
                {t('home.qrBannerTitle')}
              </h2>
              <p className="text-sm text-white/85 leading-relaxed max-w-xl">
                {t('home.qrBannerDesc')}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/qr"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md btn-champagne text-sm font-semibold"
                >
                  <QrCode className="w-4 h-4" />
                  <span>{t('home.qrBannerPrimaryCta')}</span>
                </Link>
                <Link
                  to={demoQrPath}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-white/30 bg-white/10 text-white text-sm font-medium hover:bg-white/20 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-accent" />
                  <span>{t('home.qrBannerDemoCta')}</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 flex lg:justify-end">
              <div className="w-full max-w-xs rounded-xl bg-surface-card text-on-surface p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink bg-accent-soft px-2.5 py-1 rounded-full">
                    <Sparkles className="w-3.5 h-3.5" />
                    {t('home.demoBadge')}
                  </span>
                  <QrCode className="w-5 h-5 text-primary" />
                </div>
                <div className="pb-3 mb-3 border-b border-border-hairline">
                  <p className="font-display text-base font-semibold text-on-surface">{t('home.qrCardTitle')}</p>
                  <p className="text-xs text-on-surface-muted mt-0.5">{t('home.qrCardSub')}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2 rounded-md border border-border-hairline bg-surface px-3 py-2.5">
                    <Wifi className="w-3.5 h-3.5 text-primary" />
                    <span>{t('home.qrTileWifi')}</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-md border border-border-hairline bg-surface px-3 py-2.5">
                    <UtensilsCrossed className="w-3.5 h-3.5 text-primary" />
                    <span>{t('home.qrTileDining')}</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-md border border-border-hairline bg-surface px-3 py-2.5">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    <span>{t('home.qrTileSpa')}</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-md border border-border-hairline bg-surface px-3 py-2.5">
                    <BedDouble className="w-3.5 h-3.5 text-primary" />
                    <span>{t('home.qrTileHousekeeping')}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
};
