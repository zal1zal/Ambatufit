from contextlib import asynccontextmanager
from datetime import datetime, timezone
import uuid
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.docs import get_redoc_html, get_swagger_ui_html
from fastapi.responses import JSONResponse

from app.config import settings
from app.db import init_db
from app.contexts.identity_access.api import router as identity_router
from app.contexts.personal_health_intelligence.api import router as health_router
from app.contexts.personal_health_intelligence.medication_api import router as medication_router
from app.contexts.personal_health_intelligence.knowledge_api import router as knowledge_router
from app.contexts.personal_health_intelligence.chat_api import router as chat_router
from app.contexts.personal_health_intelligence.plan_api import router as plan_router
from app.contexts.consultation_booking.api import router as consultation_router

ERROR_CODES = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    422: "UNPROCESSABLE_ENTITY",
    429: "RATE_LIMITED",
    502: "BAD_GATEWAY",
    503: "SERVICE_UNAVAILABLE",
}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


API_DESCRIPTION = """
API backend untuk **AmbatuFit** (penilaian awal gejala berbasis AI & *red-flag safety gate*, rencana kesehatan personal berbasis profil/BMR-TDEE, pemantauan perkembangan harian *closed-loop*, informasi keamanan obat OTC & cek barcode/NIE BPOM, konsultasi profesional berbasis *consent*, serta integrasi dua arah lintas kelompok mitra).

### Cara Mencoba di Halaman Ini

1. **Untuk Mitra (`X-API-Key` tanpa login):** Klik tombol **Authorize** di kanan atas, masukkan API key kelompok Anda pada `APIKeyHeader` (`X-API-Key`), lalu klik **Authorize**. Seluruh endpoint `/api/v1/partner/*` maupun `/api/v1/plans` langsung bisa dicoba tanpa perlu login user.
2. **Untuk Aplikasi Pengguna / Profesional (`HTTPBearer`):** Jalankan `POST /api/v1/auth/register` atau `POST /api/v1/auth/login`, salin nilai `access_token`, lalu tempel pada `HTTPBearer` di tombol **Authorize**.
3. Semua endpoint yang sesuai peran sekarang bisa langsung dicoba lewat tombol **Try it out**.

### Ringkasan Akses & Integrasi

- **Autentikasi Mandiri & Privat:** Daftar dan masuk berjalan langsung di Core API AmbatuFit (`Authorization: Bearer <access_token>` dengan RBAC `user`/`professional` & *token revocation*). Kelompok mitra (**AmbatuNourish** & **AmbatuMove**) dapat mengakses API langsung melalui header `X-API-Key` tanpa login user (opsional header `X-Partner-User-Email`).
- **Partner API AmbatuFit (`/api/v1/partner/*`):** Menyediakan `GET /partner/nutrition-plan`, direktori 6 tenaga profesional aktif (4 Dokter & 2 Ahli Gizi), 168 slot jadwal 7 hari ke depan, pemesanan konsultasi, rekomendasi aktivitas fisik ber-*safety gate*, serta *injury check*.
- **Integrasi Mitra Live (`/api/integration/v1/*`):** Layanan integrasi (ACL + *last-known-good cache* 15 menit) terhubung live ke **AmbatuNourish** (`https://stb.stei.fun/api/v1`) dengan filter produk bergizi Indonesia & alergi, serta **AmbatuMove** (`https://nizdri.stei.fun/api/v1`) untuk direktori & peta lokasi gym berbasis kota/GPS.
- **Format Error Standar:** `{ "error": { "code": "<KODE_ERROR>", "message": "<pesan>", "request_id": "req-..." } }` (`401` auth/key salah, `403` RBAC, `429` rate limit Nginx).

[Panduan Ringkas & Contoh JSON (backend/API.md)](https://github.com/zal1zal/ambatufit/blob/main/backend/API.md)
""".strip()

