export const FALLBACK_HOTEL_IMAGE = '/uploads/hero-room-305.jpg';

export const DALAT_PINE_VALLEY_IMAGE =
  'https://images.unsplash.com/photo-1774081639594-0c4ab58afabb?auto=format&fit=crop&w=1400&q=80';

const CURATED_IMAGES: Record<string, string> = {
  'slide-1-room': '/uploads/hero-room-305.jpg',
  'slide-2-pine': 'https://images.unsplash.com/photo-1652829792625-055eb9e877a3?auto=format&fit=crop&w=1400&q=80',
  'slide-3-lobby': 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=80',
  'slide-4-tea': 'https://images.unsplash.com/photo-1759530539989-79b011a7c7a1?auto=format&fit=crop&w=1400&q=80',
  'standard-pine': 'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80',
  'superior-balcony': 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80',
  'deluxe-valley-view': '/uploads/hero-room-305.jpg',
  'family-european-suite': 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=80',
  'bua-sang-kieu-au': 'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?auto=format&fit=crop&w=800&q=80',
  'lau-ga-la-e-da-lat': 'https://images.unsplash.com/photo-1682496178113-6275890f1fd7?auto=format&fit=crop&w=800&q=80',
  'tra-atiso-mat-ong': 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&q=80',
  'ca-phe-cau-dat': 'https://images.unsplash.com/photo-1741271398754-266cb8b2ac8a?auto=format&fit=crop&w=800&q=80',
  'mi-xao-bo-da-lat': 'https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=800&q=80',
  'com-chien-hai-san': 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80',
  'nuoc-ep-dau-tay': 'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=800&q=80',
  'giat-say-theo-kg': 'https://images.unsplash.com/photo-1545173168-9f1947eebb7f?auto=format&fit=crop&w=800&q=80',
  'ui-do-cong-so': 'https://images.unsplash.com/photo-1489274495757-95c7c837b101?auto=format&fit=crop&w=800&q=80',
  'xe-dua-don-san-bay': 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=800&q=80',
  'thue-xe-may-tay-ga': 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=800&q=80',
  'massage-thao-moc-60p': 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=800&q=80',
  'tour-san-may-cau-dat': 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
  'city-tour-da-lat': 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=800&q=80',
};

const OVERRIDE_SLUGS = new Set([
  'slide-2-pine',
  'slide-4-tea',
  'lau-ga-la-e-da-lat',
  'ca-phe-cau-dat',
]);

export function resolveImageUrl(url?: string | null, slug?: string): string {
  if (slug && OVERRIDE_SLUGS.has(slug) && CURATED_IMAGES[slug]) {
    if (!url || url.startsWith('https://images.unsplash.com/') || url === FALLBACK_HOTEL_IMAGE) {
      return normalizeAssetPath(CURATED_IMAGES[slug]);
    }
  }
  if (slug && CURATED_IMAGES[slug] && (!url || url === FALLBACK_HOTEL_IMAGE)) {
    return normalizeAssetPath(CURATED_IMAGES[slug]);
  }
  if (!url) {
    return normalizeAssetPath(FALLBACK_HOTEL_IMAGE);
  }
  return normalizeAssetPath(url);
}

export function normalizeAssetPath(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  if (path.startsWith('/uploads/')) {
    if (typeof window !== 'undefined' && window.location.pathname.includes('/client')) {
      return window.location.pathname.split('/client')[0] + path;
    }
    return path;
  }
  return path;
}

export function onImageFallback(event: React.SyntheticEvent<HTMLImageElement>): void {
  const img = event.currentTarget;
  const fallback = normalizeAssetPath(FALLBACK_HOTEL_IMAGE);
  if (img.dataset.fallbackApplied) return;
  img.dataset.fallbackApplied = '1';
  img.src = fallback;
}
