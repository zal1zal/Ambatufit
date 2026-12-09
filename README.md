# AmbatuFit

Platform kesehatan personal berbantuan AI dengan arsitektur microservice (**Core API di STB** + **Off-STB Integration & AI Service** + **Aplikasi Mobile Expo React Native**).

---

## Arsitektur Sistem & Alur Request

### 1. Alur Request End-to-End (STB)
```text
Aplikasi Mobile (Expo) / Aplikasi Mitra
   ↓ HTTPS (https://ambatufit.stei.fun/api/v1/...)
Cloudflare Tunnel (cloudflared)
   ↓ http://localhost:80
Nginx Gateway (backend/nginx.conf — rate limit 15r/s, burst=20, HTTP 429 JSON, security headers)
   ↓ http://core-service:8000
AmbatuFit Core API (FastAPI — validasi JWT Bearer / X-API-Key, domain service & safety gate)
   ↓ SQLAlchemy
SQLite Persistent Volume (/data/ambatufit.db)
```

### 2. Batas Sumber Daya STB (`backend/docker-compose.yml`)
- `core-service`: `mem_limit: 256m`, `cpus: 0.50`, `restart: unless-stopped`, `healthcheck` ke `/health`.
- `integration-service`: `mem_limit: 96m`, `cpus: 0.20`, `restart: unless-stopped`, `healthcheck` ke `/health` (diekspos lewat Nginx di `/api/integration/v1/*`, dapat juga dijalankan terpisah di luar STB).
- `gateway` (`nginx:1.28-alpine`): `mem_limit: 64m`, `cpus: 0.15`, `restart: unless-stopped`.
- `tunnel` (`cloudflared`, opsional `--profile tunnel`): `mem_limit: 96m`, `cpus: 0.15`, `restart: unless-stopped`.
- `tunnel-origin` (`nginx:1.28-alpine`, `compose.tunnel-origin.yml`): `mem_limit: 32m`, `cpus: 0.10`, `restart: unless-stopped`.
- **Dokumentasi API Lengkap & Contoh JSON:** lihat [backend/API.md](backend/API.md) atau Swagger UI di `https://ambatufit.stei.fun/api/docs`.

### 3. Bounded Context & Integrasi Lintas Kelompok (≥2 Mitra)
- **Bounded Context Internal** (`backend/app/contexts/`):
  - `personal_health_intelligence` (**Core Subdomain**): penilaian gejala & *deterministic red-flag safety gate*, rencana kesehatan personal (BMR/TDEE, jadwal anti-konflik, pemulihan), keamanan obat OTC & cek barcode/NIE BPOM, dan pemantauan harian *closed-loop*.
  - `consultation_booking` (**Supporting Subdomain**): direktori dokter/ahli gizi, slot, pemesanan konsultasi, dan ringkasan pra-konsultasi berbasis *consent*.
  - `identity_access` (**Generic Subdomain**): autentikasi JWT (`user`/`professional`), token revocation, dan manajemen API key mitra (`X-API-Key`).
- **Pola Relasi Integrasi**:
  - **Anti-Corruption Layer (ACL)** di `backend/integration/adapters/`:
    - **AmbatuNourish** (`https://stb.stei.fun/api/v1/products`, auto-login Bearer token via akun integrasi): dipakai nyata di pencarian nutrisi, peringatan alergi profil, dan rekomendasi menu pada Rencana Personal.
    - **AmbatuMove** (`https://nizdri.stei.fun/api/v1/gyms`, filter kota/alamat & koordinat GPS): dipakai nyata di direktori & peta interaktif (`GymMapCard` dengan tile Esri/OpenStreetMap) serta rekomendasi gym aman pada Rencana Personal.
  - **Customer–Supplier / Published Language** di `/api/v1/partner/*`: menyediakan direktori profesional, slot, booking konsultasi, rekomendasi aktivitas ber-*safety gate*, dan *injury check* untuk AmbatuNourish & AmbatuMove.