SWAGGER_UI_PARAMS = {
    "filter": True,
    "persistAuthorization": True,
    "displayRequestDuration": True,
}

app = FastAPI(
    title="AmbatuFit API",
    description=API_DESCRIPTION,
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    servers=[
        {"url": "https://ambatufit.stei.fun", "description": "Production STB (HTTPS)"},
        {"url": "http://127.0.0.1:8000", "description": "Local Development"},
    ],
    swagger_ui_parameters=SWAGGER_UI_PARAMS,
    lifespan=lifespan,
)


@app.middleware("http")
async def request_id_and_headers_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID", f"req-{uuid.uuid4().hex[:12]}")
    request.state.request_id = request_id
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _error_response(request: Request, status_code: int, code: str, message: str) -> JSONResponse:
    request_id = getattr(request.state, "request_id", f"req-{uuid.uuid4().hex[:12]}")
    return JSONResponse(
        status_code=status_code,
        content={"error": {"code": code, "message": message, "request_id": request_id}},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return _error_response(
        request,
        exc.status_code,
        ERROR_CODES.get(exc.status_code, "HTTP_ERROR"),
        str(exc.detail),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    first_error = exc.errors()[0] if exc.errors() else {}
    msg = first_error.get("msg", "Format data masukan tidak valid.")
    loc = ".".join(str(part) for part in first_error.get("loc", []))
    return _error_response(
        request,
        422,
        "VALIDATION_ERROR",
        f"{loc}: {msg}" if loc else msg,
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    return _error_response(
        request,
        status.HTTP_500_INTERNAL_SERVER_ERROR,
        "INTERNAL_SERVER_ERROR",
        "Terjadi kesalahan internal pada server AmbatuFit.",
    )


def _health_payload():
    return {
        "status": "healthy",
        "service": "ambatufit-core",
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }


@app.get("/health", tags=["System"])
def health_check():
    return _health_payload()


@app.get("/api/health", include_in_schema=False)
def api_health_check():
    return _health_payload()


@app.get("/api/v1/health", tags=["System"])
def api_v1_health_check():
    return _health_payload()


@app.get("/api/openapi.json", include_in_schema=False)
def api_prefixed_openapi():
    return JSONResponse(app.openapi())


@app.get("/api/docs", include_in_schema=False)
def api_prefixed_swagger_ui():
    return get_swagger_ui_html(
        openapi_url="/api/openapi.json",
        title=f"{app.title} - Swagger UI",
        swagger_ui_parameters=SWAGGER_UI_PARAMS,
    )


@app.get("/api/redoc", include_in_schema=False)
def api_prefixed_redoc():
    return get_redoc_html(
        openapi_url="/api/openapi.json",
        title=f"{app.title} - ReDoc",
    )


app.include_router(identity_router, prefix="/api/v1")
app.include_router(health_router, prefix="/api/v1")
app.include_router(medication_router, prefix="/api/v1")
app.include_router(knowledge_router, prefix="/api/v1")
app.include_router(chat_router, prefix="/api/v1")
app.include_router(plan_router, prefix="/api/v1")
app.include_router(consultation_router, prefix="/api/v1")

# Mirror partner integration routes on core app when running full backend repo (excluded on minimal STB Docker image).
try:
    from fastapi import APIRouter, Depends
    from integration.server import get_fitness_gyms, get_nutrition_foods, get_status, authorize as integration_authorize

    _integration_mirror = APIRouter(prefix="/integration/v1", include_in_schema=False)
    _integration_mirror.add_api_route("/status", get_status, methods=["GET"], dependencies=[Depends(integration_authorize)])
    _integration_mirror.add_api_route("/nutrition/foods", get_nutrition_foods, methods=["GET"], dependencies=[Depends(integration_authorize)])
    _integration_mirror.add_api_route("/fitness/gyms", get_fitness_gyms, methods=["GET"], dependencies=[Depends(integration_authorize)])
    app.include_router(_integration_mirror)
except ImportError:
    pass
