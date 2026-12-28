# Hotelix-Pro — Hệ Thống Quản Trị Vận Hành Khách Sạn & Dịch Vụ QR Phòng

<p align="center">
  <strong>Nền tảng Website Đặt Phòng Trực Tuyến · Cổng Dịch Vụ QR Tại Phòng · Hệ Thống Quản Trị Vận Hành Đa Bộ Phận</strong><br />
  <sub>Kiến trúc Multi-Tenant SaaS-Ready · Triển khai chuẩn mẫu: <strong>Hotelix Đà Lạt (3★ European Boutique Hotel)</strong></sub>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/PHP-8.2%2B-777BB4?style=flat-square&logo=php&logoColor=white" alt="PHP 8.2+" />
  <img src="https://img.shields.io/badge/CodeIgniter-4.7-EF4223?style=flat-square&logo=codeigniter&logoColor=white" alt="CodeIgniter 4.7" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=111827" alt="React 18" />
  <img src="https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.6" />
  <img src="https://img.shields.io/badge/Ant%20Design-6-1677FF?style=flat-square&logo=antdesign&logoColor=white" alt="Ant Design 6" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/MySQL%20%2F%20MariaDB-InnoDB-4479A1?style=flat-square&logo=mysql&logoColor=white" alt="MySQL / MariaDB" />
</p>

---

## Tổng quan

**Hotelix-Pro** là giải pháp phần mềm thương mại trọn gói dành cho khách sạn Boutique và khách sạn 3–4 sao, kết nối liền mạch trải nghiệm của khách hàng từ lúc đặt phòng trực tuyến, quét mã QR gọi dịch vụ ngay trong phòng, cho tới quy trình điều phối nội bộ, đối soát tài chính VietQR/SePay và quyết toán trả phòng.

Toàn bộ dữ liệu nghiệp vụ được cô lập chặt chẽ theo từng khách sạn (`hotel_id`), sẵn sàng mở rộng mô hình SaaS đa khách sạn trên cùng một nền tảng.

---

## Tính năng nổi bật

### 1. Website Khách Sạn & Đặt Phòng Trực Tuyến (`frontend-client`)
- **Trang chủ & giới thiệu không gian**: trình diễn ảnh phòng, ẩm thực đặc trưng, tiện ích lưu trú và thông tin khách sạn đồng bộ trực tiếp từ CMS.
- **Đặt phòng trực tuyến & cọc VietQR**: kiểm tra phòng trống theo ngày, áp mã ưu đãi, đặt kèm dịch vụ trước khi đến và sinh mã VietQR động theo cấu hình ngân hàng của khách sạn.
- **Đa ngôn ngữ (`i18next`) & Chế độ Sáng/Tối**: hỗ trợ sẵn Tiếng Việt / Tiếng Anh với kiến trúc registry mở rộng nhanh cho Tiếng Nhật, Pháp, Trung; chuyển đổi giao diện Sáng / Tối mượt mà.
- **Trợ lý Concierge AI**: tích hợp Google Gemini (`gemini-2.5-flash`) tư vấn phòng, thực đơn và tiện ích từ dữ liệu thực tế trong cơ sở dữ liệu.
- **Liên hệ & bản đồ**: tích hợp bản đồ chỉ đường Google Maps và hộp thư liên hệ đẩy trực tiếp về trang quản trị Lễ tân.

### 2. Cổng Dịch Vụ QR Tại Phòng (Không cần cài app · Không cần tài khoản)
- **Mở khóa an toàn theo phiên lưu trú**: khách quét thẻ QR đặt trong phòng (hoặc nhập **Số phòng + mã PIN 4 số** do lễ tân cấp lúc Check-in) để sử dụng dịch vụ mà không cần đăng ký tài khoản.
- **8 nhóm dịch vụ nội khu đầy đủ**:
  - **4 nhóm có phí**: Ẩm thực tại phòng (F&B), Giặt ủi nhanh, Xe đưa đón & Thuê xe máy, Spa & Tour Đà Lạt (hỗ trợ chọn khung giờ hẹn).
  - **4 nhóm miễn phí (0đ)**: Dọn phòng / Không làm phiền (DND), Bổ sung đồ dùng phòng, Mượn vật dụng, Báo sự cố kỹ thuật.
- **Thanh toán linh hoạt & theo dõi trực tiếp**: hỗ trợ ghi sổ về phòng, thanh toán chuyển khoản VietQR tự động đối soát hoặc tiền mặt; theo dõi trạng thái xử lý theo thời gian thực và đánh giá chất lượng 1–5 sao.
- **Bảo mật phiên tuyệt đối**: khi Lễ tân hoàn tất Check-out, mã PIN và phiên QR của khách cũ lập tức bị vô hiệu hóa, không lộ dữ liệu cho khách lưu trú kế tiếp.