- **Ketahanan Gangguan (*Resilience*)**:
  - Timeout ketat (`INTEGRATION_TIMEOUT_SECONDS=12` di adapter, `8000ms` di `ApiService.js`).
  - **Cache data terakhir (*last-known-good cache*, TTL 15 menit)** di `AmbatuNoutrishAdapter` dan `AmbatuMoveAdapter`: bila API mitra tiba-tiba down/timeout saat demo, layanan tetap menyajikan data valid terakhir tanpa *crash*; bila belum ada cache (*cold start*), sistem mengembalikan `provider_status: "unavailable"` secara jujur + pesan jelas di UI (`ServiceStatusNotice`) tanpa mengarang data palsu.
  - Pencabutan API key per kelompok cukup menghapus entri kelompok terkait dari `PARTNER_API_KEYS` di `.env` lalu restart `core-service` tanpa memengaruhi kelompok lain (permintaan dari key yang dicabut otomatis mendapat `401 Unauthorized`).

---

## API yang Dapat Diberikan ke Kelompok Lain

Berikut adalah daftar endpoint yang tersedia pada **AmbatuFit Core API** (`/api/v1`) untuk dikonsumsi oleh kelompok/aplikasi partner (**AmbatuNourish** dan **AmbatuMove**).

### 1. Partner API (Server-to-Server, Direkomendasikan untuk Kelompok Lain)

Endpoint khusus integrasi lintas kelompok yang diautentikasi menggunakan header `X-API-Key`.

- **Autentikasi**: Header `X-API-Key: <partner_api_key>`
  - Dikonfigurasi pada server melalui environment variable `PARTNER_API_KEYS` (format: `"provider_id:api_key,provider_id2:api_key2"`).
  - Nilai default development di `backend/app/config.py`: `ambatunoutrish:noutrish-sec-key-123,ambatumove:move-sec-key-456` *(ganti pada environment production)*.
- **Routing Gateway STB & Cloudflare Tunnel**:
  - `https://ambatufit.stei.fun/api/*` diteruskan ke `http://localhost:80` (Nginx gateway `backend/nginx.conf`, rate limit `15r/s`, `burst=20`, mengembalikan HTTP `429` JSON saat melebihi kuota).
  - `https://ambatufit.stei.fun` (root) mengarah ke `https://localhost:1122` (aaPanel).
  - Endpoint health & dokumentasi yang dapat diakses via prefix `/api`: `/api/health`, `/api/v1/health`, `/api/docs`, `/api/redoc`, dan `/api/openapi.json` (selain `/health`, `/docs`, `/redoc`, `/openapi.json` pada akses lokal/langsung).

| Method | Endpoint | Deskripsi | Query / Request Body | Response (`200` / `201`) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/partner/nutrition-plan` | Mengambil Nutrition/Personalized Plan aktif, target gizi, alergi, `safety_level`, dan rekomendasi ahli gizi (tanpa login user). | Query opsional: `email`, `user_id` | `200 OK`: `plan_id`, `status`, `safety_level`, `targets`, `allergies`, `recommended_professionals` |
| `GET` | `/api/v1/partner/professionals` | Mengambil daftar tenaga profesional aktif (`doctor` / `dietitian`, 4 dokter & 2 ahli gizi). | Query opsional: `specialty=doctor\|dietitian` | `PaginatedResponse[ProfessionalDTO]` (`items`, `total`) |
| `GET` | `/api/v1/partner/professionals/{id}/slots` | Mengambil daftar slot jadwal konsultasi milik profesional tertentu. | Path param: `id` (ID profesional) | `PaginatedResponse[SlotDTO]` (`items`, `total`) |
| `POST` | `/api/v1/partner/bookings` | Membuat pemesanan konsultasi atas nama pengguna dari aplikasi partner. | JSON: `{"external_user_ref": "...", "professional_id": "...", "slot_id": "..."}` | `201 Created`: `PartnerBookingResponse` (`id`, `external_user_ref`, `professional_id`, `slot_id`, `status`, `created_at`, `professional_name`, `starts_at`, `ends_at`) |
| `GET` | `/api/v1/partner/bookings` | Melihat riwayat booking konsultasi milik partner yang sedang diautentikasi. | Query opsional: `external_user_ref` | `PaginatedResponse[PartnerBookingResponse]` (`items`, `total`) |
| `GET` | `/api/v1/partner/recommendations/physical-activity` | Rekomendasi aktivitas fisik dengan safety gate otomatis jika ada keluhan/cedera. | Query opsional: `health_goal`, `activity_preference`, `has_injury`, `injury_area`, `include_general` | `PartnerActivityRecommendationsResponse` (`safety_status`, `consultation_recommended`, `recommended_professionals`, `items`, `total`) |
| `POST` | `/api/v1/partner/injury-check` | Pemeriksaan awal keluhan sakit/cedera untuk mendapatkan triase urgensi, langkah pengecekan awal, pertolongan pertama, dan rekomendasi konsultasi dokter. | JSON: `{"complaint": "...", "body_part": "...", "pain_scale": 0..10, "duration_days": 1, "symptoms": [...]}` | `PartnerInjuryCheckResponse` (`urgency_level`, `recommended_action_code`, `activity_clearance`, `checks_to_perform`, `recommended_actions`, `recommended_professionals`) |

#### Contoh Request & Response Partner API

**1) Ambil Daftar Ahli Gizi / Dokter**

```http
GET /api/v1/partner/professionals?specialty=dietitian
X-API-Key: <partner_api_key>
```

```json
{
  "items": [
    {
      "id": "pro-demo-001",
      "display_name": "Tenaga Profesional DEMO",
      "specialty": "doctor",
      "description": "Profil fiktif untuk demonstrasi akademik.",
      "is_active": true
    }
  ],
  "total": 1
}
```

**2) Ambil Slot Jadwal Profesional**

```http
GET /api/v1/partner/professionals/pro-demo-001/slots
X-API-Key: <partner_api_key>
```

```json
{
  "items": [
    {
      "id": "slot-demo-001",
      "professional_id": "pro-demo-001",
      "starts_at": "2026-11-20T09:00:00Z",
      "ends_at": "2026-11-20T10:00:00Z",
      "is_available": true
    }
  ],
  "total": 1
}
```

**3) Buat Booking dari Aplikasi Partner**

```http
POST /api/v1/partner/bookings
X-API-Key: <partner_api_key>
Content-Type: application/json

