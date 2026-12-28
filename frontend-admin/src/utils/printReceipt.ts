import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, formatVnd, formatDate, formatDateTime } from './format';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function printHtmlDocument(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  }, 150);
}

const BASE_PRINT_STYLES = `
  @page { size: A5 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; font-size: 12px; line-height: 1.45; }
  .sheet { max-width: 680px; margin: 0 auto; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; gap: 16px; }
  .brand-name { font-size: 16px; font-weight: 700; letter-spacing: 0.02em; }
  .brand-meta { font-size: 11px; color: #475569; margin-top: 2px; }
  .doc-box { text-align: right; }
  .doc-title { font-size: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
  .doc-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; font-weight: 600; margin-top: 2px; }
  .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; margin-bottom: 14px; padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; }
  .meta-row { display: flex; justify-content: space-between; gap: 8px; }
  .meta-label { color: #64748b; }
  .meta-val { font-weight: 600; text-align: right; }
  .sec-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; margin: 12px 0 6px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 7px 8px; vertical-align: top; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; color: #475569; text-align: left; }
  .c { text-align: center; }
  .r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .strong { font-weight: 700; }
  .muted { color: #64748b; font-size: 11px; }
  .item-name { font-weight: 600; }
  .item-sub { font-size: 11px; color: #64748b; margin-top: 1px; }
  .grand-row td { border-top: 1.5px solid #0f172a; border-bottom: 1.5px solid #0f172a; padding: 9px 8px; font-size: 13px; font-weight: 700; }
  .note-box { font-size: 11px; color: #334155; margin-bottom: 18px; }
  .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 24px; text-align: center; }
  .sig-title { font-weight: 600; font-size: 12px; }
  .sig-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
  .sig-space { height: 52px; }
  .sig-name { font-weight: 600; font-size: 12px; }
  .footer-print { margin-top: 20px; border-top: 1px dashed #cbd5e1; padding-top: 8px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
`;

