export interface HotelProfile {
  id: number;
  slug: string;
  name: string;
  starRating: number;
  taglineVi: string;
  taglineEn: string;
  addressVi: string;
  addressEn: string;
  phone: string;
  email: string;
  logoUrl: string;
  planCode: string;
}

export interface HotelUtilities {
  wifiSsid: string;
  wifiPassword: string;
  breakfastHours: string;
  checkInTime: string;
  checkOutTime: string;
  hotlineZalo: string;
  requireRoomPin: boolean;
  depositPercent?: number;
  demoPaymentEnabled?: boolean;
  autoCheckinEnabled?: boolean;
}

export interface HeroSlide {
  id: number;
  slug: string;
  titleVi: string;
  titleEn: string;
  data: {
    image?: string;
    captionVi?: string;
    captionEn?: string;
  };
}

export interface RoomTypeItem {
  id: number;
  slug: string;
  nameVi: string;
  nameEn: string;
  areaSqm: number;
  maxGuests: number;
  bedTypeVi: string;
  bedTypeEn: string;
  viewVi: string;
  viewEn: string;
  basePrice: number;
  amenities: string[];
  images: string[];
  descriptionVi: string;
  descriptionEn: string;
  totalRooms: number;
  availableCount?: number;
  nights?: number;
  subtotal?: number;
  depositPercent?: number;
  depositAmount?: number;
}

export interface ServiceOption {
  id: number;
  nameVi: string;
  nameEn: string;
  priceDelta: number;
}

export interface ServiceCategory {
  id: number;
  slug: string;
  nameVi: string;
  nameEn: string;
  descriptionVi: string;
  descriptionEn: string;
  icon: string;
  pricingGroup: 'paid' | 'free';
  defaultDepartment: string;
  serviceCount: number;
}

export interface ServiceItem {
  id: number;
  categoryId: number;
  categorySlug: string;
  categoryNameVi: string;
  categoryNameEn: string;
  pricingGroup: 'paid' | 'free';
  slug: string;
  nameVi: string;
  nameEn: string;
  shortDescVi: string;
  shortDescEn: string;
  descriptionVi: string;
  descriptionEn: string;
  imageUrl: string;
  serviceType: 'product' | 'booking' | 'housekeeping' | 'maintenance';
  departmentCode: string;
  price: number;
  unitVi: string;
  unitEn: string;
  isFree: boolean;
  requiresSchedule: boolean;
  availableFrom: string | null;
  availableTo: string | null;
  slaMinutes: number;
  isFeatured: boolean;
  options: ServiceOption[];
}

export interface VoucherItem {
  id: number;
  code: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number | null;
  appliesTo: 'all' | 'service' | 'reservation';
}

export interface CompendiumItem {
  id: number;
  slug: string;
  titleVi: string;
  titleEn: string;
  data: {
    icon?: string;
    bodyVi?: string;
    bodyEn?: string;
  };
}

export interface SiteAmenityItem {
  icon?: string;
  titleVi: string;
  titleEn?: string;
  descVi?: string;
  descEn?: string;
}

export interface SiteProfile {
  heroTitleVi?: string;
  heroTitleEn?: string;
  heroSubtitleVi?: string;
  heroSubtitleEn?: string;
  roomsTitleVi?: string;
  roomsTitleEn?: string;
  roomsSubtitleVi?: string;
  roomsSubtitleEn?: string;
  diningTitleVi?: string;
  diningTitleEn?: string;
  amenitiesTitleVi?: string;
  amenitiesTitleEn?: string;
  amenitiesSubtitleVi?: string;
  amenitiesSubtitleEn?: string;
  amenitiesImage?: string;
  amenitiesList?: SiteAmenityItem[];
  operatingHoursVi?: string;
  operatingHoursEn?: string;
  bookingPolicyVi?: string;
  bookingPolicyEn?: string;
  copyrightText?: string;
}

