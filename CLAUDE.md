# CLAUDE.md — Hotelix-Pro Architecture & Engineering Contract

Tài liệu này là **nguồn chân lý duy nhất (Single Source of Truth)** cho toàn bộ kiến trúc, cấu trúc thư mục, ranh giới module, thiết kế cơ sở dữ liệu, hệ thống giao diện và kỷ luật mã nguồn của dự án **Hotelix-Pro** (triển khai thực tế mẫu **Hotelix Đà Lạt — 3★ European Boutique Hotel**, kiến trúc **Multi-Tenant SaaS-Ready**).

Mọi AI Agent và lập trình viên làm việc trên repository này **BẮT BUỘC** đọc và tuân thủ nghiêm ngặt toàn bộ quy định dưới đây. Không tự ý sáng tạo thư mục mới, không đi lệch kiến trúc, không tạo file rác.

---

## 1. Quy tắc tối thượng (Non-Negotiable Rules)

1. **TUYỆT ĐỐI KHÔNG COMMENT TRONG MỌI FILE CODE:**
   - Cấm hoàn toàn `//`, `/* ... */`, `/** ... */` (PHPDoc/JSDoc), `<!-- ... -->` trong tất cả file mã nguồn thuộc dự án: `.php`, `.ts`, `.tsx`, `.js`, `.jsx`, `.css`, `.html` (trong `app/`, `public/`, `frontend-admin/src/`, `frontend-client/src/`).
   - Khi sao chép file từ dự án mẫu (`D:\xampp\htdocs\ViPho\demodev_vipho`) hoặc khung CodeIgniter 4, **bắt buộc xóa sạch 100% comment** trước khi lưu.
   - Mã nguồn phải tự giải thích thông qua tên class, tên method, tên biến và khai báo kiểu dữ liệu tường minh (PHP 8.2 strict typing, TypeScript strict types).
2. **KHÓA CHẶT CẤU TRÚC THƯ MỤC & RANH GIỚI MODULE:**
   - Chỉ được phép đặt code nghiệp vụ trong đúng **14 modules** được định nghĩa tại mục 3 (`app/Modules/*`).
   - Không tạo controller nghiệp vụ trong `app/Controllers/` (thư mục này chỉ chứa duy nhất `BaseController.php` và `Home.php`).
   - Không tạo file helper/script/test tạm ở thư mục gốc dự án.
3. **KHÔNG ĐẨY FILE TEST, MIGRATION, SQL, DB, ENV LÊN GIT:**
   - Toàn bộ file test (`tests/`, `*.test.*`, `*.spec.*`, `phpunit*`), migration (`**/Database/Migrations/**`, `*migration*`), seed (`**/Database/Seeds/**`), file cơ sở dữ liệu (`*.sql`, `*.db`, `*.sqlite`, `/database/`), `.env*` và tài liệu nội bộ (`*.docx`) đều bị khóa cứng trong `.gitignore`.
   - File SQL khởi tạo schema và dữ liệu mẫu chạy cục bộ chỉ được đặt trong `database/` (`database/schema.sql`, `database/seed_demo.sql`) và tuyệt đối không commit lên Git.
4. **CÔ LẬP DỮ LIỆU ĐA KHÁCH SẠN (MULTI-TENANT ISOLATION):**
   - Mọi bảng nghiệp vụ đều bắt buộc có `hotel_id BIGINT UNSIGNED NOT NULL` + khóa ngoại tới `hotels(id)` và composite index `(hotel_id, ...)`.
   - Tại mọi API Admin (`/api/v1/admin/*`), `hotel_id` bắt buộc lấy từ phiên đăng nhập nhân sự (`$this->getCurrentHotelId()`), **tuyệt đối không tin `hotel_id` gửi từ body/query client** (trừ `super_admin` khi chuyển ngữ cảnh quản trị chuỗi).
   - Tại mọi API Public Guest (`/api/v1/guest/*`, `/api/v1/public/*`), `hotel_id` được giải mã từ `hotel_slug` hoặc `hotel_rooms.qr_token` phía server.
5. **BẢO MẬT & KHÔNG HARDCODE BÍ MẬT:**
   - Tuyệt đối không hardcode khóa API, mật khẩu DB, R2 key, SePay key, Gemini key trong mã nguồn (luôn đọc từ `.env` hoặc bảng `hotel_settings` mã hóa).
   - Mật khẩu nhân sự dùng `password_hash($password, PASSWORD_DEFAULT)` (Bcrypt), token phiên 64 ký tự hex băm `hash('sha256', $token)` lưu trong `auth_sessions`.
   - Upload ảnh ưu tiên Cloudflare R2 khi đủ biến môi trường `R2_*`; nếu chưa cấu hình, tự fallback an toàn sang `public/uploads/`.