export function printPaymentReceipt(detail: any): void {
  if (!detail?.payment) return;

  const hotel = detail.hotel || {};
  const p = detail.payment;
  const res = detail.reservation;
  const req = detail.serviceRequest;
  const stay = detail.roomStay;

  const methodLabel = PAYMENT_METHOD_LABELS[p.paymentMethod]?.label || p.paymentMethod;
  const actorLabel = p.providerTxId ? `SePay (${p.providerTxId})` : p.actorName || 'Hệ thống';

  let customerName = 'Khách lưu trú';
  let customerPhone = '';
  let refSummary = `#${p.referenceId}`;
  let tableRowsHtml = '';
  let extraTotalsHtml = '';

  if (res) {
    customerName = res.guestName || customerName;
    customerPhone = res.guestPhone || '';
    const roomPart = res.roomNumber ? ` · Phòng ${res.roomNumber}` : '';
    refSummary = `${res.bookingCode}${roomPart}`;
    const desc = `${escapeHtml(res.roomTypeName || 'Tiền thuê phòng')} (${escapeHtml(formatDate(res.checkInDate))} – ${escapeHtml(formatDate(res.checkOutDate))}, ${res.nights} đêm)`;
    tableRowsHtml = `
      <tr>
        <td class="c">1</td>
        <td>
          <div class="item-name">${escapeHtml(p.categoryLabel || 'Tiền thuê phòng')}</div>
          <div class="item-sub">${desc}</div>
        </td>
        <td class="c">${res.nights} đêm</td>
        <td class="r">${escapeHtml(formatVnd(res.totalAmount))}</td>
        <td class="r strong">${escapeHtml(formatVnd(p.amount))}</td>
      </tr>`;

    const discountRow =
      Number(res.discountAmount || 0) > 0
        ? `<tr><td colspan="4" class="r muted">Giảm giá${res.voucherCode ? ` (${escapeHtml(res.voucherCode)})` : ''}</td><td class="r muted">-${escapeHtml(formatVnd(res.discountAmount))}</td></tr>`
        : '';

    extraTotalsHtml = `
      ${discountRow}
      <tr><td colspan="4" class="r muted">Tổng giá trị đơn đặt phòng</td><td class="r">${escapeHtml(formatVnd(res.totalAmount))}</td></tr>
      <tr><td colspan="4" class="r muted">Đã thu lũy kế (gồm phiếu này)</td><td class="r">${escapeHtml(formatVnd(res.paidTotal))}</td></tr>
      <tr><td colspan="4" class="r muted">Còn lại cần thu</td><td class="r">${escapeHtml(formatVnd(res.balanceDue))}</td></tr>`;
  } else if (req) {
    customerName = req.guestName || customerName;
    customerPhone = req.guestPhone || '';
    refSummary = `${req.requestCode}${req.roomNumber ? ` · Phòng ${req.roomNumber}` : ''}`;
    const items = Array.isArray(req.items) ? req.items : [];
    if (items.length > 0) {
      tableRowsHtml = items
        .map(
          (it: any, idx: number) => `
          <tr>
            <td class="c">${idx + 1}</td>
            <td>
              <div class="item-name">${escapeHtml(it.name)}</div>
              ${it.optionName ? `<div class="item-sub">${escapeHtml(it.optionName)}</div>` : ''}
            </td>
            <td class="c">${it.quantity}</td>
            <td class="r">${escapeHtml(formatVnd(it.unitPrice))}</td>
            <td class="r strong">${escapeHtml(formatVnd(it.lineTotal))}</td>
          </tr>`
        )
        .join('');
    } else {
      tableRowsHtml = `
        <tr>
          <td class="c">1</td>
          <td><div class="item-name">${escapeHtml(p.transactionContent || 'Dịch vụ nội khu QR')}</div></td>
          <td class="c">1</td>
          <td class="r">${escapeHtml(formatVnd(p.amount))}</td>
          <td class="r strong">${escapeHtml(formatVnd(p.amount))}</td>
        </tr>`;
    }
    if (Number(req.discountAmount || 0) > 0) {
      extraTotalsHtml = `<tr><td colspan="4" class="r muted">Giảm giá${req.voucherCode ? ` (${escapeHtml(req.voucherCode)})` : ''}</td><td class="r muted">-${escapeHtml(formatVnd(req.discountAmount))}</td></tr>`;
    }
  } else if (stay) {
    customerName = stay.guestName || customerName;
    customerPhone = stay.guestPhone || '';
    refSummary = `${stay.roomDisplayName || `Phòng ${stay.roomNumber}`}${stay.bookingCode ? ` · ${stay.bookingCode}` : ''}`;
    const items = Array.isArray(stay.items) ? stay.items : [];
    if (items.length > 0) {
      tableRowsHtml = items
        .map(
          (it: any, idx: number) => `
          <tr>
            <td class="c">${idx + 1}</td>
            <td>
              <div class="item-name">${escapeHtml(it.name)}</div>
              <div class="item-sub">${escapeHtml(it.requestCode || '')}${it.optionName ? ` · ${escapeHtml(it.optionName)}` : ''}</div>
            </td>
            <td class="c">${it.quantity}</td>
            <td class="r">${escapeHtml(formatVnd(it.unitPrice))}</td>
            <td class="r strong">${escapeHtml(formatVnd(it.lineTotal))}</td>
          </tr>`
        )
        .join('');
    } else {
      tableRowsHtml = `
        <tr>
          <td class="c">1</td>
          <td><div class="item-name">${escapeHtml(p.transactionContent || 'Quyết toán dịch vụ nội khu')}</div></td>
          <td class="c">1</td>
          <td class="r">${escapeHtml(formatVnd(p.amount))}</td>
          <td class="r strong">${escapeHtml(formatVnd(p.amount))}</td>
        </tr>`;
    }
  } else {
    tableRowsHtml = `
      <tr>
        <td class="c">1</td>
        <td><div class="item-name">${escapeHtml(p.transactionContent || p.categoryLabel || 'Thu tiền')}</div></td>
        <td class="c">1</td>
        <td class="r">${escapeHtml(formatVnd(p.amount))}</td>
        <td class="r strong">${escapeHtml(formatVnd(p.amount))}</td>
      </tr>`;
  }

  const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Phiếu thu ${escapeHtml(p.paymentCode)}</title>
<style>${BASE_PRINT_STYLES}</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand-name">${escapeHtml(hotel.name || 'Hotelix Đà Lạt')}</div>
        ${hotel.address ? `<div class="brand-meta">${escapeHtml(hotel.address)}</div>` : ''}
        <div class="brand-meta">
          ${[hotel.phone ? `Hotline: ${escapeHtml(hotel.phone)}` : '', hotel.email ? escapeHtml(hotel.email) : ''].filter(Boolean).join(' · ')}
        </div>
      </div>
      <div class="doc-box">
        <div class="doc-title">Phiếu thu</div>
        <div class="doc-code">${escapeHtml(p.paymentCode)}</div>
        <div class="brand-meta">${escapeHtml(formatDateTime(p.paidAt || p.createdAt))}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-row"><span class="meta-label">Khách hàng</span><span class="meta-val">${escapeHtml(customerName)}</span></div>
      <div class="meta-row"><span class="meta-label">Tham chiếu</span><span class="meta-val">${escapeHtml(refSummary)}</span></div>
      ${customerPhone ? `<div class="meta-row"><span class="meta-label">Điện thoại</span><span class="meta-val">${escapeHtml(customerPhone)}</span></div>` : '<div class="meta-row"><span class="meta-label">Loại thu</span><span class="meta-val">' + escapeHtml(p.categoryLabel || '') + '</span></div>'}
      <div class="meta-row"><span class="meta-label">Kênh thanh toán</span><span class="meta-val">${escapeHtml(methodLabel)}</span></div>
      <div class="meta-row"><span class="meta-label">Đối soát</span><span class="meta-val">${escapeHtml(actorLabel)}</span></div>
      <div class="meta-row"><span class="meta-label">Trạng thái</span><span class="meta-val">${['success', 'paid'].includes(String(p.paymentStatus)) ? 'Đã thanh toán' : escapeHtml(p.paymentStatus)}</span></div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="c" style="width: 36px">#</th>
          <th>Nội dung</th>
          <th class="c" style="width: 72px">SL</th>
          <th class="r" style="width: 110px">Đơn giá</th>
          <th class="r" style="width: 115px">Thành tiền</th>
        </tr>
      </thead>
      <tbody>
        ${tableRowsHtml}
        ${extraTotalsHtml}
        <tr class="grand-row">
          <td colspan="4" class="r">SỐ TIỀN THỰC THU</td>
          <td class="r">${escapeHtml(formatVnd(p.amount))}</td>
        </tr>
      </tbody>
    </table>

    ${p.transactionContent ? `<div class="note-box"><strong>Ghi chú:</strong> ${escapeHtml(p.transactionContent)}</div>` : ''}

    <div class="sigs">
      <div>
        <div class="sig-title">Khách hàng / Người nộp tiền</div>
        <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(customerName)}</div>
      </div>
      <div>
        <div class="sig-title">Người lập phiếu</div>
        <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(actorLabel)}</div>
      </div>
    </div>

    <div class="footer-print">
      <span>Chứng từ thanh toán điện tử · ${escapeHtml(hotel.name || 'Hotelix Đà Lạt')}</span>
      <span>In lúc: ${escapeHtml(formatDateTime(new Date().toISOString()))}</span>
    </div>
  </div>