### 3. Hệ Thống Quản Trị Vận Hành (`frontend-admin`)
11 phân hệ tập trung với giao diện chuẩn quản trị hiện đại (Ant Design 6 + Tailwind CSS, hỗ trợ Light/Dark Mode):

| Phân hệ | Nghiệp vụ chính |
| :--- | :--- |
| **Tổng Quan** | KPI công suất phòng, yêu cầu QR đang mở, tách bạch doanh thu Tiền thuê phòng & Dịch vụ QR đồng bộ theo bộ lọc Ngày / Tuần / Tháng / Năm. |
| **Điều Phối Yêu Cầu** | Hàng đợi thời gian thực tự động phân tuyến cho 4 bộ phận (**Lễ tân · Buồng phòng · Nhà hàng/Bếp · Kỹ thuật**), đếm ngược SLA và chuông báo đơn mới. |
| **Đặt Phòng** | Quản lý đơn đặt phòng trực tuyến, đối soát cọc VietQR/SePay, gán phòng vật lý và chuyển thẳng sang Check-in. |
| **Phòng & Lưu Trú** | Sơ đồ 20 phòng theo tầng/khu vực, Check-in sinh PIN 4 số, cập nhật trạng thái buồng phòng, xem bảng kê công nợ & Check-out kèm in bảng kê. |
| **Dịch Vụ Nội Khu** | Quản lý danh mục, hình ảnh món ăn/dịch vụ, đơn giá, khung giờ phục vụ, SLA cam kết và gắn cờ nổi bật trang chủ. |
| **QR Studio** | Tạo và xoay mã QR bảo mật cho từng phòng/khu vực chung, xem trước và in thẻ Standee từng phòng hoặc hàng loạt dạng vector SVG. |
| **Tài Chính & Sổ Quỹ** | Sổ thu đồng bộ 2 chiều với Đặt phòng & Check-out, tách nguồn thu (Thuê phòng / Dịch vụ QR) và kênh thanh toán (Tiền mặt / VietQR / POS), in phiếu thu A5, xuất CSV đầy đủ. |
| **Ưu Đãi & Voucher** | Tạo mã giảm giá theo phần trăm hoặc số tiền cố định áp dụng cho đặt phòng và dịch vụ QR tại phòng. |
| **Nội Dung Website (CMS)** | Quản trị hạng phòng & album ảnh, nội dung trang chủ song ngữ, ảnh Hero Slideshow, Cẩm nang số QR và Hộp thư liên hệ. |
| **Nhân Sự & Phân Quyền** | Cấp nhiều vai trò linh hoạt cho từng nhân sự trực tiếp trên bảng và cấu hình Ma trận phân quyền theo từng phân hệ. |
| **Cài Đặt Khách Sạn** | Cấu hình thông tin thương hiệu, Wi-Fi, giờ nhận/trả phòng, tỷ lệ đặt cọc, tài khoản nhận tiền VietQR/SePay, công tắc bảo mật PIN và nhật ký thông báo. |

---

## Công nghệ sử dụng

| Lớp | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| **Backend API** | PHP `^8.2`, CodeIgniter `^4.7` | RESTful API chuẩn Modular Monolith (14 module độc lập) |
| **Database** | MySQL 8.0+ / MariaDB 10.1+ (`InnoDB`, `utf8mb4`) | Lưu trữ dữ liệu đa khách sạn, giao dịch ACID, tiền tệ integer VND |
| **Realtime & Queue** | Pusher / Soketi (`pusher-php-server`), Redis (`predis`) | Đẩy cập nhật đơn hàng tức thì (có fallback polling an toàn) |
| **Frontend Client** | React 18, TypeScript, Tailwind CSS, `i18next`, Vite 5 | Website đặt phòng & Cổng dịch vụ QR Mobile-first |
| **Frontend Admin** | React 18, TypeScript, Ant Design 6, Tailwind CSS, Vite 5 | Bảng điều khiển quản trị vận hành khách sạn |
| **Tích hợp** | SePay VietQR, Cloudflare R2, Google Gemini API | Thanh toán tự động, lưu trữ ảnh (fallback cục bộ), Concierge AI |

---

## Kiến trúc & Cấu trúc thư mục

Backend được tổ chức theo mô hình **Modular Monolith** với **14 module độc lập** tự động nạp route:

```text
Hotelix-Pro/
├── app/
│   ├── Config/                     # Cấu hình CodeIgniter 4 & nạp route tự động từ Modules
│   ├── Controllers/                # BaseController & Home (điều hướng sang public/client/)
│   ├── Core/                       # BaseController, BaseModel, BaseService, ResponseTrait
│   ├── Filters/                    # AdminAuth (Bearer SHA-256 + RBAC), RateLimiter (Token Bucket)
│   ├── Helpers/                    # Format & Storage helpers
│   ├── Libraries/                  # SepayVerifier, VietQrHelper, WebSocketBroadcaster
│   ├── Services/                   # R2Service (Cloudflare R2 + fallback public/uploads/)
│   └── Modules/                    # 14 Module nghiệp vụ độc lập
│       ├── AiChat/                 # Trợ lý Concierge AI song ngữ
│       ├── Auth/                   # Đăng nhập, phiên Bearer SHA-256, nhân sự & ma trận phân quyền
│       ├── Content/                # CMS website, cẩm nang số, hộp thư liên hệ & upload ảnh
│       ├── Finance/                # Sổ quỹ, báo cáo doanh thu, chi tiết & in phiếu thu
│       ├── GuestPortal/            # Cổng QR phòng, xác thực PIN 4 số, đơn & đánh giá của khách
│       ├── Notification/           # NotificationHub (WebSocket, Email, Zalo Queue & Delivery logs)
│       ├── PaymentSepay/           # VietQR động & Webhook đối soát SePay tự động
│       ├── QrStudio/               # Sinh/xoay qr_token & dữ liệu in standee
│       ├── Reservation/            # Kiểm tra phòng trống, đặt phòng trực tuyến, duyệt & gán phòng
│       ├── Room/                   # Tầng/khu vực, hạng phòng, 20 phòng, room_stays & Check-in/out
│       ├── ServiceCatalog/         # Danh mục & dịch vụ nội khu song ngữ VI/EN
│       ├── ServiceRequest/         # Lõi đơn yêu cầu QR, auto-routing 4 bộ phận & SLA
│       ├── Tenant/                 # Quản lý khách sạn, cài đặt vận hành & feature flags
│       └── Voucher/                # Quản lý mã ưu đãi & kiểm tra điều kiện áp dụng
├── frontend-admin/                 # SPA Quản trị (build xuất ra public/admin/)
├── frontend-client/                # SPA Khách hàng & QR Phòng (build xuất ra public/client/)
├── public/
│   ├── admin/                      # Bundle production của frontend-admin
│   ├── client/                     # Bundle production của frontend-client
│   └── uploads/                    # Lưu trữ ảnh tải lên khi chạy local
├── writable/                       # Cache, logs & session của CodeIgniter 4
├── .env.example                    # Mẫu biến môi trường
├── CLAUDE.md                       # Tài liệu kiến trúc & quy ước kỹ thuật chi tiết
├── composer.json
└── spark
```

---

## Hướng dẫn cài đặt & chạy cục bộ

### Yêu cầu môi trường
- **PHP** `>= 8.2` (bật các extension: `intl`, `mbstring`, `mysqli`, `json`, `curl`, `openssl`)
- **Composer** `>= 2.x`
- **MySQL** `>= 8.0` hoặc **MariaDB** `>= 10.1`
- **Node.js** `>= 20.x` & `npm` *(chỉ cần thiết khi phát triển hoặc build lại frontend; môi trường hosting production PHP không cần Node.js)*

### Bước 1: Clone dự án & cài đặt phụ thuộc

```bash
git clone <repository-url>
cd Hotelix-Pro

# Cài đặt thư viện PHP
composer install

# Cài đặt thư viện Frontend (nếu cần chạy dev hoặc build lại)
cd frontend-client && npm install
cd ../frontend-admin && npm install
cd ..
```

### Bước 2: Cấu hình môi trường & Cơ sở dữ liệu

1. Sao chép file mẫu `.env.example` thành `.env`:
   ```bash
   cp .env.example .env
   ```
2. Cập nhật thông tin kết nối MySQL/MariaDB và các dịch vụ tích hợp trong `.env`.
3. Tạo cơ sở dữ liệu `hotelix_pro` (`utf8mb4_unicode_ci`) và nạp schema/dữ liệu khởi tạo cục bộ *(lưu ý: các file `.sql`, migration và `.env` được loại trừ khỏi Git theo `.gitignore` để đảm bảo an toàn bảo mật)*.

### Bước 3: Khởi chạy hệ thống