export interface RestaurantTableInfo {
  id: number;
  roomNumber: string;
  tableCode?: string;
  displayNameVi: string;
  displayNameEn: string;
  tableGroup?: 'in_house' | 'walk_in';
  capacity?: number;
  tableStatus?: 'available' | 'reserved' | 'occupied' | 'cleaning';
  qrToken: string;
  qrPath?: string;
}

export interface TableSummaryInfo {
  totalTables: number;
  inHouseTotal: number;
  inHouseAvailable: number;
  walkInTotal: number;
  walkInAvailable: number;
  holdMinutes: number;
  geoEnabled: boolean;
  geoRadiusM: number;
  tablePinEnabled: boolean;
}

export interface AssignedTableInfo {
  tableId: number;
  tableCode: string;
  displayNameVi: string;
  displayNameEn: string;
  tableGroup: 'in_house' | 'walk_in';
  capacity: number;
  sessionId: number;
  sessionCode: string;
  sessionStatus: 'reserved' | 'seated' | 'paid' | 'cancelled' | 'expired';
  holdExpiresAt: string | null;
  reused?: boolean;
}

export interface HotelBootstrapData {
  hotel: HotelProfile;
  siteProfile?: SiteProfile;
  utilities: HotelUtilities;
  heroSlides: HeroSlide[];
  roomTypes: RoomTypeItem[];
  categories: ServiceCategory[];
  featuredDining: ServiceItem[];
  services: ServiceItem[];
  compendium: CompendiumItem[];
  vouchers: VoucherItem[];
  demoRoom: {
    roomNumber: string;
    qrToken: string;
    qrPath: string;
  } | null;
  lobbyQr?: {
    roomNumber: string;
    displayNameVi: string;
    displayNameEn: string;
    qrToken: string;
    qrPath: string;
  } | null;
  restaurantQr?: {
    roomNumber: string;
    displayNameVi: string;
    displayNameEn: string;
    qrToken: string;
    qrPath: string;
  } | null;
  tableSummary?: TableSummaryInfo;
  restaurantTables?: RestaurantTableInfo[];
}

export interface VacantRoomOption {
  id: number;
  roomNumber: string;
  displayNameVi: string;
  displayNameEn: string;
  zoneNameVi: string;
  zoneNameEn: string;
  floorNumber: number;
  roomTypeId: number;
  roomTypeSlug: string;
  roomTypeNameVi: string;
  roomTypeNameEn: string;
  areaSqm: number;
  maxGuests: number;
  bedTypeVi: string;
  bedTypeEn: string;
  viewVi: string;
  viewEn: string;
  basePrice: number;
  totalAmount: number;
  nights: number;
  amenities: string[];
  images: string[];
  descriptionVi: string;
  descriptionEn: string;
}

export interface StayCredentials {
  stayId: number;
  status?: string;
  roomId?: number;
  roomNumber: string;
  roomDisplayVi: string;
  roomDisplayEn: string;
  floorNameVi: string;
  floorNameEn: string;
  pinCode: string;
  doorPin: string;
  qrToken: string;
  qrPath: string;
  hotelSlug?: string;
  guestName?: string;
  guestIdNumber?: string;
  guestIdVerified?: boolean;
  sessionToken?: string;
  expiresAt?: string;
  checkInAt?: string;
  expectedCheckOutAt?: string;
  checkoutRequestedAt?: string | null;
}