</body>
</html>`;

  printHtmlDocument(html);
}

export function printStayStatement(folio: any): void {
  if (!folio?.stay) return;

  const stay = folio.stay;
  const room = folio.room || {};
  const res = folio.reservation;
  const billing = folio.billing || {};
  const requests = Array.isArray(folio.requests) ? folio.requests : [];

  const roomDue = Number(billing.roomBalanceDue || 0);
  const svcTotal = Number(billing.serviceTotal ?? stay.folioTotal ?? 0);
  const svcPaid = Number(billing.servicePaid ?? stay.folioPaid ?? 0);
  const svcDue = Number(billing.serviceBalanceDue ?? stay.folioBalance ?? 0);
  const grandDue = Number(billing.grandTotalDue ?? roomDue + svcDue);

  const roomSectionHtml = billing.hasReservation && res
    ? `
      <div class="sec-title">Mục A — Tiền thuê phòng (${escapeHtml(res.bookingCode)})</div>
      <table>
        <tbody>
          <tr>
            <td>Lưu trú ${escapeHtml(formatDate(res.checkInDate))} – ${escapeHtml(formatDate(res.checkOutDate))} (${res.nights} đêm)</td>
            <td class="r strong">${escapeHtml(formatVnd(billing.roomTotal))}</td>
          </tr>
          <tr><td class="muted">Tiền cọc đã thanh toán</td><td class="r muted">-${escapeHtml(formatVnd(billing.roomDepositPaid))}</td></tr>
          ${Number(billing.roomExtraPaid || 0) > 0 ? `<tr><td class="muted">Đã thu thêm trước đó</td><td class="r muted">-${escapeHtml(formatVnd(billing.roomExtraPaid))}</td></tr>` : ''}
          <tr><td class="strong">Tiền phòng còn cần thu</td><td class="r strong">${escapeHtml(formatVnd(roomDue))}</td></tr>
        </tbody>
      </table>`
    : `
      <div class="sec-title">Mục A — Tiền thuê phòng</div>
      <div class="note-box">Khách vãng lai (không gắn đơn đặt phòng trực tuyến) · Tiền phòng trên hệ thống: <strong>0đ</strong></div>`;

  const reqRows = requests.length > 0
    ? requests
        .map((r: any, idx: number) => {
          const itemsDesc = (r.items || []).map((i: any) => `${i.quantity}× ${i.serviceNameVi}`).join(', ') || r.requestCode;
          const payLabel = PAYMENT_STATUS_LABELS[r.paymentStatus]?.label || r.paymentStatus;
          return `
            <tr>
              <td class="c">${idx + 1}</td>
              <td>
                <div class="item-name">${escapeHtml(itemsDesc)}</div>
                <div class="item-sub">${escapeHtml(r.requestCode)} · ${escapeHtml(payLabel)}</div>
              </td>
              <td class="r strong">${escapeHtml(formatVnd(r.totalAmount))}</td>
            </tr>`;
        })
        .join('')
    : `<tr><td colspan="3" class="c muted">Không có dịch vụ nội khu phát sinh</td></tr>`;

  const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Bảng kê Check-out ${escapeHtml(room.displayNameVi || '')}</title>
<style>${BASE_PRINT_STYLES}</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand-name">Hotelix Đà Lạt</div>
        <div class="brand-meta">Bảng kê công nợ & Quyết toán lưu trú</div>
      </div>
      <div class="doc-box">
        <div class="doc-title">Bảng kê Check-out</div>
        <div class="doc-code">${escapeHtml(room.displayNameVi || `Phòng ${room.roomNumber || ''}`)}</div>
        <div class="brand-meta">${escapeHtml(formatDateTime(new Date().toISOString()))}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-row"><span class="meta-label">Khách lưu trú</span><span class="meta-val">${escapeHtml(stay.guestName || '')}</span></div>
      <div class="meta-row"><span class="meta-label">Phòng</span><span class="meta-val">${escapeHtml(room.displayNameVi || '')}</span></div>
      <div class="meta-row"><span class="meta-label">Check-in</span><span class="meta-val">${escapeHtml(formatDateTime(stay.checkInAt))}</span></div>
      <div class="meta-row"><span class="meta-label">Dự kiến trả</span><span class="meta-val">${escapeHtml(formatDateTime(stay.expectedCheckOutAt))}</span></div>
    </div>

    ${roomSectionHtml}

    <div class="sec-title">Mục B — Dịch vụ nội khu QR</div>
    <table>
      <thead>
        <tr>
          <th class="c" style="width: 36px">#</th>
          <th>Chi tiết dịch vụ</th>
          <th class="r" style="width: 115px">Số tiền</th>
        </tr>
      </thead>
      <tbody>
        ${reqRows}
        <tr><td colspan="2" class="r muted">Tổng phát sinh dịch vụ</td><td class="r">${escapeHtml(formatVnd(svcTotal))}</td></tr>
        <tr><td colspan="2" class="r muted">Đã thanh toán trước</td><td class="r">-${escapeHtml(formatVnd(svcPaid))}</td></tr>
        <tr><td colspan="2" class="r strong">Dịch vụ QR còn cần thu</td><td class="r strong">${escapeHtml(formatVnd(svcDue))}</td></tr>
        <tr class="grand-row">
          <td colspan="2" class="r">TỔNG CẦN THU LÚC CHECK-OUT</td>
          <td class="r">${escapeHtml(formatVnd(grandDue))}</td>
        </tr>
      </tbody>
    </table>

    <div class="sigs">
      <div>
        <div class="sig-title">Khách lưu trú</div>
        <div class="sig-sub">(Ký, xác nhận bảng kê)</div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(stay.guestName || '')}</div>
      </div>
      <div>
        <div class="sig-title">Lễ tân khách sạn</div>
        <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
        <div class="sig-space"></div>
      </div>
    </div>

    <div class="footer-print">
      <span>Hotelix Đà Lạt · Bảng kê lưu trú</span>
      <span>In lúc: ${escapeHtml(formatDateTime(new Date().toISOString()))}</span>
    </div>
  </div>
</body>
</html>`;

  printHtmlDocument(html);
}

