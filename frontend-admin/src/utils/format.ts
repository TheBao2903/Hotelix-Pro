export function resolveAdminAssetUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  if (url.startsWith('/uploads/') && typeof window !== 'undefined' && window.location.pathname.includes('/admin')) {
    return `..${url}`;
  }
  return url;
}

export function formatVnd(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(num))}đ`;
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const DEPARTMENT_LABELS: Record<string, { label: string; color: string }> = {
  front_desk: { label: 'Lễ tân', color: 'geekblue' },
  housekeeping: { label: 'Buồng phòng', color: 'cyan' },
  fnb: { label: 'Nhà hàng / Bếp', color: 'orange' },
  maintenance: { label: 'Kỹ thuật', color: 'volcano' },
  spa: { label: 'Spa & Wellness', color: 'purple' },
};

export const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  super_admin: { label: 'Super Admin', color: 'magenta' },
  hotel_owner: { label: 'Chủ khách sạn', color: 'purple' },
  manager: { label: 'Quản lý', color: 'geekblue' },
  front_desk: { label: 'Lễ tân', color: 'blue' },
  housekeeping: { label: 'Buồng phòng', color: 'cyan' },
  fnb: { label: 'Nhà hàng / Bếp', color: 'orange' },
  maintenance: { label: 'Kỹ thuật', color: 'volcano' },
  spa: { label: 'Spa', color: 'pink' },
  accounting: { label: 'Kế toán', color: 'green' },
};

export const HOUSEKEEPING_LABELS: Record<string, { label: string; color: string }> = {
  clean: { label: 'Sẵn sàng (Sạch)', color: 'success' },
  dirty: { label: 'Chờ dọn phòng', color: 'warning' },
  cleaning: { label: 'Đang dọn', color: 'processing' },
  inspecting: { label: 'Đang kiểm tra', color: 'geekblue' },
  dnd: { label: 'Không làm phiền', color: 'purple' },
  maintenance: { label: 'Khóa bảo trì', color: 'error' },
};

export const PAYMENT_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  not_required: { label: 'Miễn phí', color: 'default' },
  unpaid: { label: 'Chưa thanh toán', color: 'warning' },
  charged_to_room: { label: 'Ghi sổ phòng', color: 'blue' },
  deposit_paid: { label: 'Đã nhận cọc', color: 'processing' },
  paid: { label: 'Đã thanh toán', color: 'success' },
  success: { label: 'Thành công', color: 'success' },
  pending: { label: 'Chờ xử lý', color: 'warning' },
  failed: { label: 'Thất bại', color: 'error' },
  refunded: { label: 'Đã hoàn/Hủy', color: 'error' },
};

export const PAYMENT_METHOD_LABELS: Record<string, { label: string; color: string }> = {
  vietqr_sepay: { label: 'Chuyển khoản (VietQR)', color: 'blue' },
  cash: { label: 'Tiền mặt (Tại két)', color: 'green' },
  card: { label: 'Quẹt thẻ (POS)', color: 'purple' },
  charge_to_room: { label: 'Ghi sổ phòng', color: 'geekblue' },
  pay_at_hotel: { label: 'Thanh toán tại quầy', color: 'default' },
};

export const PAYMENT_CATEGORY_LABELS: Record<string, { label: string; color: string }> = {
  room_deposit: { label: 'Tiền cọc thuê phòng', color: 'geekblue' },
  room_extra: { label: 'Thu thêm tiền phòng', color: 'blue' },
  service_qr: { label: 'Thu dịch vụ QR', color: 'green' },
  service_folio: { label: 'Quyết toán dịch vụ QR', color: 'cyan' },
};

export const CONTENT_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  published: { label: 'Đang hiển thị', color: 'success' },
  draft: { label: 'Bản nháp', color: 'default' },
  archived: { label: 'Đã lưu trữ', color: 'warning' },
  new: { label: 'Chờ phản hồi', color: 'warning' },
  replied: { label: 'Đã phản hồi', color: 'success' },
  resolved: { label: 'Đã xử lý', color: 'success' },
};

export const DELIVERY_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  sent: { label: 'Đã gửi', color: 'success' },
  pending: { label: 'Đang chờ', color: 'processing' },
  queued: { label: 'Trong hàng đợi', color: 'processing' },
  failed: { label: 'Gửi lỗi', color: 'error' },
};

export const NOTIFICATION_EVENT_LABELS: Record<string, string> = {
  service_request_created: 'Yêu cầu QR mới',
  service_request_updated: 'Cập nhật yêu cầu QR',
  reservation_created: 'Đặt phòng trực tuyến mới',
  payment_received: 'Nhận thanh toán SePay',
  low_rating_alert: 'Cảnh báo đánh giá ≤ 3 sao',
  contact_inquiry_created: 'Tin nhắn liên hệ mới',
  room_checked_in: 'Khách nhận phòng',
  room_checked_out: 'Khách trả phòng',
  room_status_updated: 'Cập nhật buồng phòng',
};

export const NOTIFICATION_CHANNEL_LABELS: Record<string, { label: string; color: string }> = {
  websocket: { label: 'Trực tiếp (Web)', color: 'blue' },
  email: { label: 'Email', color: 'geekblue' },
  zalo: { label: 'Zalo OA', color: 'cyan' },
};

export const REFERENCE_TYPE_LABELS: Record<string, string> = {
  room_stay: 'Quyết toán dịch vụ Check-out',
  reservation: 'Tiền thuê phòng',
  service_request: 'Dịch vụ nội khu QR',
};

export function buildPagination(
  page: number,
  pageSize: number,
  total: number,
  onChange: (nextPage: number, nextSize: number) => void
) {
  if (total <= pageSize && page === 1) {
    return false as const;
  }
  return {
    current: page,
    pageSize,
    total,
    showSizeChanger: true,
    pageSizeOptions: ['10', '15', '20', '50'],
    showTotal: (t: number, range: [number, number]) => `${range[0]}–${range[1]} / ${t} mục`,
    onChange,
  };
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]): void {
  const escapeCell = (val: string | number | null | undefined) => {
    const str = String(val ?? '');
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function playNotificationChime(): boolean {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 800);
    return true;
  } catch {
    return false;
  }
}