{
  "external_user_ref": "user-ext-001",
  "professional_id": "pro-demo-001",
  "slot_id": "slot-demo-001"
}
```

Response (`201 Created`):

```json
{
  "id": "booking-demo-001",
  "external_user_ref": "user-ext-001",
  "professional_id": "pro-demo-001",
  "slot_id": "slot-demo-001",
  "status": "confirmed",
  "created_at": "2026-11-20T09:00:00Z"
}
```

*(Catatan: Jika slot sudah dipesan atau tidak tersedia, endpoint mengembalikan `409 Conflict`.)*

**4) Lihat Rekomendasi Aktivitas Fisik (atau Mode Waspada Cedera)**

```http
GET /api/v1/partner/recommendations/physical-activity?health_goal=active_lifestyle&activity_preference=running&has_injury=false
X-API-Key: <partner_api_key>
```

*(Jika `has_injury=true` atau `injury_area` diisi, endpoint otomatis mengaktifkan mode safety gate: `safety_status="caution_injury_reported"`, latihan intensitas sedang/berat ditunda, hanya rekomendasi aman/pemulihan yang dikembalikan, dan daftar dokter disertakan di `recommended_professionals`.)*

**5) Pemeriksaan Keluhan Sakit / Cedera & Rekomendasi Tindakan Pengecekan**

```http
POST /api/v1/partner/injury-check
X-API-Key: <partner_api_key>
Content-Type: application/json

{
  "external_user_ref": "user-ext-001",
  "complaint": "Lutut sakit dan bengkak setelah bermain futsal",
  "body_part": "knee",
  "pain_scale": 7,
  "duration_days": 2,
  "occurred_during_activity": "futsal",
  "symptoms": ["bengkak", "tidak_bisa_menumpu"]
}
```

Response (`200 OK`) menyertakan `urgency_level` (`urgent` / `review_recommended` / `self_care`), `recommended_action_code` (`seek_emergency_care` / `consult_doctor` / `self_care_and_monitor`), `activity_clearance`, daftar `checks_to_perform`, `recommended_actions`, `when_to_seek_urgent_care`, `recommended_professionals` (dokter aktif), serta `safe_activity_alternatives` (kosong `[]` bila `urgent`).

---

### 2. Public & System Endpoints (Tanpa Autentikasi)

Endpoint publik yang dapat digunakan untuk pengecekan status layanan maupun referensi data katalog:

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/health`, `/api/v1/health`, `/health` | Health check status layanan STB Gateway / Core API (gunakan `/api/health` atau `/api/v1/health` melalui Cloudflare Tunnel). |
| `GET` | `/api/docs`, `/api/openapi.json` | Dokumentasi Swagger UI & skema OpenAPI melalui prefix `/api` Cloudflare Tunnel (lokal: `/docs`, `/openapi.json`). |
| `GET` | `/api/v1/system/capabilities` | Status kesiapan kapabilitas sistem (AI inference, integrasi, dll.). |
| `GET` | `/api/v1/assessments/evidences` | Katalog gejala/evidence terstruktur (DDXPlus). |
| `GET` | `/api/v1/professionals` | Direktori tenaga profesional publik (opsional `?specialty=doctor\|dietitian`). |