export function printQrStandeeCard(card: {
  hotelName?: string;
  roomLabel: string;
  subLabel?: string;
  qrSvgHtml: string;
  wifiSsid?: string;
  wifiPassword?: string;
}): void {
  const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Thẻ QR ${escapeHtml(card.roomLabel)}</title>
<style>
  @page { size: A6 portrait; margin: 8mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; margin: 0; padding: 12px; display: flex; justify-content: center; }
  .card { width: 100%; max-width: 320px; border: 1.5px solid #cbd5e1; border-radius: 16px; overflow: hidden; text-align: center; }
  .head { background: #1B3B32; color: #fff; padding: 18px 16px; }
  .brand { font-size: 10px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: #DFC078; }
  .room { font-size: 20px; font-weight: 800; margin-top: 6px; }
  .sub { font-size: 11px; color: rgba(255,255,255,0.82); margin-top: 2px; }
  .body { padding: 20px 18px; }
  .qr-wrap { margin: 0 auto 14px; padding: 10px; border: 1px solid #e2e8f0; border-radius: 12px; display: inline-block; background: #fff; }
  .qr-wrap svg { width: 184px; height: 184px; display: block; }
  .cta { font-size: 12px; font-weight: 700; color: #0f172a; }
  .items { font-size: 11px; color: #475569; margin-top: 3px; }
  .wifi { margin-top: 12px; padding-top: 10px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #334155; }
</style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div class="brand">${escapeHtml(card.hotelName || 'HOTELIX ĐÀ LẠT')}</div>
      <div class="room">${escapeHtml(card.roomLabel)}</div>
      ${card.subLabel ? `<div class="sub">${escapeHtml(card.subLabel)}</div>` : ''}
    </div>
    <div class="body">
      <div class="qr-wrap">${card.qrSvgHtml}</div>
      <div class="cta">Quét mã QR để sử dụng dịch vụ</div>
      <div class="items">Gọi món · Tiện ích · Dọn phòng</div>
      ${card.wifiSsid ? `<div class="wifi">Wi-Fi: <strong>${escapeHtml(card.wifiSsid)}</strong>${card.wifiPassword ? ` · MK: <strong>${escapeHtml(card.wifiPassword)}</strong>` : ''}</div>` : ''}
    </div>
  </div>
</body>
</html>`;

  printHtmlDocument(html);
}
