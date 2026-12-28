import{j as C,f,e as n,g as u,P as k}from"./index-DylhtflA.js";function t(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function w(e){var i;const a=document.createElement("iframe");a.style.position="fixed",a.style.right="0",a.style.bottom="0",a.style.width="0",a.style.height="0",a.style.border="0",document.body.appendChild(a);const s=(i=a.contentWindow)==null?void 0:i.document;if(!s||!a.contentWindow){document.body.removeChild(a);return}s.open(),s.write(e),s.close(),setTimeout(()=>{var d,r;(d=a.contentWindow)==null||d.focus(),(r=a.contentWindow)==null||r.print(),setTimeout(()=>{a.parentNode&&a.parentNode.removeChild(a)},1e3)},150)}const S=`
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
`;function P(e){var m;if(!(e!=null&&e.payment))return;const a=e.hotel||{},s=e.payment,i=e.reservation,d=e.serviceRequest,r=e.roomStay,x=((m=C[s.paymentMethod])==null?void 0:m.label)||s.paymentMethod,$=s.providerTxId?`SePay (${s.providerTxId})`:s.actorName||"Hệ thống";let l="Khách lưu trú",h="",g=`#${s.referenceId}`,c="",b="";if(i){l=i.guestName||l,h=i.guestPhone||"";const p=i.roomNumber?` · Phòng ${i.roomNumber}`:"";g=`${i.bookingCode}${p}`;const o=`${t(i.roomTypeName||"Tiền thuê phòng")} (${t(f(i.checkInDate))} – ${t(f(i.checkOutDate))}, ${i.nights} đêm)`;c=`
      <tr>
        <td class="c">1</td>
        <td>
          <div class="item-name">${t(s.categoryLabel||"Tiền thuê phòng")}</div>
          <div class="item-sub">${o}</div>
        </td>
        <td class="c">${i.nights} đêm</td>
        <td class="r">${t(n(i.totalAmount))}</td>
        <td class="r strong">${t(n(s.amount))}</td>
      </tr>`,b=`
      ${Number(i.discountAmount||0)>0?`<tr><td colspan="4" class="r muted">Giảm giá${i.voucherCode?` (${t(i.voucherCode)})`:""}</td><td class="r muted">-${t(n(i.discountAmount))}</td></tr>`:""}
      <tr><td colspan="4" class="r muted">Tổng giá trị đơn đặt phòng</td><td class="r">${t(n(i.totalAmount))}</td></tr>
      <tr><td colspan="4" class="r muted">Đã thu lũy kế (gồm phiếu này)</td><td class="r">${t(n(i.paidTotal))}</td></tr>
      <tr><td colspan="4" class="r muted">Còn lại cần thu</td><td class="r">${t(n(i.balanceDue))}</td></tr>`}else if(d){l=d.guestName||l,h=d.guestPhone||"",g=`${d.requestCode}${d.roomNumber?` · Phòng ${d.roomNumber}`:""}`;const p=Array.isArray(d.items)?d.items:[];p.length>0?c=p.map((o,v)=>`
          <tr>
            <td class="c">${v+1}</td>
            <td>
              <div class="item-name">${t(o.name)}</div>
              ${o.optionName?`<div class="item-sub">${t(o.optionName)}</div>`:""}
            </td>
            <td class="c">${o.quantity}</td>
            <td class="r">${t(n(o.unitPrice))}</td>
            <td class="r strong">${t(n(o.lineTotal))}</td>
          </tr>`).join(""):c=`
        <tr>
          <td class="c">1</td>
          <td><div class="item-name">${t(s.transactionContent||"Dịch vụ nội khu QR")}</div></td>
          <td class="c">1</td>
          <td class="r">${t(n(s.amount))}</td>
          <td class="r strong">${t(n(s.amount))}</td>
        </tr>`,Number(d.discountAmount||0)>0&&(b=`<tr><td colspan="4" class="r muted">Giảm giá${d.voucherCode?` (${t(d.voucherCode)})`:""}</td><td class="r muted">-${t(n(d.discountAmount))}</td></tr>`)}else if(r){l=r.guestName||l,h=r.guestPhone||"",g=`${r.roomDisplayName||`Phòng ${r.roomNumber}`}${r.bookingCode?` · ${r.bookingCode}`:""}`;const p=Array.isArray(r.items)?r.items:[];p.length>0?c=p.map((o,v)=>`
          <tr>
            <td class="c">${v+1}</td>
            <td>
              <div class="item-name">${t(o.name)}</div>
              <div class="item-sub">${t(o.requestCode||"")}${o.optionName?` · ${t(o.optionName)}`:""}</div>
            </td>
            <td class="c">${o.quantity}</td>
            <td class="r">${t(n(o.unitPrice))}</td>
            <td class="r strong">${t(n(o.lineTotal))}</td>
          </tr>`).join(""):c=`
        <tr>
          <td class="c">1</td>
          <td><div class="item-name">${t(s.transactionContent||"Quyết toán dịch vụ nội khu")}</div></td>
          <td class="c">1</td>
          <td class="r">${t(n(s.amount))}</td>
          <td class="r strong">${t(n(s.amount))}</td>
        </tr>`}else c=`
      <tr>
        <td class="c">1</td>
        <td><div class="item-name">${t(s.transactionContent||s.categoryLabel||"Thu tiền")}</div></td>
        <td class="c">1</td>
        <td class="r">${t(n(s.amount))}</td>
        <td class="r strong">${t(n(s.amount))}</td>
      </tr>`;const y=`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Phiếu thu ${t(s.paymentCode)}</title>
<style>${S}</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand-name">${t(a.name||"Hotelix Đà Lạt")}</div>
        ${a.address?`<div class="brand-meta">${t(a.address)}</div>`:""}
        <div class="brand-meta">
          ${[a.phone?`Hotline: ${t(a.phone)}`:"",a.email?t(a.email):""].filter(Boolean).join(" · ")}
        </div>
      </div>
      <div class="doc-box">
        <div class="doc-title">Phiếu thu</div>
        <div class="doc-code">${t(s.paymentCode)}</div>
        <div class="brand-meta">${t(u(s.paidAt||s.createdAt))}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-row"><span class="meta-label">Khách hàng</span><span class="meta-val">${t(l)}</span></div>
      <div class="meta-row"><span class="meta-label">Tham chiếu</span><span class="meta-val">${t(g)}</span></div>
      ${h?`<div class="meta-row"><span class="meta-label">Điện thoại</span><span class="meta-val">${t(h)}</span></div>`:'<div class="meta-row"><span class="meta-label">Loại thu</span><span class="meta-val">'+t(s.categoryLabel||"")+"</span></div>"}
      <div class="meta-row"><span class="meta-label">Kênh thanh toán</span><span class="meta-val">${t(x)}</span></div>
      <div class="meta-row"><span class="meta-label">Đối soát</span><span class="meta-val">${t($)}</span></div>
      <div class="meta-row"><span class="meta-label">Trạng thái</span><span class="meta-val">${["success","paid"].includes(String(s.paymentStatus))?"Đã thanh toán":t(s.paymentStatus)}</span></div>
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
        ${c}
        ${b}
        <tr class="grand-row">
          <td colspan="4" class="r">SỐ TIỀN THỰC THU</td>
          <td class="r">${t(n(s.amount))}</td>
        </tr>
      </tbody>
    </table>

    ${s.transactionContent?`<div class="note-box"><strong>Ghi chú:</strong> ${t(s.transactionContent)}</div>`:""}

    <div class="sigs">
      <div>
        <div class="sig-title">Khách hàng / Người nộp tiền</div>
        <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
        <div class="sig-space"></div>
        <div class="sig-name">${t(l)}</div>
      </div>
      <div>
        <div class="sig-title">Người lập phiếu</div>
        <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
        <div class="sig-space"></div>
        <div class="sig-name">${t($)}</div>
      </div>
    </div>

    <div class="footer-print">
      <span>Chứng từ thanh toán điện tử · ${t(a.name||"Hotelix Đà Lạt")}</span>
      <span>In lúc: ${t(u(new Date().toISOString()))}</span>
    </div>
  </div>
</body>
</html>`;w(y)}function D(e){if(!(e!=null&&e.stay))return;const a=e.stay,s=e.room||{},i=e.reservation,d=e.billing||{},r=Array.isArray(e.requests)?e.requests:[],x=Number(d.roomBalanceDue||0),$=Number(d.serviceTotal??a.folioTotal??0),l=Number(d.servicePaid??a.folioPaid??0),h=Number(d.serviceBalanceDue??a.folioBalance??0),g=Number(d.grandTotalDue??x+h),c=d.hasReservation&&i?`
      <div class="sec-title">Mục A — Tiền thuê phòng (${t(i.bookingCode)})</div>
      <table>
        <tbody>
          <tr>
            <td>Lưu trú ${t(f(i.checkInDate))} – ${t(f(i.checkOutDate))} (${i.nights} đêm)</td>
            <td class="r strong">${t(n(d.roomTotal))}</td>
          </tr>
          <tr><td class="muted">Tiền cọc đã thanh toán</td><td class="r muted">-${t(n(d.roomDepositPaid))}</td></tr>
          ${Number(d.roomExtraPaid||0)>0?`<tr><td class="muted">Đã thu thêm trước đó</td><td class="r muted">-${t(n(d.roomExtraPaid))}</td></tr>`:""}
          <tr><td class="strong">Tiền phòng còn cần thu</td><td class="r strong">${t(n(x))}</td></tr>
        </tbody>
      </table>`:`
      <div class="sec-title">Mục A — Tiền thuê phòng</div>
      <div class="note-box">Khách vãng lai (không gắn đơn đặt phòng trực tuyến) · Tiền phòng trên hệ thống: <strong>0đ</strong></div>`,b=r.length>0?r.map((m,p)=>{var N;const o=(m.items||[]).map(T=>`${T.quantity}× ${T.serviceNameVi}`).join(", ")||m.requestCode,v=((N=k[m.paymentStatus])==null?void 0:N.label)||m.paymentStatus;return`
            <tr>
              <td class="c">${p+1}</td>
              <td>
                <div class="item-name">${t(o)}</div>
                <div class="item-sub">${t(m.requestCode)} · ${t(v)}</div>
              </td>
              <td class="r strong">${t(n(m.totalAmount))}</td>
            </tr>`}).join(""):'<tr><td colspan="3" class="c muted">Không có dịch vụ nội khu phát sinh</td></tr>',y=`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Bảng kê Check-out ${t(s.displayNameVi||"")}</title>
<style>${S}</style>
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
        <div class="doc-code">${t(s.displayNameVi||`Phòng ${s.roomNumber||""}`)}</div>
        <div class="brand-meta">${t(u(new Date().toISOString()))}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-row"><span class="meta-label">Khách lưu trú</span><span class="meta-val">${t(a.guestName||"")}</span></div>
      <div class="meta-row"><span class="meta-label">Phòng</span><span class="meta-val">${t(s.displayNameVi||"")}</span></div>
      <div class="meta-row"><span class="meta-label">Check-in</span><span class="meta-val">${t(u(a.checkInAt))}</span></div>
      <div class="meta-row"><span class="meta-label">Dự kiến trả</span><span class="meta-val">${t(u(a.expectedCheckOutAt))}</span></div>
    </div>

    ${c}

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
        ${b}
        <tr><td colspan="2" class="r muted">Tổng phát sinh dịch vụ</td><td class="r">${t(n($))}</td></tr>
        <tr><td colspan="2" class="r muted">Đã thanh toán trước</td><td class="r">-${t(n(l))}</td></tr>
        <tr><td colspan="2" class="r strong">Dịch vụ QR còn cần thu</td><td class="r strong">${t(n(h))}</td></tr>
        <tr class="grand-row">
          <td colspan="2" class="r">TỔNG CẦN THU LÚC CHECK-OUT</td>
          <td class="r">${t(n(g))}</td>
        </tr>
      </tbody>
    </table>

    <div class="sigs">
      <div>
        <div class="sig-title">Khách lưu trú</div>
        <div class="sig-sub">(Ký, xác nhận bảng kê)</div>
        <div class="sig-space"></div>
        <div class="sig-name">${t(a.guestName||"")}</div>
      </div>
      <div>
        <div class="sig-title">Lễ tân khách sạn</div>
        <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
        <div class="sig-space"></div>
      </div>
    </div>

    <div class="footer-print">
      <span>Hotelix Đà Lạt · Bảng kê lưu trú</span>
      <span>In lúc: ${t(u(new Date().toISOString()))}</span>
    </div>
  </div>
</body>
</html>`;w(y)}function z(e){const a=`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Thẻ QR ${t(e.roomLabel)}</title>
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
      <div class="brand">${t(e.hotelName)}</div>
      <div class="room">${t(e.roomLabel)}</div>
      ${e.subLabel?`<div class="sub">${t(e.subLabel)}</div>`:""}
    </div>
    <div class="body">
      <div class="qr-wrap">${e.qrSvgHtml}</div>
      <div class="cta">Quét mã QR để sử dụng dịch vụ</div>
      <div class="items">Gọi món · Tiện ích · Dọn phòng</div>
      ${e.wifiSsid?`<div class="wifi">Wi-Fi: <strong>${t(e.wifiSsid)}</strong>${e.wifiPassword?` · MK: <strong>${t(e.wifiPassword)}</strong>`:""}</div>`:""}
    </div>
  </div>
</body>
</html>`;w(a)}export{D as a,z as b,P as p};