---

### 3. Core User & Professional Endpoints (Bearer JWT)

Jika kelompok lain juga perlu berintegrasi dengan alur pengguna AmbatuFit (menggunakan token dari `POST /api/v1/auth/login` pada header `Authorization: Bearer <token>`):

- **Identity & Consent**:
  - `POST /api/v1/auth/register` — Registrasi akun pengguna.
  - `POST /api/v1/auth/login` — Login untuk mendapatkan JWT Bearer token.
  - `GET /api/v1/auth/me` — Profil akun yang sedang login.
  - `POST /api/v1/consents/assessment-sharing` — Memberikan izin berbagi ringkasan penilaian ke profesional.
  - `DELETE /api/v1/consents/assessment-sharing/{id}` — Mencabut izin berbagi penilaian.
- **Personal Health Intelligence**:
  - `GET /api/v1/profile`, `PUT /api/v1/profile` — Baca/perbarui profil kesehatan pengguna.
  - `POST /api/v1/assessments`, `GET /api/v1/assessments`, `GET /api/v1/assessments/{id}` — Penilaian gejala (screening red-flag & AI inference) beserta riwayatnya.
  - `GET /api/v1/guidance` — Panduan kesehatan personal.
  - `POST /api/v1/monitoring/entries`, `GET /api/v1/monitoring/entries` — Catatan & riwayat pemantauan harian.
- **Consultation & Booking**:
  - `GET /api/v1/professionals/{id}/slots` — Lihat slot jadwal profesional.
  - `POST /api/v1/bookings`, `GET /api/v1/bookings` — Pesan & lihat daftar booking pengguna.
  - `GET /api/v1/professional/bookings/{id}/shared-assessment` — Khusus role `professional` untuk melihat ringkasan penilaian pasien jika terdapat consent aktif.

---

### 4. Format Error Standar, Kode Status & Kontrak OpenAPI

Semua error dari Core API maupun Nginx Gateway dikembalikan dalam format envelope seragam:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "API Key partner tidak valid atau tidak memiliki akses.",
    "request_id": "req-0123456789ab"
  }
}
```

| Kode HTTP | Kode Error | Kondisi & Penanganan di Aplikasi Mobile |
| :--- | :--- | :--- |
| `401` | `UNAUTHORIZED` | JWT kedaluwarsa / `X-API-Key` salah atau sudah dicabut → aplikasi membersihkan sesi dan menampilkan `"Sesi Anda berakhir. Silakan masuk kembali."` |
| `403` | `FORBIDDEN` | Peran tidak sesuai atau *consent* berbagi asesmen belum aktif. |
| `409` | `CONFLICT` | Slot jadwal konsultasi sudah dipesan pengguna lain. |
| `422` | `VALIDATION_ERROR` | Format masukan/parameter tidak valid. |
| `429` | `RATE_LIMITED` | Melebihi batas `limit_req` Nginx Gateway (`15r/s, burst=20`, header `Retry-After: 5`) → aplikasi menampilkan `"Terlalu banyak permintaan. Coba lagi sebentar."` |
| `503` | `SERVICE_UNAVAILABLE` | Layanan/upstream sedang gangguan sementara → aplikasi menampilkan tombol `Coba lagi` tanpa *crash*. |

- Kontrak OpenAPI lengkap Core API (`v1.0.0`) tersedia di [`backend/contracts/openapi.json`](backend/contracts/openapi.json).
- Saat menjalankan backend secara lokal (`uvicorn app.main:app --port 8000`), dokumentasi interaktif tersedia di `/docs` (Swagger UI) dan `/redoc`.

---

## Cara Menjalankan & Akun Demo

### 1. Deployment STB (Docker Compose)
```bash
cd backend
docker compose up -d --build
docker compose exec core-service python scripts/seed_demo.py
```

### 2. Menjalankan Lokal (3 Terminal)
```powershell
# Terminal 1 — Core API (port 8000)
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Terminal 2 — Off-STB Integration Service (port 8200)
cd backend
.\.venv\Scripts\python.exe -m uvicorn integration.server:app --reload --host 0.0.0.0 --port 8200

