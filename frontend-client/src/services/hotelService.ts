import { apiRequest } from './api';
import type {
  AssignedTableInfo,
  GuestQrBootstrap,
  GuestServiceRequest,
  HotelBootstrapData,
  ReservationDetail,
  RoomTypeItem,
  ServiceCategory,
  ServiceItem,
  StayCredentials,
  TableSummaryInfo,
  VacantRoomOption,
} from '@/types/hotel';

export const hotelService = {
  getBootstrap(hotelSlug = 'hotelix'): Promise<HotelBootstrapData> {
    return apiRequest<HotelBootstrapData>(`/public/hotel/${encodeURIComponent(hotelSlug)}`);
  },

  getRoomDetail(roomSlug: string, hotelSlug = 'hotelix'): Promise<RoomTypeItem> {
    return apiRequest<RoomTypeItem>(`/public/room-types/${encodeURIComponent(roomSlug)}?hotel=${encodeURIComponent(hotelSlug)}`);
  },

  getServices(params: { pricingGroup?: string; category?: string; q?: string } = {}): Promise<{ categories: ServiceCategory[]; services: ServiceItem[] }> {
    const query = new URLSearchParams();
    if (params.pricingGroup) query.set('pricing_group', params.pricingGroup);
    if (params.category) query.set('category', params.category);
    if (params.q) query.set('q', params.q);
    const qs = query.toString();
    return apiRequest<{ categories: ServiceCategory[]; services: ServiceItem[] }>(`/public/services${qs ? `?${qs}` : ''}`);
  },

  checkAvailability(payload: { checkInDate: string; checkOutDate: string; guests: number; roomTypeId?: number }): Promise<{
    checkInDate: string;
    checkOutDate: string;
    nights: number;
    guests: number;
    roomTypes: RoomTypeItem[];
  }> {
    return apiRequest('/public/reservations/availability', { method: 'POST', body: payload });
  },

  getVacantRooms(params: { nights?: number; guests?: number; hotel?: string } = {}): Promise<{
    checkInDate: string;
    checkOutDate: string;
    nights: number;
    guests: number;
    totalVacant: number;
    rooms: VacantRoomOption[];
  }> {
    const query = new URLSearchParams();
    if (params.nights) query.set('nights', String(params.nights));
    if (params.guests) query.set('guests', String(params.guests));
    if (params.hotel) query.set('hotel', params.hotel);
    const qs = query.toString();
    return apiRequest(`/public/reservations/vacant-rooms${qs ? `?${qs}` : ''}`);
  },

  createReservation(payload: {
    roomTypeId?: number;
    preferredRoomId?: number;
    checkInDate: string;
    checkOutDate: string;
    guestsCount: number;
    guestName: string;
    guestPhone: string;
    guestEmail?: string;
    guestIdNumber?: string;
    bookingSource?: 'web' | 'kiosk_qr';
    paymentPlan?: 'deposit' | 'full';
    specialRequests?: string;
    preorderedServices?: { serviceId: number; quantity: number }[];
    voucherCode?: string;
    paymentMethod: 'vietqr_sepay' | 'pay_at_hotel';
  }): Promise<ReservationDetail> {
    return apiRequest<ReservationDetail>('/public/reservations', { method: 'POST', body: payload });
  },

  confirmReservationDemoPayment(codeOrToken: string): Promise<{
    reservation: ReservationDetail;
    autoCheckIn: (StayCredentials & { reservation?: ReservationDetail; error?: string }) | null;
  }> {
    return apiRequest(`/public/reservations/${encodeURIComponent(codeOrToken)}/confirm-payment-demo`, {
      method: 'POST',
      body: {},
    });
  },

  getCheckInPass(tokenOrCode: string): Promise<{
    reservation: ReservationDetail;
    stay: StayCredentials | null;
    canSelfCheckIn: boolean;
    isCheckedIn: boolean;
  }> {
    return apiRequest(`/public/reservations/checkin-pass/${encodeURIComponent(tokenOrCode)}`);
  },

  selfCheckIn(payload: { checkinQrToken?: string; bookingCode?: string; guestIdNumber?: string }): Promise<StayCredentials & { reservation: ReservationDetail }> {
    return apiRequest('/public/reservations/self-checkin', { method: 'POST', body: payload });
  },

  lookupReservation(params: { code?: string; phone?: string }): Promise<ReservationDetail> {
    const query = new URLSearchParams();
    if (params.code) query.set('code', params.code);
    if (params.phone) query.set('phone', params.phone);
    return apiRequest<ReservationDetail>(`/public/reservations/lookup?${query.toString()}`);
  },

  applyVoucher(payload: { code: string; subtotal: number; context: 'service' | 'reservation' }): Promise<{
    discountAmount: number;
    finalAmount: number;
  }> {
    return apiRequest('/vouchers/apply', { method: 'POST', body: payload });
  },

  submitContact(payload: { fullName: string; phone: string; email?: string; message: string }): Promise<unknown> {
    return apiRequest('/public/contact', { method: 'POST', body: payload });
  },

  askConcierge(payload: { message: string; history: { role: string; content: string }[]; lang: string }): Promise<{ reply: string; source: string }> {
    return apiRequest('/public/chat/ask', { method: 'POST', body: payload });
  },

  resolveQr(qrToken: string, sessionToken?: string): Promise<GuestQrBootstrap> {
    return apiRequest<GuestQrBootstrap>(`/guest/qr/${encodeURIComponent(qrToken)}`, {
      headers: sessionToken ? { 'X-Guest-Session': sessionToken } : undefined,
    });
  },

  verifyRoomPin(payload: { qrToken?: string; roomNumber?: string; pinCode: string; hotelSlug?: string }): Promise<{
    sessionToken: string;
    expiresAt: string;
    hotelSlug: string;
    qrToken: string;
    roomNumber: string;
    guestName: string;
    stayId: number;
  }> {
    return apiRequest('/guest/verify-pin', { method: 'POST', body: payload });
  },

  createGuestRequests(
    payload: {
      qrToken?: string;
      items: { serviceId: number; optionId?: number | null; quantity: number; note?: string }[];
      scheduledAt?: string;
      guestNote?: string;
      voucherCode?: string;
      paymentMethod: 'charge_to_room' | 'vietqr_sepay' | 'cash';
      servingMode?: 'dine_in' | 'room_delivery';
      guestsCount?: number;
      preferredTableId?: number | null;
      geoLat?: number;
      geoLng?: number;
      tablePin?: string;
    },
    sessionToken?: string
  ): Promise<{ requests: GuestServiceRequest[]; count: number; assignedTable?: AssignedTableInfo | null }> {
    return apiRequest('/guest/requests', {
      method: 'POST',
      body: payload,
      headers: sessionToken ? { 'X-Guest-Session': sessionToken } : undefined,
    });
  },

  getGuestRequests(sessionToken?: string, qrToken?: string): Promise<{
    stay: {
      stayId: number;
      roomNumber: string;
      guestName: string;
      folioTotal: number;
      folioPaid: number;
      folioBalance: number;
    };
    items: GuestServiceRequest[];
  }> {
    const qs = qrToken ? `?qr_token=${encodeURIComponent(qrToken)}` : '';
    return apiRequest(`/guest/requests${qs}`, {
      headers: sessionToken ? { 'X-Guest-Session': sessionToken } : undefined,
    });
  },

  cancelGuestRequest(requestCode: string, payload: { qrToken?: string }, sessionToken?: string): Promise<{ requestCode: string; status: string }> {
    return apiRequest(`/guest/requests/${encodeURIComponent(requestCode)}/cancel`, {
      method: 'POST',
      body: payload,
      headers: sessionToken ? { 'X-Guest-Session': sessionToken } : undefined,
    });
  },

  submitReview(requestCode: string, payload: { rating: number; comment?: string; qrToken?: string }, sessionToken?: string): Promise<unknown> {
    return apiRequest(`/guest/requests/${encodeURIComponent(requestCode)}/review`, {
      method: 'POST',
      body: payload,
      headers: sessionToken ? { 'X-Guest-Session': sessionToken } : undefined,
    });
  },

  createWalkInRequests(payload: {
    qrToken?: string;
    hotelSlug?: string;
    items: { serviceId: number; optionId?: number | null; quantity: number; note?: string }[];
    guestName?: string;
    guestPhone?: string;
    tableLabel?: string;
    scheduledAt?: string;
    guestNote?: string;
    voucherCode?: string;
    paymentMethod?: 'vietqr_sepay' | 'cash';
    guestsCount?: number;
    preferredTableId?: number | null;
    geoLat?: number;
    geoLng?: number;
    tablePin?: string;
  }): Promise<{ requests: GuestServiceRequest[]; count: number; assignedTable?: AssignedTableInfo | null }> {
    return apiRequest('/guest/walkin-requests', {
      method: 'POST',
      body: payload,
    });
  },

  getTableSummary(hotelSlug = 'hotelix'): Promise<TableSummaryInfo> {
    return apiRequest<TableSummaryInfo>(`/public/restaurant/tables/summary?hotel=${encodeURIComponent(hotelSlug)}`);
  },

  checkInDiningSession(sessionCode: string): Promise<{
    sessionCode: string;
    status: string;
    tableCode: string;
    displayNameVi: string;
    seatedAt: string;
  }> {
    return apiRequest(`/guest/dining-sessions/${encodeURIComponent(sessionCode)}/checkin`, {
      method: 'POST',
      body: {},
    });
  },

  confirmRequestDemoPayment(codeOrPass: string): Promise<GuestServiceRequest> {
    return apiRequest<GuestServiceRequest>(`/guest/requests/${encodeURIComponent(codeOrPass)}/confirm-payment-demo`, {
      method: 'POST',
      body: {},
    });
  },

  getServicePass(tokenOrCode: string): Promise<{
    hotel: { name: string; phone: string; addressVi: string; addressEn: string };
    demoPaymentEnabled: boolean;
    request: GuestServiceRequest;
  }> {
    return apiRequest(`/guest/pass/${encodeURIComponent(tokenOrCode)}`);
  },

  requestExpressCheckout(
    payload: { qrToken?: string; demoSettleFolio?: boolean },
    sessionToken?: string
  ): Promise<{
    stayId: number;
    roomNumber: string;
    folioTotal: number;
    folioPaid: number;
    folioBalance: number;
    checkoutRequestedAt: string;
  }> {
    return apiRequest('/guest/express-checkout', {
      method: 'POST',
      body: payload,
      headers: sessionToken ? { 'X-Guest-Session': sessionToken } : undefined,
    });
  },
};