**Chạy Backend API (PHP 8.2):**
```bash
php spark serve --host 127.0.0.1 --port 8084
```

**Truy cập bản production đã build sẵn:**
- Website khách hàng: `http://127.0.0.1:8084/client/`
- Cổng dịch vụ QR phòng: `http://127.0.0.1:8084/client/#/qr`
- Trang quản trị Admin: `http://127.0.0.1:8084/admin/`

**Chạy chế độ phát triển Hot-Reload (tùy chọn):**
```bash
# Terminal 1 — Frontend Client (port 5173, tự proxy /api sang 8084)
cd frontend-client && npm run dev

# Terminal 2 — Frontend Admin (port 5174, tự proxy /api sang 8084)
cd frontend-admin && npm run dev
```

**Build Production cho cả hai SPA:**
```bash
cd frontend-client && npm run build
cd ../frontend-admin && npm run build
```

---

## Cấu hình biến môi trường (`.env`)

| Nhóm | Biến tiêu biểu | Mô tả |
| :--- | :--- | :--- |
| **Ứng dụng** | `CI_ENVIRONMENT`, `app.baseURL`, `app.encryptionKey` | Môi trường chạy, URL gốc và khóa mã hóa hệ thống |
| **Cơ sở dữ liệu** | `database.default.hostname`, `database`, `username`, `password`, `port` | Kết nối MySQL / MariaDB (`utf8mb4`) |
| **Lưu trữ ảnh** | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` | Cloudflare R2 (để trống sẽ tự lưu cục bộ tại `public/uploads/`) |
| **VietQR / SePay** | `SEPAY_ENABLED`, `SEPAY_API_KEY`, `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NO`, `SEPAY_ACCOUNT_NAME`, `SEPAY_PREFIX` | Sinh mã VietQR động và xác thực webhook chuyển khoản tự động |
| **Realtime** | `PUSHER_APP_ID`, `PUSHER_APP_KEY`, `PUSHER_APP_SECRET`, `PUSHER_HOST`, `PUSHER_PORT` | WebSocket Pusher/Soketi (tự fallback polling nếu chưa kích hoạt) |
| **Thông báo** | `EMAIL_DRIVER`, `EMAIL_FROM_EMAIL`, `ZALO_ENABLED`, `ZALO_OA_ID` | Cấu hình gửi email xác nhận đặt phòng và kênh Zalo OA |
| **Trợ lý AI** | `GEMINI_API_KEY`, `GEMINI_MODEL` | Khóa API Google Gemini (`gemini-2.5-flash`) cho Concierge AI |

---

## Phân quyền & Bộ phận vận hành

Hệ thống cho phép gán **một hoặc nhiều vai trò** cho mỗi tài khoản nhân sự và tùy chỉnh quyền chi tiết trên Ma trận phân quyền:

| Vai trò | Phạm vi vận hành mặc định |
| :--- | :--- |
| **Chủ khách sạn** (`hotel_owner`) | Toàn quyền vận hành, tài chính, cài đặt hệ thống và phân quyền quản lý |
| **Quản lý** (`manager`) | Điều hành toàn bộ nghiệp vụ khách sạn, nhân sự bộ phận, báo cáo và CMS |
| **Lễ tân** (`front_desk`) | Đặt phòng, Check-in/Check-out, cấp PIN QR, điều phối đơn và thu tiền tại quầy |
| **Buồng phòng** (`housekeeping`) | Tiếp nhận yêu cầu dọn phòng, DND, đồ dùng phòng, giặt ủi và cập nhật trạng thái phòng |
| **Nhà hàng / Bếp** (`fnb`) | Tiếp nhận, chế biến và hoàn tất đơn đồ ăn & thức uống gọi từ QR phòng |
| **Kỹ thuật** (`maintenance`) | Tiếp nhận và xử lý báo cáo sự cố thiết bị, điện nước, Wi-Fi và bảo trì phòng |
| **Kế toán** (`accounting`) | Theo dõi Tổng quan doanh thu, Đặt phòng, Phòng lưu trú và Tài chính / Sổ quỹ |

---

## Tài liệu kỹ thuật & Quy ước mã nguồn

Chi tiết đầy đủ về thiết kế cơ sở dữ liệu, chuẩn phản hồi API `/api/v1/*`, hệ thống Design Tokens và quy tắc phát triển module được quy định tại [CLAUDE.md](./CLAUDE.md).

---

## Bản quyền

Dự án thuộc sở hữu và phát triển bởi **DevnMarket** (`devnmarketvn@gmail.com`). Phân phối theo giấy phép `proprietary`.