6. **CHUẨN PHẢN HỒI API DUY NHẤT:**
   - Mọi endpoint trả về JSON thông qua `App\Core\ResponseTrait`:
     - Thành công: `{ "status": true, "code": 200|201, "message": "...", "data": ... }`
     - Lỗi: `{ "status": false, "code": 4xx|5xx, "message": "...", "errors": ... }`
   - Bao gồm cả `RateLimiter` (HTTP 429) và `AdminAuth` (HTTP 401/403) phải trả đúng cấu trúc `status: false`.

---

## 2. Tech Stack & Môi trường vận hành

| Thành phần | Công nghệ & Phiên bản | Ghi chú môi trường cục bộ |
| :--- | :--- | :--- |
| **Backend API** | PHP `^8.2` + CodeIgniter 4 (`^4.7`) — Modular Monolith | Binary local: `D:\xampp\php82\php.exe` |
| **Database** | MySQL 8.0+ / MariaDB (InnoDB, `utf8mb4_unicode_ci`) | XAMPP MySQL (`127.0.0.1:3306`) |
| **Realtime & Cache** | Pusher/Soketi (`pusher/pusher-php-server`), Predis (`predis/predis`) | Fallback an toàn (try-catch) khi chưa bật WebSocket/Redis |
| **Frontend Admin** | React 18 + TypeScript + Ant Design 6 + Tailwind CSS + Vite | Dev port `5174`, build xuất `public/admin/` |
| **Frontend Client** | React 18 + TypeScript + Tailwind CSS + `i18next` (VI/EN) + Vite | Dev port `5173`, build xuất `public/client/` |
| **Tích hợp bên thứ 3** | SePay VietQR, Google Gemini (`gemini-2.5-flash`), Cloudflare R2, Email/Zalo Queue | Cấu hình qua `.env` và `hotel_settings` |

### Quy ước lệnh phát triển (Local Dev)
- Chạy PHP 8.2 Backend API: `D:\xampp\php82\php.exe spark serve --host 127.0.0.1 --port 8084`
- Chạy Dev Frontend Client: `cd frontend-client && npm run dev` (proxy `/api` → `http://127.0.0.1:8084`)
- Chạy Dev Frontend Admin: `cd frontend-admin && npm run dev` (proxy `/api` → `http://127.0.0.1:8084`)
- Build Production: `npm run build` ở cả `frontend-client` (xuất `public/client/`) và `frontend-admin` (xuất `public/admin/`). Server hosting PHP 8.2 không cần Node.js.

---

## 3. Cấu trúc thư mục chuẩn (Locked Directory Tree)

