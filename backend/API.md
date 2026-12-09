# AmbatuFit API — Panduan Ringkas & Contoh JSON

Dokumentasi referensi resmi untuk **AmbatuFit STB Microservice** (`Core API` + `Partner API` + `Integration API`).

- **Production Base URL:** `https://ambatufit.stei.fun/api/v1`
- **Integration Base URL:** `https://ambatufit.stei.fun/api/integration/v1`
- **Health Check:** `GET https://ambatufit.stei.fun/api/health`
- **Swagger UI:** `https://ambatufit.stei.fun/api/docs`
- **OpenAPI JSON:** `https://ambatufit.stei.fun/api/openapi.json`

---

## 1. Autentikasi & Keamanan

AmbatuFit menerapkan **autentikasi ganda** (privat — tanpa kredensial valid, endpoint mengembalikan `401 Unauthorized`):

| Mode | Header | Penggunaan |
|---|---|---|
| **Partner API Key (Tanpa Login)** | `X-API-Key: <PARTNER_API_KEY>` | Akses langsung seluruh endpoint **Partner API** (`/api/v1/partner/*`) maupun endpoint pengguna (`/api/v1/plans`, `/api/v1/profile`, `/api/v1/bookings`) untuk kelompok mitra (**AmbatuNourish** & **AmbatuMove**) tanpa perlu `POST /auth/login`. Opsional: sertakan `X-Partner-User-Email` untuk memilih akun tertentu (default: `pengguna.demo@ambatufit.local`). |
| **User / Professional JWT** | `Authorization: Bearer <access_token>` | Akses dari aplikasi mobile untuk peran `user` dan `professional` (mendukung *token revocation* saat logout & RBAC `403` untuk endpoint dokter). |
| **Service Token (Internal)** | `X-Service-Token: <INTEGRATION_API_TOKEN>` | Akses server-to-server ke `/api/integration/v1/*` (aplikasi mobile cukup memakai Bearer JWT yang sama). |

> **Rate Limiting (Nginx Gateway):** `15 req/detik` (`burst=20`). Melebihi batas mengembalikan **`HTTP 429 Too Many Requests`** + header `Retry-After: 5`.

---

## 2. Format Error Standar

Seluruh respons galat mengikuti struktur seragam berikut:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "API Key partner tidak valid atau tidak memiliki akses.",
    "request_id": "req-a1b2c3d4e5f6"
  }
}
```

| HTTP | Kode | Makna |
|---:|---|---|
| `400` | `BAD_REQUEST` | Permintaan tidak dapat diproses (mis. slot sudah dipesan). |
| `401` | `UNAUTHORIZED` | Token JWT tidak valid/kedaluwarsa atau `X-API-Key` salah/dicabut. |
| `403` | `FORBIDDEN` | Peran tidak mencukupi (mis. endpoint khusus `professional` tanpa *consent*). |
| `404` | `NOT_FOUND` | Resource tidak ditemukan. |
| `422` | `VALIDATION_ERROR` | Format payload atau parameter query tidak valid. |
| `429` | `RATE_LIMITED` | Melebihi kuota rate limit Nginx (`Retry-After: 5`). |
| `503` | `SERVICE_UNAVAILABLE` | Layanan hulu/eksternal sementara tidak tersedia. |

---

## 3. Partner API (Akses Mitra dengan `X-API-Key` Tanpa Login)

| Method | Endpoint | Fungsi |
|---|---|---|
| `GET` | `/api/v1/partner/nutrition-plan` | Mengambil Nutrition/Personalized Plan aktif (`targets`, `safety_level`, `allergies`, & daftar ahli gizi). |
| `GET` | `/api/v1/partner/professionals` | Daftar tenaga profesional aktif (`?specialty=doctor\|dietitian`). Tersedia 4 Dokter & 2 Ahli Gizi. |
| `GET` | `/api/v1/partner/professionals/{id}/slots` | Daftar slot jadwal konsultasi 7 hari ke depan (168 slot tersedia). |
| `POST` | `/api/v1/partner/bookings` | Membuat booking konsultasi atas nama pengguna mitra (`external_user_ref`). |
| `GET` | `/api/v1/partner/bookings` | Riwayat booking konsultasi milik mitra (`?external_user_ref=...`). |
| `GET` | `/api/v1/partner/recommendations/physical-activity` | Rekomendasi aktivitas fisik dengan *safety gate* otomatis bila ada cedera. |
| `POST` | `/api/v1/partner/injury-check` | Triase awal keluhan/cedera olahraga & rekomendasi dokter terkait. |

### Contoh 1 — Ambil Nutrition Plan Aktif (Tanpa Login)
```bash
curl -sS "https://ambatufit.stei.fun/api/v1/partner/nutrition-plan" \
  -H "X-API-Key: <PARTNER_API_KEY>"