# Terminal 3 — Aplikasi Mobile (Expo)
cd frontend
npx expo start -c
```

### 3. Akun Demo (`backend/scripts/seed_demo.py`)
| Peran | Email | Password |
| :--- | :--- | :--- |
| Pengguna (`user`) | `pengguna.demo@ambatufit.local` | `DemoPass123!` |
| Dokter (`professional`) | `dr.budi.santoso@ambatufit.local` | `DoctorPass123!` |
| Ahli Gizi (`professional`) | `siti.aminah.sgz@ambatufit.local` | `DietitianPass123!` |

---

### Catatan Layanan Internal / Off-STB

Layanan berikut bersifat internal / off-STB dan **bukan** API publik untuk dikonsumsi kelompok lain:
- **Off-STB Integration Service** (`backend/integration/server.py`, prefix `/integration/v1`): bertindak sebagai *adapter/aggregator* yang **mengonsumsi** API dari kelompok lain (**AmbatuNourish** & **AmbatuMove**), dilindungi `X-Service-Token` atau JWT Core.
- **Off-STB AI Inference Service** (`backend/ai/server.py`, endpoint `POST /internal/v1/infer`): layanan inferensi ML internal untuk Core API, dilindungi `X-Service-Token`.

---

## Dokumentasi Lanjutan

- Dokumentasi lengkap integrasi publik & Partner API: [`backend/API.md`](backend/API.md)
- Laporan verifikasi endpoint publik & Cloudflare Tunnel: [`backend/reports/public-api-verification.md`](backend/reports/public-api-verification.md)
- Panduan setup & deployment STB backend: [`backend/README.md`](backend/README.md)
- Contoh koleksi request HTTP: [`backend/api.http`](backend/api.http)

---

## Image & Illustration Credits

Seluruh foto bebas lisensi dan ilustrasi editorial dipanggil secara *on-demand* melalui HTTPS (dengan *graceful fallback* vektor lokal di [`frontend/src/components/VisualAssets.jsx`](frontend/src/components/VisualAssets.jsx)) serta memprioritaskan URL gambar asli dari API mitra (Open Food Facts / AmbatuNourish & AmbatuMove) apabila tersedia.

| Aset / Kunci di `VisualAssets.jsx` | Digunakan di Layar | Website Sumber | Kreator / Lisensi | Link Sumber |
| :--- | :--- | :--- | :--- | :--- |
| `REMOTE_ILLUSTRATIONS.bannerSymptom` (`doctors-orders`) | Beranda (`HomeScreen.jsx` — Banner Cek Gejala) | unDraw | Katerina Limpitsouni / unDraw Open Source License | https://undraw.co/illustrations |
| `REMOTE_ILLUSTRATIONS.bannerNutrition` (`breakfast-together`) | Beranda (`HomeScreen.jsx` — Banner Rencana & Info Gizi) | unDraw | Katerina Limpitsouni / unDraw Open Source License | https://undraw.co/illustrations |
| `REMOTE_ILLUSTRATIONS.bannerProgress` (`fitness-tracker`) | Beranda (`HomeScreen.jsx` — Banner Progres Harian) | unDraw | Katerina Limpitsouni / unDraw Open Source License | https://undraw.co/illustrations |
| `REMOTE_ILLUSTRATIONS.emptyBookings` (`online-calendar`) | Riwayat Konsultasi (`MyBookingsScreen.jsx` — Empty State) | unDraw | Katerina Limpitsouni / unDraw Open Source License | https://undraw.co/illustrations |
| `REMOTE_ILLUSTRATIONS.emptyHistory` (`data-input`) | Riwayat Penilaian (`AssessmentHistoryScreen.jsx` — Empty State) | unDraw | Katerina Limpitsouni / unDraw Open Source License | https://undraw.co/illustrations |
| `REMOTE_PHOTOS.gymBanner` (`SRWV8BAHE6`) | Detail Gym (`GymDetailScreen.jsx`) | StockSnap (via Openverse) | Marcin Czaja / CC0 1.0 Public Domain | https://stocksnap.io/photo/gym-weights-SRWV8BAHE6 |
| `REMOTE_PHOTOS.gymThumb` (`QP7WI19WFG`) | Direktori Gym (`GymsScreen.jsx`) | StockSnap (via Openverse) | Skitter Photo / CC0 1.0 Public Domain | https://stocksnap.io/photo/weights-dumbbells-QP7WI19WFG |
| `REMOTE_PHOTOS.nutritionBowl` (`28VMIPXPQ4`) | Info & Target Gizi (`NutritionScreen.jsx`), Rencana Personal (`PersonalizedPlanScreen.jsx`) | StockSnap (via Openverse) | Lily Lvnatikk / CC0 1.0 Public Domain | https://stocksnap.io/photo/healthy-food-28VMIPXPQ4 |
| `REMOTE_PHOTOS.nutritionSalad` (`NI4QYAXHA0`) | Info & Target Gizi (`NutritionScreen.jsx` — Kategori Sayur/Buah) | StockSnap (via Openverse) | Foodie Girl / CC0 1.0 Public Domain | https://stocksnap.io/photo/salad-bowl-NI4QYAXHA0 |
| `REMOTE_PHOTOS.nutritionProtein` (`34LMASJHCT`) | Info & Target Gizi (`NutritionScreen.jsx` — Kategori Protein) | StockSnap (via Openverse) | Krzysztof Puszczyński / CC0 1.0 Public Domain | https://stocksnap.io/photo/grilled-chicken-34LMASJHCT |
| `REMOTE_PHOTOS.nutritionDrink` (`HWFUPZEHMO`) | Info & Target Gizi (`NutritionScreen.jsx` — Kategori Minuman/Susu) | StockSnap (via Openverse) | Patryk Dziejma / CC0 1.0 Public Domain | https://stocksnap.io/photo/fruit-smoothie-HWFUPZEHMO |
| `REMOTE_PHOTOS.medTablets` (`TPI078T0IS`) | Katalog & Detail Obat (`MedicationsScreen.jsx`, `MedicationDetailScreen.jsx`) | StockSnap (via Openverse) | Martin Vorel / CC0 1.0 Public Domain | https://stocksnap.io/photo/pills-medicine-TPI078T0IS |
| `REMOTE_PHOTOS.medCapsules` (`S5WGVL18A9`) | Katalog & Detail Obat (`MedicationsScreen.jsx`, `MedicationDetailScreen.jsx`), Suplemen (`PersonalizedPlanScreen.jsx`) | StockSnap (via Openverse) | Freestocks.org / CC0 1.0 Public Domain | https://stocksnap.io/photo/pills-medicine-S5WGVL18A9 |
| `REMOTE_PHOTOS.proDoctor` (`KN1OCKC4Y2`) | Tenaga Profesional (`ProfessionalsScreen.jsx`, `ProfessionalDetailScreen.jsx` — Dokter) | StockSnap (via Openverse) | Direct Media / CC0 1.0 Public Domain | https://stocksnap.io/photo/male-doctor-KN1OCKC4Y2 |
| `REMOTE_PHOTOS.proDietitian` (`UEN75CX6KA`) | Tenaga Profesional (`ProfessionalsScreen.jsx`, `ProfessionalDetailScreen.jsx` — Ahli Gizi) | StockSnap (via Openverse) | Lisa Fotios / CC0 1.0 Public Domain | https://stocksnap.io/photo/woman-holding-UEN75CX6KA |
| Gambar produk pangan dinamis (`imageUrl` / `image_url`) | Info & Target Gizi (`NutritionScreen.jsx`) | Open Food Facts / AmbatuNourish | Open Database License (ODbL) / API Mitra | https://world.openfoodfacts.org |
| Tile Peta Lokasi Gym | Direktori & Detail Gym (`GymMapCard.jsx`) | Esri World Street Map & OpenStreetMap | © Esri, © OpenStreetMap contributors | https://www.openstreetmap.org/copyright |