export interface PreorderedServiceLine {
  serviceId: number;
  slug: string;
  nameVi: string;
  nameEn: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface ReservationDetail {
  id: number;
  bookingCode: string;
  roomTypeId: number;
  roomTypeName: string;
  roomTypeNameEn: string;
  assignedRoomNumber: string | null;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  guestIdNumber?: string;
  guestIdVerified?: boolean;
  checkinQrToken?: string;
  bookingSource?: 'web' | 'kiosk_qr' | 'front_desk';
  paymentPlan?: 'deposit' | 'full';
  holdExpiresAt?: string | null;
  stayCredentials?: StayCredentials | null;
  guestsCount: number;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  voucherCode: string | null;
  subtotalAmount: number;
  addonsSubtotal?: number;
  roomSubtotal?: number;
  discountAmount: number;
  totalAmount: number;
  depositAmount: number;
  paymentMethod: 'vietqr_sepay' | 'pay_at_hotel';
  paymentStatus: 'unpaid' | 'deposit_paid' | 'paid' | 'refunded';
  status: 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled';
  specialRequests: string;
  preorderedServices?: PreorderedServiceLine[];
  vietQrUrl: string | null;
  bankInfo?: {
    bankCode: string;
    accountNo: string;
    accountName: string;
    transferContent: string;
  };
}

export interface GuestRoomInfo {
  id: number;
  roomNumber: string;
  displayNameVi: string;
  displayNameEn: string;
  locationType: 'room' | 'common_area' | 'restaurant_table';
  zoneNameVi: string;
  zoneNameEn: string;
  floorNumber: number;
  roomTypeNameVi: string;
  roomTypeNameEn: string;
  housekeepingStatus: string;
  qrToken: string;
}

export interface GuestStayInfo {
  isCheckedIn: boolean;
  isVerified: boolean;
  stayId: number | null;
  roomNumber?: string | null;
  roomQrToken?: string | null;
  guestName: string | null;
  doorPin?: string | null;
  pinCode?: string | null;
  guestIdVerified?: boolean;
  expectedCheckOutAt: string | null;
  checkoutRequestedAt?: string | null;
  folioTotal: number;
  folioPaid: number;
  folioBalance: number;
}

export interface GuestQrBootstrap {
  hotel: HotelProfile;
  portalMode?: 'lobby_hub' | 'restaurant_hub' | 'room_app';
  utilities: HotelUtilities;
  room: GuestRoomInfo;
  stay: GuestStayInfo;
  scannedTable?: RestaurantTableInfo | null;
  tableSummary?: TableSummaryInfo;
  restaurantTables?: RestaurantTableInfo[];
  categories: ServiceCategory[];
  services: ServiceItem[];
  vouchers: VoucherItem[];
  compendium: CompendiumItem[];
}

export interface GuestOrderItem {
  id: number;
  serviceId: number | null;
  serviceNameVi: string;
  serviceNameEn: string;
  optionName: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  note: string;
}

export interface GuestServiceRequest {
  id: number;
  requestCode: string;
  roomNumber: string;
  roomDisplayVi?: string;
  roomDisplayEn?: string;
  departmentCode: string;
  requestType: string;
  diningTableId?: number | null;
  diningSessionId?: number | null;
  tableCode?: string | null;
  tableGroup?: 'in_house' | 'walk_in' | null;
  servingMode?: 'dine_in' | 'room_delivery' | 'other';
  diningSessionCode?: string | null;
  diningSessionStatus?: string | null;
  holdExpiresAt?: string | null;
  status: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
  scheduledAt: string | null;
  guestName?: string;
  guestPhone?: string;
  isWalkIn?: boolean;
  passQrToken?: string | null;
  passRedeemedAt?: string | null;
  guestNote: string;
  staffNote: string;
  paymentMethod: 'free' | 'charge_to_room' | 'vietqr_sepay' | 'cash';
  paymentStatus: string;
  totalAmount: number;
  vietQrUrl?: string;
  bankInfo?: {
    bankCode: string;
    accountNo: string;
    accountName: string;
    transferContent: string;
  };
  createdAt: string;
  items: GuestOrderItem[];
  review: {
    id: number;
    rating: number;
    comment: string;
  } | null;
}

export interface CartEntry {
  key: string;
  service: ServiceItem;
  option?: ServiceOption | null;
  quantity: number;
  note?: string;
}