```text
Hotelix-Pro/
├── app/
│   ├── Config/                     # Cấu hình CodeIgniter 4 (Routes.php tự nạp app/Modules/*/Config/Routes.php)
│   ├── Controllers/
│   │   ├── BaseController.php
│   │   └── Home.php                # Điều hướng gốc sang public/client/
│   ├── Core/
│   │   ├── BaseController.php      # Kế thừa ResponseTrait, getCurrentUser(), getCurrentHotelId()
│   │   ├── BaseModel.php           # Timestamps chuẩn, tenant helper
│   │   ├── BaseService.php         # Transaction wrapper chuẩn InnoDB
│   │   └── ResponseTrait.php       # respondSuccess() & respondError()
│   ├── Filters/
│   │   ├── AdminAuth.php           # Xác thực Bearer SHA-256, RBAC role & department, Cache-Control: no-store
│   │   └── RateLimiter.php         # Token Bucket chống brute-force & spam QR/Booking
│   ├── Helpers/
│   │   ├── format_helper.php
│   │   └── storage_helper.php
│   ├── Libraries/
│   │   ├── SepayVerifier.php
│   │   ├── VietQrHelper.php
│   │   └── WebSocketBroadcaster.php
│   ├── Services/
│   │   └── R2Service.php           # Không hardcode key; fallback local public/uploads/
│   ├── Views/errors/
│   └── Modules/                    # ĐÚNG 14 MODULES ĐỘC LẬP (Plug-and-Play)
│       ├── Tenant/                 # Khách sạn, branding, plan/feature flags, cấu hình SePay/PIN
│       ├── Auth/                   # Login, session, profile, quản lý nhân sự & ma trận RBAC
│       ├── Room/                   # Khu vực/tầng, 4 hạng phòng, 20 phòng + 2 khu chung, phiên room_stays & PIN
│       ├── Reservation/            # Đặt phòng trực tuyến, kiểm tra phòng trống, tra cứu mã đặt phòng, cọc VietQR
│       ├── ServiceCatalog/         # Danh mục & dịch vụ song ngữ VI/EN (4 nhóm có phí + 4 nhóm miễn phí)
│       ├── ServiceRequest/         # Lõi tiếp nhận yêu cầu QR, auto-routing 4 bộ phận, SLA, đánh giá sao
│       ├── QrStudio/               # Sinh/xoay qr_token theo phòng/khu vực, template in standee hàng loạt
│       ├── GuestPortal/            # API public cho khách quét QR / nhập Số phòng + PIN 4 số, live tracker
│       ├── Finance/                # Sổ thu integer VND, Idempotency-Key, Charge-to-Room Folio, báo cáo KPI
│       ├── PaymentSepay/           # VietQR động theo từng hotel_id & SePay Webhook đối soát tự động
│       ├── Content/                # CMS Hotelix (ảnh Hero slideshow, cẩm nang Wi-Fi/ăn sáng/nội quy, upload)
│       ├── Voucher/                # Ưu đãi nội khu & Promo Popup
│       ├── Notification/           # NotificationHub (WebSocket + Database Queue Email/Zalo)
│       └── AiChat/                 # Trợ lý Concierge AI song ngữ VI/EN đọc dữ liệu thật từ DB
├── frontend-admin/                 # SPA Quản trị — UI đồng bộ phong cách ViPho (Ant Design 6 + Tailwind)
│   └── src/
│       ├── assets/
│       ├── components/
│       │   ├── common/             # TableSettings, ThemeToggle, ToastContainer, ErrorBoundary, CredentialHandoffModal
│       │   ├── finance/
│       │   └── layout/             # AdminLayout.tsx (Collapsible Sidebar + Drawer + Live Shift Pulse + RBAC)
│       ├── context/                # AuthContext (RBAC permissions + RoleGuard), ThemeContext, ToastContext
│       ├── hooks/                  # useDebouncedValue, useViewport
│       ├── pages/                  # Đúng 14 trang quản trị (React.lazy code-split, mục 6A)
│       ├── services/               # Typed API clients gọi /api/v1/*
│       ├── types/
│       └── utils/
├── frontend-client/                # SPA Khách hàng Hotelix Đà Lạt + Guest QR App (Tailwind + i18next)
│   └── src/
│       ├── assets/
│       ├── components/
│       │   ├── common/             # LanguageSwitcher, ThemeToggle, BrandLogo, AiChatWidget, BackToTopButton, DialogModal, InRoomAccessBar, PinInput, Reveal, ToastContainer, ScrollToTop
│       │   ├── drawers/            # ServiceCartDrawer (Giỏ hàng + Chọn khung giờ + Thanh toán/PIN)
│       │   ├── layout/             # HotelHeader, HotelFooter, RootLayout
│       │   └── qr/                 # ReviewModal
│       ├── context/                # ThemeContext, GuestSessionContext, CartContext, HotelContext, ToastContext
│       ├── i18n/
│       │   ├── index.ts
│       │   └── locales/
│       │       ├── vi.ts
│       │       └── en.ts
│       ├── pages/                  # Đúng 9 trang khách hàng (mục 6B)
│       ├── services/
│       ├── types/
│       └── utils/
├── public/
│   ├── admin/                      # Bundle production của frontend-admin
│   ├── client/                     # Bundle production của frontend-client
│   ├── uploads/                    # Ảnh tải lên cục bộ (fallback khi chưa bật R2)
│   ├── index.php
│   └── .htaccess
├── writable/
├── CLAUDE.md
├── .gitignore
├── .htaccess
├── composer.json
├── preload.php
└── spark
```

### Quy ước bên trong mỗi Backend Module (`app/Modules/<ModuleName>/`)
```text
app/Modules/<ModuleName>/
├── Config/Routes.php               # Bắt buộc — tự động nạp bởi app/Config/Routes.php
├── Controllers/                    # Chỉ nhận request, validate input, gọi Service, trả ResponseTrait
├── Services/                       # Toàn bộ nghiệp vụ, giao dịch DB, gọi NotificationHub
├── Models/                         # Tương tác bảng dữ liệu, ép lọc hotel_id
└── Domain/                         # (Tùy chọn) Value Objects, Exceptions (VD: Money, FinanceException)
```

---

## 4. Nghiệp vụ lõi & Mô hình khách sạn chuẩn (`Hotelix Đà Lạt — 3★`)

