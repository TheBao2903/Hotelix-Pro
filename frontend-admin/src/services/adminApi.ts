import { api } from './api';

function toQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const adminApi = {
  dashboard: (params: Record<string, any> = {}) => api<any>(`/admin/dashboard/summary${toQuery(params)}`),

  listRequests: (params: Record<string, any> = {}) => api<any>(`/admin/requests${toQuery(params)}`),
  getRequestDetail: (id: number) => api<any>(`/admin/requests/${id}`),
  updateRequestStatus: (id: number, status: string, staffNote = '') =>
    api<any>(`/admin/requests/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, staffNote }),
    }),
  confirmRequestPayment: (id: number, paymentMethod: string) =>
    api<any>(`/admin/requests/${id}/confirm-payment`, {
      method: 'POST',
      body: JSON.stringify({ paymentMethod }),
    }),
  redeemServicePass: (code: string) =>
    api<any>('/admin/requests/redeem-pass', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  listReviews: (onlyAlerts = false) => api<any[]>(`/admin/reviews${onlyAlerts ? '?only_alerts=1' : ''}`),
  resolveReview: (id: number) => api<any>(`/admin/reviews/${id}/resolve`, { method: 'POST' }),

  listRooms: (params: Record<string, any> = {}) => api<any>(`/admin/rooms${toQuery(params)}`),
  listRoomTypes: () => api<any[]>('/admin/room-types'),
  saveRoomType: (id: number | null, payload: Record<string, any>) =>
    api<any>(id ? `/admin/room-types/${id}` : '/admin/room-types', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    }),
  toggleRoomType: (id: number) => api<any>(`/admin/room-types/${id}/toggle`, { method: 'PATCH' }),
  updateRoomStatus: (roomId: number, status: string) =>
    api<any>(`/admin/rooms/${roomId}/status`, {
      method: 'POST',
      body: JSON.stringify({ housekeepingStatus: status }),
    }),
  checkInRoom: (roomId: number, payload: Record<string, any>) =>
    api<any>(`/admin/rooms/${roomId}/check-in`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getStayFolio: (stayId: number) => api<any>(`/admin/stays/${stayId}/folio`),
  checkOutStay: (stayId: number, paymentMethod: string) =>
    api<any>(`/admin/stays/${stayId}/check-out`, {
      method: 'POST',
      body: JSON.stringify({ paymentMethod }),
    }),
  regeneratePin: (stayId: number) => api<any>(`/admin/stays/${stayId}/regenerate-pin`, { method: 'POST' }),

  listTables: (params: Record<string, any> = {}) => api<any>(`/admin/tables${toQuery(params)}`),
  getTableDetail: (id: number) => api<any>(`/admin/tables/${id}`),
  seatTable: (id: number) => api<any>(`/admin/tables/${id}/seat`, { method: 'POST', body: JSON.stringify({}) }),
  openTableSession: (id: number, payload: Record<string, any>) =>
    api<any>(`/admin/tables/${id}/open`, { method: 'POST', body: JSON.stringify(payload) }),
  transferTable: (id: number, toTableId: number) =>
    api<any>(`/admin/tables/${id}/transfer`, { method: 'POST', body: JSON.stringify({ toTableId }) }),
  settleTable: (id: number, paymentMethod: string, note = '') =>
    api<any>(`/admin/tables/${id}/settle`, { method: 'POST', body: JSON.stringify({ paymentMethod, note }) }),
  markTableCleaned: (id: number) => api<any>(`/admin/tables/${id}/cleaned`, { method: 'POST', body: JSON.stringify({}) }),
  cancelTableSession: (id: number, reason = '') =>
    api<any>(`/admin/tables/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  rotateTableQr: (id: number) => api<any>(`/admin/tables/${id}/rotate-qr`, { method: 'POST', body: JSON.stringify({}) }),
  updateTableSecurity: (payload: Record<string, any>) =>
    api<any>('/admin/tables/security', { method: 'PUT', body: JSON.stringify(payload) }),

  listReservations: (params: Record<string, any> = {}) => api<any>(`/admin/reservations${toQuery(params)}`),
  getReservationDetail: (id: number) => api<any>(`/admin/reservations/${id}`),
  updateReservationStatus: (id: number, payload: Record<string, any>) =>
    api<any>(`/admin/reservations/${id}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkInReservation: (id: number, roomId: number) =>
    api<any>(`/admin/reservations/${id}/check-in`, {
      method: 'POST',
      body: JSON.stringify({ roomId }),
    }),
  scanReservationQr: (payload: { code?: string; cccdQr?: string; autoCheckIn?: boolean; roomId?: number }) =>
    api<any>('/admin/reservations/scan-qr', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listServices: (params: Record<string, any> = {}) => api<any>(`/admin/services${toQuery(params)}`),
  createService: (payload: Record<string, any>) =>
    api<any>('/admin/services', { method: 'POST', body: JSON.stringify(payload) }),
  updateService: (id: number, payload: Record<string, any>) =>
    api<any>(`/admin/services/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  toggleService: (id: number) => api<any>(`/admin/services/${id}/toggle`, { method: 'PATCH' }),
  deleteService: (id: number) => api<any>(`/admin/services/${id}`, { method: 'DELETE' }),

  listQr: (params: Record<string, any> = {}) => api<any>(`/admin/qr${toQuery(params)}`),
  rotateQr: (roomId: number, revokeSessions = false) =>
    api<any>(`/admin/qr/${roomId}/rotate`, {
      method: 'POST',
      body: JSON.stringify({ revokeSessions }),
    }),
  createQrLocation: (payload: Record<string, any>) =>
    api<any>('/admin/qr/rooms', { method: 'POST', body: JSON.stringify(payload) }),

  listPayments: (params: Record<string, any> = {}) => api<any>(`/admin/finance/payments${toQuery(params)}`),
  getPaymentDetail: (id: number) => api<any>(`/admin/finance/payments/${id}`),
  createPayment: (payload: Record<string, any>) =>
    api<any>('/admin/finance/payments', {
      method: 'POST',
      headers: { 'Idempotency-Key': `htx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
      body: JSON.stringify(payload),
    }),
  generateVietQr: (amount: number, description: string) =>
    api<any>('/payment/generate-qr', {
      method: 'POST',
      body: JSON.stringify({ amount, description }),
    }),

  listVouchers: (params: Record<string, any> = {}) => api<any[]>(`/admin/vouchers${toQuery(params)}`),
  createVoucher: (payload: Record<string, any>) =>
    api<any>('/admin/vouchers', { method: 'POST', body: JSON.stringify(payload) }),
  updateVoucher: (id: number, payload: Record<string, any>) =>
    api<any>(`/admin/vouchers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  toggleVoucher: (id: number) => api<any>(`/admin/vouchers/${id}/toggle`, { method: 'PATCH' }),
  deleteVoucher: (id: number) => api<any>(`/admin/vouchers/${id}`, { method: 'DELETE' }),

  listContent: (kind: string, params: Record<string, any> = {}) =>
    api<any>(`/admin/content/${kind}${toQuery(params)}`),
  saveContent: (kind: string, id: number | null, payload: Record<string, any>) =>
    api<any>(id ? `/admin/content/${kind}/${id}` : `/admin/content/${kind}`, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    }),
  deleteContent: (kind: string, id: number) =>
    api<any>(`/admin/content/${kind}/${id}`, { method: 'DELETE' }),
  uploadImage: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api<{ url: string; key: string }>('/admin/content/upload', { method: 'POST', body: fd });
  },

  listStaff: (params: Record<string, any> = {}) => api<any[]>(`/admin/staff${toQuery(params)}`),
  createStaff: (payload: Record<string, any>) =>
    api<any>('/admin/staff', { method: 'POST', body: JSON.stringify(payload) }),
  updateStaff: (id: string, payload: Record<string, any>) =>
    api<any>(`/admin/staff/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  toggleStaff: (id: string) => api<any>(`/admin/staff/${id}/toggle`, { method: 'PATCH' }),
  deleteStaff: (id: string) => api<any>(`/admin/staff/${id}`, { method: 'DELETE' }),
  resetStaffPassword: (id: string, password?: string) =>
    api<any>(`/admin/staff/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  batchStaff: (payload: Record<string, any>) =>
    api<any>('/admin/staff/batch', { method: 'POST', body: JSON.stringify(payload) }),
  getPermissions: () => api<{ permissions: Record<string, string[]> }>('/admin/staff/permissions'),
  savePermissions: (permissions: Record<string, string[]>) =>
    api<any>('/admin/staff/permissions', {
      method: 'POST',
      body: JSON.stringify({ permissions }),
    }),

  getSettings: () => api<any>('/admin/settings'),
  updateSettings: (payload: Record<string, any>) =>
    api<any>('/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  getNotificationSettings: () => api<any>('/admin/notification-settings'),
  updateNotificationSettings: (payload: Record<string, any>) =>
    api<any>('/admin/notification-settings', { method: 'PUT', body: JSON.stringify(payload) }),
  listNotificationDeliveries: (params: Record<string, any> = {}) =>
    api<any>(`/admin/notification-settings/deliveries${toQuery(params)}`),

  updateProfile: (payload: Record<string, any>) =>
    api<any>('/auth/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    api<any>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
};