```
```json
{
  "plan_id": "plan-demo-active-001",
  "user_ref": "u-demo-001",
  "version": 1,
  "status": "active",
  "goal": "balanced_nutrition",
  "safety_level": "review_recommended",
  "safety_notes": [
    "Disarankan berdiskusi dengan Ahli Gizi untuk penyesuaian target makronutrisi dan alergi kacang tanah."
  ],
  "targets": {
    "calories_kcal": 2250,
    "protein_g": 115,
    "carbs_g": 270,
    "fat_g": 65,
    "max_sugar_g": 30,
    "max_sodium_mg": 2000
  },
  "allergies": ["kacang tanah"],
  "recommended_professionals": [
    {
      "id": "pro-diet-001",
      "display_name": "Siti Aminah, S.Gz, RD (Ahli Gizi Kebugaran)",
      "specialty": "dietitian",
      "is_active": true
    }
  ]
}
```

### Contoh 2 — Ambil Daftar Dokter & Buat Booking Partner
```bash
curl -sS "https://ambatufit.stei.fun/api/v1/partner/professionals?specialty=doctor" \
  -H "X-API-Key: <PARTNER_API_KEY>"
```
```json
{
  "items": [
    {
      "id": "pro-doc-001",
      "display_name": "dr. Budi Santoso, Sp.KO (Spesialis Kedokteran Olahraga)",
      "specialty": "doctor",
      "is_active": true
    }
  ],
  "total": 4
}
```
```bash
curl -sS -X POST "https://ambatufit.stei.fun/api/v1/partner/bookings" \
  -H "X-API-Key: <PARTNER_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "external_user_ref": "partner-user-01",
    "professional_id": "pro-doc-001",
    "slot_id": "slot-pro-doc-001-d1-h09"
  }'
```

### Contoh 3 — Injury Check (Untuk AmbatuMove)
```bash
curl -sS -X POST "https://ambatufit.stei.fun/api/v1/partner/injury-check" \
  -H "X-API-Key: <PARTNER_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "complaint": "Nyeri lutut kanan setelah lari",
    "body_part": "lutut",
    "pain_scale": 6,
    "duration_days": 2,
    "symptoms": ["bengkak ringan"]
  }'
```

---

## 4. Core API (Aplikasi Mobile & Pengguna)

| Kategori | Method & Endpoint | Deskripsi |
|---|---|---|
| **Auth** | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | Registrasi, login JWT, cek sesi aktif, dan pencabutan token (*revocation*). |
| **Profil** | `GET /api/v1/profile`, `PUT /api/v1/profile` | Profil kesehatan personal (usia, IMT, kota, alergi, jadwal sibuk/tidur, preferensi). |
| **Cek Gejala** | `GET /api/v1/assessments/evidences`, `POST /api/v1/assessments`, `GET /api/v1/assessments` | Penilaian gejala awal + *deterministic red-flag safety gate* & riwayat asesmen. |
| **Rencana Personal** | `GET /api/v1/plans`, `POST /api/v1/plans/draft`, `POST /api/v1/plans/{id}/activate`, `POST /api/v1/plans/{id}/revise` | Rencana kesehatan personal berbasis profil, Gemini, produk bergizi Indonesia AmbatuNourish, & peta gym AmbatuMove. |
| **Perkembangan** | `GET /api/v1/monitoring/entries`, `POST /api/v1/monitoring/entries`, `GET /api/v1/progress/summary` | Catatan harian *closed-loop*, streak mingguan, hidrasi, & tidur. |
| **Obat OTC & Barcode** | `GET /api/v1/medications`, `GET /api/v1/medications/barcode-lookup?code=...` | Katalog obat bebas/bebas terbatas terkurasi & lookup barcode EAN-13 / NIE BPOM. |
| **Asisten Chat** | `POST /api/v1/conversations`, `POST /api/v1/conversations/{id}/messages` | Tanya Asisten Kesehatan dengan *guardrail* topik & *safety gate*. |
| **Konsultasi & Consent** | `GET /api/v1/professionals`, `POST /api/v1/bookings`, `POST /api/v1/consents/assessment-sharing`, `GET /api/v1/professional/bookings/{id}/shared-assessment` | Booking dokter/ahli gizi & berbagi ringkasan asesmen berbasis *consent* aktif. |

---

## 5. Integration API (ACL ke AmbatuNourish & AmbatuMove)

Berjalan di container terpisah `integration-service` (`port 8200`, diekspos lewat Nginx pada `/api/integration/v1/*`) dengan timeout ketat dan *last-known-good cache* (TTL 15 menit):

| Method | Endpoint | Auth | Sumber Hulu |
|---|---|---|---|
| `GET` | `/api/integration/v1/status` | Bearer JWT / `X-Service-Token` | Status live AmbatuNourish & AmbatuMove |
| `GET` | `/api/integration/v1/nutrition/foods?query=susu` | Bearer JWT / `X-Service-Token` | AmbatuNourish (`stb.stei.fun`) |
| `GET` | `/api/integration/v1/fitness/gyms?city=Bandung` | Bearer JWT / `X-Service-Token` | AmbatuMove (`nizdri.stei.fun`) |

---

## 6. Akun Demo Terdaftar (Untuk Uji Penguji & Mitra)

| Peran | Email | Kata Sandi |
|---|---|---|
| **Pengguna (Pasien)** | `pengguna.demo@ambatufit.local` | `DemoPass123!` |
| **Dokter (Sp.KO)** | `dr.budi.santoso@ambatufit.local` | `DoctorPass123!` |
| **Ahli Gizi (RD)** | `siti.aminah.sgz@ambatufit.local` | `DietitianPass123!` |