### A. Quy mô & Dữ liệu mẫu
- **Thương hiệu mặc định (Tenant #1):** `Hotelix Đà Lạt` (`slug: hotelix`, hạng 3★ Boutique phong cách Châu Âu Đà Lạt).
- **Phòng & Khu vực:** **20 phòng** chia **4 tầng** (`101–105`, `201–205`, `301–305`, `401–405`) thuộc **4 hạng phòng** (`Standard Pine`, `Superior Balcony`, `Deluxe Valley View`, `Family European Suite`) + **2 khu vực chung** (`Sảnh lễ tân`, `Nhà hàng ăn sáng`).
- **4 Nhóm dịch vụ Có phí (Upsell):**
  1. `fnb` — Đồ ăn & Thức uống tại phòng (Bữa sáng kiểu Âu, Lẩu gà lá é Đà Lạt, Trà Atisô mật ong & Bánh ngọt, Cà phê Cầu Đất phin gỗ, Mì xào bò, Cơm chiên hải sản...).
  2. `laundry` — Giặt ủi nhanh trong ngày (giặt sấy theo kg, ủi đồ công sở).
  3. `transport` — Xe đưa đón sân bay Liên Khương & Thuê xe máy (có chọn ngày-giờ).
  4. `spa_tour` — Spa xông hơi thảo mộc & Tour săn mây Cầu Đất / City Tour Đà Lạt (đặt lịch khung giờ).
- **4 Nhóm tiện ích Miễn phí (0đ):**
  1. `housekeeping` — Dọn phòng ngay / Không làm phiền (DND).
  2. `amenities` — Thêm khăn tắm, gối, chăn ấm, nước suối, bộ bàn chải.
  3. `borrow` — Mượn bàn ủi, máy sấy, máy sưởi mini, ổ cắm chuyển đổi, ô/dù.
  4. `maintenance` — Báo sự cố kỹ thuật (máy lạnh/sưởi, Wi-Fi, nước nóng, điện/khóa).

### B. 4 Bộ phận vận hành & Phân quyền RBAC
- **Vai trò (`users.role`):** `super_admin`, `hotel_owner`, `manager`, `front_desk`, `housekeeping`, `fnb`, `maintenance`, `spa`, `accounting`.
- **Tự động phân tuyến yêu cầu QR (`department_code`):**
  - `front_desk` (Lễ tân): Đặt xe/thuê xe máy, Tour/Spa (mặc định nếu chưa tách đội Spa), mượn đồ, Check-in/Check-out phòng, chốt công nợ phòng, theo dõi toàn bộ 4 bộ phận.
  - `housekeeping` (Buồng phòng): Dọn phòng, DND, thêm đồ dùng, giặt ủi.
  - `fnb` (Nhà hàng / Bếp): Toàn bộ đơn đồ ăn & thức uống tại phòng.
  - `maintenance` (Kỹ thuật): Toàn bộ sự cố điện, nước nóng, Wi-Fi, điều hòa/sưởi, khóa cửa.
  - `spa` (Mở rộng tùy chọn): Bật khi khách sạn có đội Spa riêng.

### C. Cơ chế xác thực Khách QR không cần đăng ký tài khoản
1. Mỗi phòng/khu vực có `qr_token` ngẫu nhiên duy nhất (không lộ số phòng trần trên URL; xoay được trong `QrStudio`).
2. Lễ tân **Check-in** phòng → tạo `room_stays` (`status = 'active'`) + sinh **mã PIN 4 số** (tùy chọn bật/tắt `require_room_pin` trong `hotel_settings`).
3. Khách quét QR → xem toàn bộ thông tin & thực đơn ngay. Khi gửi đơn hoặc vào từ Cổng QR Phòng (`Số phòng + PIN 4 số`), server xác thực đúng `stay_id` và cấp `guest_session_token` (SHA-256 hash lưu DB, gắn chặt `stay_id`).
4. Khách xem **Đơn của tôi** & **Công nợ ghi về phòng** theo đúng `stay_id` hiện tại (không lộ dữ liệu khách cũ).
5. Lễ tân **Check-out** → đóng `room_stays` (`status = 'checked_out'`) → toàn bộ `guest_session_token` và PIN cũ lập tức vô hiệu.

### D. Thanh toán & Vòng đời đơn yêu cầu
- **Phương thức thanh toán:** `free` (yêu cầu 0đ), `charge_to_room` (ghi vào hóa đơn phòng — mặc định cho dịch vụ có phí), `vietqr_sepay` (chuyển khoản VietQR tự động xác nhận qua SePay), `cash` (tiền mặt khi phục vụ).
- **Trạng thái đơn (`service_requests.status`):** `pending` → `accepted` → `in_progress` → `completed` | `cancelled`.
- **SLA & Cảnh báo chất lượng:** Mỗi đơn có `sla_due_at`; quá hạn đổi màu cảnh báo trên Live Board. Đánh giá sau hoàn tất ≤ 3 sao tự đẩy cảnh báo đỏ cho Quản lý (`hotel_owner`, `manager`).

---

## 5. Thiết kế Cơ sở dữ liệu MySQL (Multi-Tenant Schema Map)

Toàn bộ bảng dùng `InnoDB`, `utf8mb4_unicode_ci`, cột lưu JSON dùng `LONGTEXT` (tương thích MariaDB 10.1+ XAMPP và MySQL 8.0+), tiền tệ lưu nguyên VND (`BIGINT` tính bằng `Money` integer).

| Nhóm | Bảng | Cột định danh & liên kết cốt lõi |
| :--- | :--- | :--- |
| **Tenant** | `hotels` | `id`, `slug` (unique), `name`, `star_rating`, `plan_code` (`basic`/`booking`/`pro`/`enterprise`), `feature_flags` (JSON), `status` |
| | `hotel_settings` | `id`, `hotel_id`, `setting_key`, `setting_value` (JSON/encrypted: VietQR/SePay, PIN toggle, SLA minutes, Wi-Fi, breakfast hours) |
| **Auth** | `users` | `id`, `hotel_id` (NULL cho `super_admin`), `employee_code`, `username`, `email`, `password_hash`, `full_name`, `phone`, `role`, `department_code`, `shift`, `is_active` |
| | `auth_sessions` | `id`, `user_id`, `hotel_id`, `token_hash` (SHA-256), `expires_at` |
| | `role_permissions` | `id`, `hotel_id`, `role`, `permissions` (JSON) |
| **Room** | `hotel_zones` | `id`, `hotel_id`, `name_vi`, `name_en`, `floor_number`, `sort_order` |
| | `room_types` | `id`, `hotel_id`, `slug`, `name_vi`, `name_en`, `area_sqm`, `max_guests`, `bed_type_vi`, `bed_type_en`, `view_vi`, `view_en`, `base_price`, `amenities` (JSON), `images` (JSON), `description_vi`, `description_en` |
| | `hotel_rooms` | `id`, `hotel_id`, `zone_id`, `room_type_id` (nullable với khu chung), `room_number`, `location_type` (`room`/`common_area`), `qr_token` (unique), `housekeeping_status` (`clean`/`dirty`/`dnd`/`maintenance`), `is_active` |
| | `room_stays` | `id`, `hotel_id`, `room_id`, `reservation_id` (nullable), `guest_name`, `guest_phone`, `guest_count`, `pin_code`, `check_in_at`, `expected_check_out_at`, `check_out_at`, `status` (`active`/`checked_out`), `folio_total` |
| | `guest_sessions` | `id`, `hotel_id`, `stay_id`, `room_id`, `token_hash` (SHA-256), `expires_at` |
| **Booking** | `reservations` | `id`, `hotel_id`, `booking_code` (unique), `room_type_id`, `assigned_room_id` (nullable), `guest_name`, `guest_phone`, `guest_email`, `guests_count`, `check_in_date`, `check_out_date`, `nights`, `total_amount`, `deposit_amount`, `payment_status`, `status` (`pending`/`confirmed`/`checked_in`/`completed`/`cancelled`), `special_requests` |
| **Catalog** | `service_categories` | `id`, `hotel_id`, `slug`, `name_vi`, `name_en`, `icon`, `pricing_group` (`paid`/`free`), `default_department`, `sort_order`, `is_active` |
| | `services` | `id`, `hotel_id`, `category_id`, `slug`, `name_vi`, `name_en`, `short_desc_vi`, `short_desc_en`, `description_vi`, `description_en`, `image_url`, `service_type` (`product`/`booking`/`housekeeping`/`maintenance`), `department_code`, `price`, `is_free`, `requires_schedule`, `available_from`, `available_to`, `sla_minutes`, `is_featured`, `is_active` |
| | `service_options` | `id`, `hotel_id`, `service_id`, `name_vi`, `name_en`, `price_delta`, `is_active` |
| **Ops** | `service_requests` | `id`, `hotel_id`, `request_code` (unique), `room_id`, `stay_id`, `department_code`, `request_type`, `status`, `priority`, `scheduled_at`, `guest_note`, `staff_note`, `payment_method`, `payment_status`, `voucher_code`, `subtotal_amount`, `discount_amount`, `total_amount`, `sla_due_at`, `assigned_to`, `accepted_at`, `completed_at` |
| | `service_request_items` | `id`, `hotel_id`, `request_id`, `service_id`, `service_name_snapshot`, `option_snapshot`, `quantity`, `unit_price`, `line_total`, `note` |
| | `service_request_logs` | `id`, `hotel_id`, `request_id`, `actor_type` (`guest`/`staff`/`system`), `actor_id`, `from_status`, `to_status`, `note`, `created_at` |
| | `service_reviews` | `id`, `hotel_id`, `request_id`, `stay_id`, `room_id`, `rating` (1–5), `comment`, `is_low_alert`, `resolved_at`, `resolved_by` |
| **Finance** | `payments` | `id`, `hotel_id`, `reference_type` (`reservation`/`service_request`/`room_stay`), `reference_id`, `payment_code`, `amount`, `payment_method`, `payment_status`, `transfer_type`, `provider_tx_id`, `transaction_content`, `paid_at`, `created_by` |
| | `payment_webhook_events` | `id`, `hotel_id`, `provider_id` (unique), `payload` (JSON), `status`, `attempts`, `last_error`, `received_at`, `processed_at` |
| | `finance_requests` | `id`, `hotel_id`, `request_key` (unique), `request_hash`, `result` (JSON), `created_at` |
| | `finance_mutex` | `id` (PK = 1) |
| **CMS & Aux** | `hotel_contents` | `id`, `hotel_id`, `kind` (`site`/`hero_slide`/`compendium`/`gallery`/`policy`/`contact_inquiry`), `slug`, `title_vi`, `title_en`, `status`, `sort_order`, `data` (JSON), `version` |
| | `vouchers` | `id`, `hotel_id`, `code`, `title_vi`, `title_en`, `discount_type` (`percent`/`fixed`), `discount_value`, `min_order_amount`, `max_discount`, `usage_limit`, `used_count`, `applies_to` (`all`/`service`/`reservation`), `starts_at`, `ends_at`, `is_active` |
| | `notifications_queue` | `id`, `hotel_id`, `queue`, `payload` (JSON), `attempts`, `available_at`, `created_at` |
| | `notification_deliveries` | `id`, `hotel_id`, `event`, `channel`, `recipient`, `status`, `error_message`, `sent_at` |

---

## 6. Hệ thống Giao diện & Routing (Locked Design Systems)

### A. `frontend-admin` (Đồng bộ 100% bộ UI quản trị ViPho — Ant Design 6 + Tailwind CSS)
- **Theme & Tokens (Giữ nguyên bộ ViPho, KHÔNG đổi sang màu khác):**
  - `colorPrimary`: `#4f46e5` (Light) / `#818cf8` (Dark), `colorSuccess`: `#10b981`/`#34d399`, `colorWarning`: `#f59e0b`/`#fbbf24`, `colorError`: `#ef4444`/`#f87171`.
  - Light mode: nền `#f8fafc`, container/card `#ffffff`, header bảng `#f8fafc`, viền `#e2e8f0`, chữ `#1e293b` / `#64748b`.
  - Dark mode: nền `#090d16`, container/card `#141d2e`, elevated `#1a2438`, header bảng & input `#0d131f`, viền `#222f42` / `#2e3d54`, chữ `#f8fafc` / `#cbd5e1`.
  - Font: `'Be Vietnam Pro', 'Plus Jakarta Sans', sans-serif`, `fontSize: 13`, `borderRadius: 8` (`Table` wrapper bo `12px`), locale `antd/locale/vi_VN`.
- **Chuẩn UI Bảng, Phân trang, Tab, Filter, Tìm kiếm (Bắt buộc áp dụng đồng nhất mọi trang danh sách):**
  - Bố cục trang chuẩn: Page Header (tiêu đề + nút tạo mới bên phải) → Hàng thẻ KPI (`Row`/`Col`/`Card`/`Statistic`) → `Tabs` (khi phân nhóm bộ phận/chế độ) → Thanh Filter Toolbar (`Input` tìm kiếm kèm icon `Search` + `allowClear`, `Select` lọc trạng thái/bộ phận/danh mục, `DatePicker` lọc ngày, bên phải luôn đặt cụm **`TableCustomizer`**).
  - Bắt buộc tái sử dụng **`useTableSettings` + `TableCustomizer`** (`src/components/common/TableSettings.tsx`, đổi prefix lưu `hotelix_table_`): cho phép chỉnh mật độ bảng (`large`/`middle`/`small`), ẩn/hiện cột hiển thị (Popover Checkbox + Đặt lại) và nút Làm mới (`RotateCcw`).
  - **Phân trang chuẩn Ant Design 6:** `current`, `pageSize` (mặc định `15`), `total`, `showSizeChanger: true`, `pageSizeOptions: ['10', '15', '20', '50']`, `showTotal` tiếng Việt (`"{from}-{to} / {total} mục"`), `scroll={{ x: 'max-content' }}`.
  - Chi tiết & thao tác: `Tag` trạng thái kèm icon `lucide-react` (`w-3.5 h-3.5`), xem chi tiết bằng `Modal`/`Drawer` + `Descriptions bordered`, xác nhận hành động nguy hiểm bằng `Popconfirm`, thông báo qua `ToastContext`.
  - Khung chung: `AdminLayout` (Sidebar phân nhóm có RBAC động + Mobile Drawer + Topbar `ThemeToggle` Sáng/Tối + Hồ sơ).
- **Màn hình & Routes (`HashRouter`):**
  - `/login` → `LoginPage`
  - `/` → `DashboardPage`
  - `/operations` → `OperationsPage` (Live Queue theo 4 bộ phận, âm thanh báo đơn mới, SLA badge)
  - `/reservations` → `ReservationsPage` (Đơn đặt phòng trực tuyến, duyệt cọc, chuyển Check-in)
  - `/rooms` → `RoomsPage` (Sơ đồ 20 phòng 4 tầng, Check-in/Check-out, cấp mã PIN, công nợ phòng)
  - `/services` → `ServicesPage` (Quản lý danh mục & dịch vụ song ngữ, khung giờ, giá, bộ phận)
  - `/qr-studio` → `QrStudioPage` (Tạo/xoay QR phòng & khu vực chung, xem trước & in standee hàng loạt)
  - `/finance` → `FinancePage` (Thanh toán VietQR/Tiền mặt/Charge-to-Room, xuất báo cáo)
  - `/vouchers` → `VouchersPage` (Ưu đãi & Voucher nội khu)
  - `/content` → `ContentPage` (CMS ảnh Hero slideshow, cẩm nang số, thông tin khách sạn)
  - `/staff` → `StaffPage` (Nhân sự theo vai trò + 4 bộ phận + Ma trận RBAC)
  - `/settings` → `SettingsPage` (Ngân hàng VietQR/SePay, công tắc PIN phòng, thông tin khách sạn)
  - `/settings/notifications` → `NotificationSettingsPage`
  - `/profile` → `ProfilePage`

### B. `frontend-client` (Hotelix Đà Lạt — `Hotelix-Pro Modern European Hospitality` từ Stitch)
- **Design Tokens (Light & Dark Mode — CSS Custom Properties + Tailwind `darkMode: 'class'`, lưu `hotelix-client-theme`):**
  - **Light mode (Warm Ivory + Da Lat Pine + Sofitel Champagne Gold):**
    - `primary`: `#1B3B32` · `primary-hover`: `#16362D` · `primary-tint`: `#EBF2EE` · `primary-ink`: `#1B3B32`
    - `accent`: `#DFC078` · `accent-light`: `#E8CE8E` · `accent-deep`: `#C9A456` · `accent-ink`: `#7A5C22` · `accent-soft`: `#FBF7EC` · `on-accent`: `#152E27`
    - `surface`: `#F8F6F2` · `surface-card`: `#FFFFFF` · `surface-warm`: `#F2F0EC` · `border-hairline`: `#E6E1D8` · `on-surface`: `#1C2421` · `on-surface-muted`: `#5A6560`
  - **Dark mode (Da Lat Pine Night + Champagne Gold):**
    - `primary`: `#1D4D3F` · `primary-hover`: `#255F4E` · `primary-tint`: `#1A352D` · `primary-ink`: `#9AD6BE` · `primary-border`: `#6DB89C`
    - `accent`: `#DFC078` · `accent-light`: `#EDD79E` · `accent-deep`: `#D4B265` · `accent-ink`: `#E6CA87` · `accent-soft`: `#2B2517` · `on-accent`: `#132520`
    - `surface`: `#0D1613` · `surface-card`: `#14211D` · `surface-warm`: `#1B2B26` · `border-hairline`: `#2A3F38` · `on-surface`: `#F3EFE7` · `on-surface-muted`: `#A4B2AB`
  - Fonts: `Playfair Display` (display/headline) + `Be Vietnam Pro` (title/body/label, `tabular-nums` cho giá VND).
  - Icons: `lucide-react`.
  - Song ngữ & Đa ngôn ngữ mở rộng (`i18next` + `react-i18next`): kiến trúc registry `src/i18n/registry.ts` hỗ trợ `vi`, `en` sẵn sàng mở rộng `ja` (Nhật), `fr` (Pháp), `zh` (Trung) chỉ bằng thêm file từ điển `src/i18n/locales/<code >.ts` và bật cờ `enabled: true`; dữ liệu động từ DB dùng helper `pickLocalized(record, field, lang)` (`src/i18n/localize.ts`).
- **Nguyên tắc nội dung:** 100% góc nhìn **khách sạn thật Hotelix Đà Lạt** — không chứa nội dung bán phần mềm SaaS, không ghi bảng giá gói phần mềm hay giải thích thừa.
- **Màn hình & Routes (`HashRouter`):**
  - `/` → `HomePage` (Hero auto-slider phòng & cảnh quan Đà Lạt, 4 hạng phòng, Ẩm thực mẫu, Dịch vụ & Tiện ích, Banner truy cập QR Phòng)
  - `/booking` → `BookingPage` (Đặt phòng trực tuyến & Chọn hạng phòng)
  - `/booking/payment/:code` → `BookingPaymentPage` (Thanh toán cọc VietQR & xác nhận)
  - `/rooms/:slug` → `RoomDetailPage` (Chi tiết phòng & Tiện ích)
  - `/dining` → `DiningPage` (Ẩm thực & Thực đơn tại phòng)
  - `/services` → `ServicesPage` (Dịch vụ & Tiện ích lưu trú)
  - `/contact` → `ContactPage` (Liên hệ & bản đồ Đà Lạt)
  - `/qr` → `QrAccessPage` (Cổng Dịch vụ QR Phòng: Tab Khách đang lưu trú nhập Số phòng + PIN 4 số / Tab Tra cứu đặt phòng + Xem thử Phòng 305)
  - `/h/:hotelSlug/q/:qrToken` → `GuestQrAppPage` (Ứng dụng Dịch vụ QR Trong Phòng Mobile-first: 4 tab `Trang chủ` / `Dịch vụ` / `Đơn của tôi` / `Cẩm nang` + `ServiceCartDrawer` + `AiChatWidget`)

---

## 7. Chuẩn API Endpoints (`/api/v1/`)

- **Public Website (`hotelSlug` mặc định `hotelix`):**
  - `GET /api/v1/public/hotel/:slug` (bootstrap thông tin khách sạn, hero slides, cẩm nang, hạng phòng, món ăn nổi bật, tiện ích)
  - `GET /api/v1/public/rooms` · `GET /api/v1/public/rooms/:slug`
  - `POST /api/v1/public/reservations/availability` · `POST /api/v1/public/reservations` · `GET /api/v1/public/reservations/lookup`
  - `GET /api/v1/public/services` · `POST /api/v1/public/contact` · `POST /api/v1/public/chat/ask`
- **Guest QR Portal (Khách trong phòng):**
  - `GET /api/v1/guest/qr/:qrToken` (giải mã QR phòng/khu vực, trả về trạng thái phòng + dịch vụ + cẩm nang)
  - `POST /api/v1/guest/verify-pin` (xác thực `room_number` + `pin_code` hoặc `qr_token` + `pin_code` → cấp `guest_session_token`)
  - `POST /api/v1/guest/requests` (tạo yêu cầu dịch vụ/tiện ích, áp voucher, sinh VietQR nếu chọn chuyển khoản)
  - `GET /api/v1/guest/requests` · `GET /api/v1/guest/requests/:code` (theo dõi đơn & tổng công nợ phòng của `stay_id`)
  - `POST /api/v1/guest/requests/:code/review` (đánh giá 1–5 sao)
- **Payment Webhook:**
  - `POST /api/v1/payment/sepay-webhook`
- **Admin & Operations (`Authorization: Bearer <token>`, filter `adminauth`):**
  - `/api/v1/auth/*` (login, logout, me, profile, change-password)
  - `/api/v1/admin/dashboard/summary`
  - `/api/v1/admin/requests/*` (live queue lọc theo bộ phận, nhận đơn, đổi trạng thái, hủy, xác nhận thanh toán)
  - `/api/v1/admin/reservations/*` (danh sách, duyệt, gán phòng, chuyển Check-in)
  - `/api/v1/admin/rooms/*` & `/api/v1/admin/stays/*` (sơ đồ 20 phòng, Check-in sinh PIN, xem Folio công nợ, Check-out)
  - `/api/v1/admin/services/*` & `/api/v1/admin/service-categories/*`
  - `/api/v1/admin/qr/*` (danh sách QR, xoay token, dữ liệu in hàng loạt)
  - `/api/v1/admin/finance/*` (giao dịch, thu tiền, chốt hóa đơn, báo cáo)
  - `/api/v1/admin/vouchers/*`
  - `/api/v1/admin/content/*` (CMS + upload)
  - `/api/v1/admin/staff/*` (CRUD nhân sự + RBAC matrix)
  - `/api/v1/admin/settings/*` & `/api/v1/admin/notification-settings/*`
