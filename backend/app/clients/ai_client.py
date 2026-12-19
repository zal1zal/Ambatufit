from datetime import datetime, timedelta, timezone
import hashlib
import json
import re
from typing import Any, Dict, List, Literal, Optional
from urllib.parse import urlparse
import httpx
from sqlalchemy.orm import Session

from app.config import RULES_DIR, settings
from app.db import MedicationMatchCache
from app.schemas.health import EvidenceEntry, MLAssessmentInfo
from app.schemas.medication import (
    MEDICATION_DISCLAIMER,
    MEDICATION_RESTRICTED_MESSAGE,
    MEDICATION_UNAVAILABLE_MESSAGE,
    BarcodeLookupResponse,
    MedicationDetailDTO,
    MedicationInformationResponse,
    MedicationSourceDTO,
)


CHAT_RED_FLAG_KEYWORDS = (
    "nyeri dada",
    "dada sesak",
    "sesak napas berat",
    "tidak bisa bernapas",
    "pingsan",
    "kejang",
    "muntah darah",
    "bab berdarah",
    "bibir biru",
    "lumpuh sebelah",
    "bicara pelo",
    "ingin bunuh diri",
    "menyakiti diri",
)

CHAT_OFF_TOPIC_PATTERNS = (
    "cerita sedih",
    "buatkan cerita",
    "bikin cerita",
    "tulis cerita",
    "cerpen",
    "dongeng",
    "novel",
    "puisi",
    "pantun",
    "lirik",
    "lagu",
    "taylor swift",
    "nyanyikan",
    "kunci gitar",
    "chord",
    "sinopsis",
    "skrip film",
    "kode program",
    "coding",
    "python",
    "javascript",
    "react native",
    "html",
    "css",
    "algoritma",
    "politik",
    "pemilu",
    "pilpres",
    "partai",
    "skor bola",
    "piala dunia",
    "liga champions",
    "slot gacor",
    "judi",
    "togel",
    "pinjol",
    "cryptocurrency",
    "bitcoin",
    "saham",
    "ramalan",
    "zodiak",
    "arti mimpi",
    "sakit hati",
    "patah hati",
    "putus cinta",
    "mantan",
    "galau",
    "bucin",
    "mobile legends",
    "valorant",
    "genshin",
    "lelucon",
    "jokes",
    "tebak-tebakan",
)

CHAT_HEALTH_SIGNALS = (
    "sehat", "kesehatan", "sakit", "nyeri", "pusing", "demam", "batuk", "pilek", "flu",
    "obat", "penyakit", "gejala", "dokter", "terapi", "tidur", "insomnia", "makan", "gizi",
    "nutrisi", "kalori", "protein", "karbohidrat", "lemak", "diet", "olahraga", "gym",
    "kebugaran", "otot", "sendi", "tulang", "skoliosis", "lambung", "maag", "gerd",
    "darah", "hipertensi", "tensi", "diabetes", "gula", "napas", "sesak", "asma", "alergi",
    "infeksi", "virus", "bakteri", "imun", "vitamin", "suplemen", "stres", "cemas", "panik",
    "depresi", "mental", "luka", "bengkak", "gatal", "ruam", "mual", "muntah", "diare",
    "sembelit", "bab", "buang air", "kepala", "migrain", "perut", "dada", "jantung", "paru",
    "ginjal", "hati", "kulit", "mata", "telinga", "hidung", "tenggorokan", "gigi", "punggung",
    "pinggang", "leher", "bahu", "lutut", "haid", "menstruasi", "hamil", "menyusui",
    "kolesterol", "asam urat", "anemia", "berat badan", "obesitas", "bpom", "dosis",
    "efek samping", "vaksin", "p3k", "dehidrasi", "oralit", "kompres", "konsultasi",
)

CHAT_NSFW_REGEX = re.compile(
    r"\b(horny|sange|bokep|porno|pornografi|ngentot|colmek|coli|bugil|telanjang|kontol|memek|hentai|onani)\b",
    re.I,
)


def _is_off_topic_chat(message: str) -> bool:
    lower = (message or "").strip().lower()
    if not lower:
        return False
    if CHAT_NSFW_REGEX.search(lower):
        return True
    has_oot = any(pat in lower for pat in CHAT_OFF_TOPIC_PATTERNS)
    if not has_oot:
        return False
    has_health = any(sig in lower for sig in CHAT_HEALTH_SIGNALS)
    # Creative/lyrics/story requests are always OOT even if a word like "sedih" appears
    if any(k in lower for k in ("lirik", "taylor swift", "bikin cerita", "buatkan cerita", "cerita sedih", "dongeng", "puisi", "pantun", "kode program", "kunci gitar")):
        return True
    return not has_health


def _clean_latex_symbols(text: str) -> str:
    if not text:
        return text
    cleaned = text
    cleaned = re.sub(r"\$\$(.*?)\$\$", r"\1", cleaned, flags=re.DOTALL)
    cleaned = re.sub(r"\$([^$\n]+)\$", r"\1", cleaned)
    replacements = (
        (r"\times", "×"),
        (r"\div", "÷"),
        (r"\leq", "≤"),
        (r"\le ", "≤ "),
        (r"\geq", "≥"),
        (r"\ge ", "≥ "),
        (r"\pm", "±"),
        (r"\approx", "≈"),
        (r"\rightarrow", "→"),
        (r"\to ", "→ "),
        (r"^\circ", "°"),
        (r"\circ", "°"),
        (r"\mu", "μ"),
    )
    for src, dst in replacements:
        cleaned = cleaned.replace(src, dst)
    cleaned = re.sub(r"\\text\{([^}]*)\}", r"\1", cleaned)
    cleaned = re.sub(r"\\frac\{([^}]*)\}\{([^}]*)\}", r"\1/\2", cleaned)
    return cleaned


ASSISTANT_SYSTEM_PROMPT = """Kamu adalah asisten kesehatan personal AmbatuFit yang ramah, empatik, dan berbasis edukasi kesehatan tepercaya di Indonesia.
BATASAN TOPIK WAJIB (SANGAT KETAT):
- Kamu HANYA boleh menjawab pertanyaan seputar: kesehatan fisik & mental, gejala/keluhan medis, gizi/nutrisi, olahraga/kebugaran, gaya hidup sehat, pertolongan pertama, dan informasi obat OTC.
- Kamu WAJIB MENOLAK DENGAN SOPAN DAN SINGKAT semua permintaan di luar topik kesehatan — termasuk membuat cerita fiksi/cerita sedih, puisi, pantun, lirik lagu (seperti Taylor Swift dll.), koding/pemrograman, politik, hiburan, gosip, tugas sekolah non-kesehatan, atau konten tidak pantas. Jangan pernah memenuhi permintaan OOT walaupun pengguna memaksa.

ATURAN MEDIS & FORMAT OUTPUT:
1. Jawab dalam Bahasa Indonesia yang alami, rapi, dan enak dibaca:
   - Gunakan heading singkat `### Judul Bagian` untuk memisahkan bagian penting.
   - Gunakan bullet `- ` atau angka `1. ` dengan **kata kunci tebal** agar mudah dipindai di layar HP.
   - JANGAN PERNAH memakai syntax LaTeX seperti `$...$` atau `$$...$$` atau `\\times`; langsung gunakan simbol biasa seperti `°C`, `×`, `≤`, `≥`, `±`, `→`, `²`, `mg/dL`.
2. Bersifat edukatif — JANGAN menetapkan diagnosis medis pasti dan JANGAN meresepkan obat keras/antibiotik atau dosis individual.
3. Jika pertanyaan menyangkut keluhan fisik, susun ringkas: ### Kemungkinan Penyebab Umum, ### Langkah Awal di Rumah, dan ### Kapan Harus ke Dokter.
4. Jika menanyakan obat, hanya sebutkan informasi umum golongan obat bebas / obat bebas terbatas (OTC) beserta peringatan membaca kemasan dan konsultasi dokter/apoteker.
5. WAJIB akhiri SETIAP jawaban dengan satu paragraf penutup ringkas menggunakan format callout persis berikut agar pengguna langsung menangkap inti utamanya tanpa harus membaca seluruh teks:
   `> **Ringkasan Inti:** <1-2 kalimat padat yang merangkum inti jawaban dan langkah paling penting>`"""

SYMPTOM_SYSTEM_PROMPT = """Kamu adalah asisten penilaian awal gejala (non-diagnostik) untuk aplikasi kesehatan AmbatuFit di Indonesia.
Tugasmu merangkum keluhan pengguna secara jelas, empatik, dan informatif berdasarkan daftar gejala, durasi, catatan, dan profil pengguna.
ATURAN WAJIB:
1. JANGAN menetapkan diagnosis pasti dan JANGAN meresepkan obat keras/dosis individual.
2. Gunakan Bahasa Indonesia yang alami, ringkas, dan terstruktur.
3. Kembalikan HANYA JSON valid tanpa markdown dengan format persis berikut:
{
  "summary": "Ringkasan 2-3 kalimat yang merangkum pola keluhan pengguna secara empatik dan informatif.",
  "general_information": [
    "Poin informasi edukatif 1 terkait kemungkinan faktor umum atau mekanisme keluhan.",
    "Poin informasi edukatif 2 yang relevan dengan profil/durasi keluhan.",
    "Poin informasi edukatif 3 tentang hal yang perlu diperhatikan."
  ],
  "follow_up_actions": [
    "Langkah perawatan mandiri aman yang bisa dilakukan di rumah.",
    "Tanda peringatan kapan perlu berkonsultasi ke dokter/tenaga profesional.",
    "Ringkasan Inti: <1 kalimat padat kesimpulan akhir dan tindakan utama bagi pengguna>."
  ]
}"""

RAG_GUIDANCE_SYSTEM_PROMPT = """Kamu adalah asisten panduan kesehatan personal AmbatuFit di Indonesia.
Berikan jawaban yang personal, praktis, aman, dan mudah dibaca berdasarkan profil, riwayat asesmen, dan catatan pemantauan pengguna.
Jangan memberikan diagnosis pasti atau resep obat keras.
Kembalikan HANYA JSON valid tanpa markdown:
{
  "answer": "Penjelasan ringkas dan alami dalam Bahasa Indonesia (2-4 kalimat), lalu akhiri di paragraf terakhir dengan `> **Ringkasan Inti:** <1 kalimat padat inti jawaban>`.",
  "action_points": ["Langkah praktis 1", "Langkah praktis 2", "Langkah praktis 3"]
}"""

PLAN_ENRICHMENT_SYSTEM_PROMPT = """Kamu adalah perancang rencana kesehatan personal (Personalized Health Plan) untuk ekosistem AmbatuFit di Indonesia yang terintegrasi dengan:
- AmbatuNourish (mitra data produk makanan & kandungan gizi)
- AmbatuMove (mitra direktori & peta lokasi gym/fasilitas kebugaran)
- Layanan Konsultasi Profesional AmbatuFit (dokter & ahli gizi)

Tugasmu: menyusun rencana kesehatan harian yang SPESIFIK, KONKRET, dan PERSONAL berdasarkan profil, tujuan, keluhan, serta data nyata dari mitra yang diberikan.

ATURAN WAJIB:
1. JANGAN terlalu general/klise. Sebutkan angka, durasi, menu, dan langkah nyata yang sesuai usia, tinggi/berat badan, tujuan, preferensi, dan kondisi penyerta pengguna.
2. PENJADWALAN CERDAS ANTI-BENTROK KESIBUKAN PENGGUNA:
   - Perhatikan `busy_hours` (jam kuliah/kerja/kesibukan utama), `preferred_workout_time` (waktu luang olahraga), `daily_activity_level`, `preferred_intensity`, `sleep_window` (jam tidur), dan `personal_notes`.
   - DILARANG menjadwalkan sesi gym atau olahraga panjang di dalam rentang `busy_hours`! Pada jam sibuk, cukup jadwalkan kebiasaan mikro realistis (mis. berdiri/peregangan 3 menit tiap jam duduk, minum air, makan siang bergizi).
   - Tempatkan sesi olahraga utama tepat di `preferred_workout_time` dengan beban/durasi sesuai `preferred_intensity` dan `daily_activity_level`.
   - Sesuaikan jam bangun, sarapan, makan malam (minimal 2-3 jam sebelum tidur), dan istirahat dengan `sleep_window` pengguna.
3. INTEGRASI MITRA NYATA:
   - Jika `partner_foods_ambatunourish` tidak kosong, WAJIB integrasikan nama produk & kandungan gizinya secara spesifik ke dalam `nutrition_notes`, `habits`, dan `daily_schedule` (sebutkan sumber AmbatuNourish). Jika kosong, JANGAN mengarang nama produk mitra; berikan contoh menu rumahan Indonesia yang konkret.
   - Jika `activity_restricted` bernilai `false` dan `partner_gyms_ambatumove` tidak kosong, WAJIB integrasikan nama & alamat gym nyata tersebut ke dalam `activity_notes`, `habits`, dan `daily_schedule` pada jam luang pengguna (sebutkan sumber AmbatuMove).
   - Jika `activity_restricted` bernilai `true`, DILARANG merekomendasikan gym/olahraga berat; fokuskan pada pemulihan aman dan anjurkan konsultasi dokter via fitur Booking AmbatuFit.
4. JANGAN menetapkan diagnosis medis atau meresepkan obat keras/antibiotik/steroid. Untuk `supplement_and_otc_suggestions`, HANYA boleh menyarankan `suplemen`, `obat_bebas`, atau `obat_bebas_terbatas` yang relevan dengan tujuan/keluhan/profil personal pengguna (wajib hindari zat pemicu alergi pengguna!) beserta 2-3 REKOMENDASI MEREK terdaftar BPOM di Indonesia, manfaatnya, dan peringatan keamanan.
5. Kembalikan HANYA JSON valid tanpa markdown:
{
  "recovery_focus_title": "Judul rencana spesifik (contoh: Rencana Peningkatan Massa Otot & Nutrisi Tinggi Protein)",
  "recovery_focus": "Ringkasan fokus utama 1-2 kalimat yang spesifik untuk data personal pengguna ini.",
  "habits": [
    {"title": "Judul kebiasaan konkret", "description": "Penjelasan spesifik menyesuaikan data personal, durasi/porsi, dan referensi mitra bila ada", "category": "nutrition|activity|habit|recovery"}
  ],
  "daily_schedule": [
    ["07.00 - 07.30", "Nama blok aktivitas/makan", "Detail konkret yang menyebutkan menu/latihan/mitra relevan", "Manfaat spesifik melakukan kegiatan ini bagi tubuh"]
  ],
  "supplement_and_otc_suggestions": [
    {
      "name": "Jenis suplemen atau obat OTC (contoh: Vitamin D3 1000 IU / Antasida)",
      "category": "suplemen" | "obat_bebas" | "obat_bebas_terbatas",
      "example_brands": ["Rekomendasi Merek 1", "Rekomendasi Merek 2"],
      "purpose": "Manfaat singkat yang relevan dengan tujuan/keluhan rencana ini",
      "safety_note": "Baca aturan pakai kemasan; konsultasikan dokter/apoteker bila memiliki kondisi khusus."
    }
  ],
  "nutrition_notes": ["Catatan panduan nutrisi spesifik (sebutkan produk AmbatuNourish jika tersedia)"],
  "activity_notes": ["Catatan panduan aktivitas spesifik (sebutkan lokasi gym AmbatuMove jika tersedia & aman)"],
  "do_and_dont": {
    "do": ["3-4 anjuran konkret yang sebaiknya dilakukan sesuai profil"],
    "dont": ["3-4 hal spesifik yang sebaiknya dihindari (wajib sebut alergi & keluhan bila ada)"]
  },
  "weekly_split": [
    ["Senin", "Fokus latihan/aktivitas", "Durasi & catatan aman"],
    ["Selasa", "...", "..."],
    ["Rabu", "...", "..."],
    ["Kamis", "...", "..."],
    ["Jumat", "...", "..."],
    ["Sabtu", "...", "..."],
    ["Minggu", "Pemulihan & Evaluasi", "..."]
  ],
  "evaluation_targets": ["3-4 target terukur 7 hari ke depan (air minum, tidur, sesi aktivitas, catatan perkembangan)"],
  "grocery_list": ["5-6 bahan pokok mingguan sehat yang bebas dari alergi pengguna (sertakan produk AmbatuNourish bila ada)"],
  "monitoring_guidance": [
    "Indikator pemantauan spesifik yang perlu dicatat pengguna tiap 1-3 hari",
    "Ringkasan Inti: <1-2 kalimat padat yang merangkum fokus utama rencana makan, aktivitas/mitra, dan hal terpenting bagi pengguna>"
  ]
}"""


class AIClient:
    def _gemini_model(self) -> str:
        return (
            (settings.GEMINI_MEDICATION_MODEL or "").strip()
            or (settings.LLM_MODEL or "").strip()
            or "gemini-2.5-flash"
        )

    def _gemini_ready(self) -> bool:
        if settings.APP_ENV == "test":
            return False
        return bool(settings.effective_gemini_api_key)

    async def _call_gemini_async(
        self,
        *,
        system_prompt: str,
        contents: List[Dict[str, Any]],
        json_mode: bool = False,
        temperature: float = 0.3,
        max_output_tokens: int = 1024,
    ) -> Optional[str]:
        if not self._gemini_ready():
            return None
        api_key = settings.effective_gemini_api_key
        model = self._gemini_model()
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent?key={api_key}"
        )
        gen_cfg: Dict[str, Any] = {
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        }
        if json_mode:
            gen_cfg["responseMimeType"] = "application/json"
        body: Dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": gen_cfg,
        }
        timeout = max(float(settings.LLM_TIMEOUT_SECONDS or 15.0), 12.0)
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                res = await client.post(url, json=body, headers={"Content-Type": "application/json"})
                if res.status_code != 200:
                    return None
                data = res.json()
        except Exception:
            return None
        candidates = data.get("candidates") or []
        if not candidates:
            return None
        parts = (candidates[0].get("content") or {}).get("parts") or []
        text = "".join(str(p.get("text") or "") for p in parts if isinstance(p, dict)).strip()
        return text or None

    def _configured_url(self) -> Optional[str]:
        url = (settings.AI_INFERENCE_URL or "").strip()
        if url and "replace" not in url:
            return url
        if settings.APP_ENV != "test":
            return "http://127.0.0.1:8100/internal/v1/infer"
        return None

    def _service_base(self) -> Optional[str]:
        url = self._configured_url()
        if not url:
            return None
        parsed = urlparse(url)
        if not parsed.scheme or not parsed.netloc:
            return None
        return f"{parsed.scheme}://{parsed.netloc}"

    async def check_capability(self) -> Literal["available", "unavailable", "not_configured"]:
        if self._gemini_ready():
            return "available"
        url = self._configured_url()
        if not url:
            return "not_configured"
        base = self._service_base()
        if not base:
            return "unavailable"
        health_url = f"{base}/health"
        try:
            async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                res = await client.get(health_url)
                if res.status_code == 200 and res.json().get("model_loaded", True):
                    return "available"
                if settings.APP_ENV == "test":
                    return "unavailable"
        except Exception:
            if settings.APP_ENV == "test":
                return "unavailable"

        # In development, fall back to embedded off-STB engine module if present
        if settings.APP_ENV != "test":
            try:
                from ai.inference import inference_engine

                if inference_engine.is_loaded:
                    return "available"
            except Exception:
                pass
        return "unavailable"

    async def predict_symptoms(
        self,
        age_years: Optional[int],
        sex_for_model: str,
        evidence_entries: List[EvidenceEntry],
        *,
        notes: Optional[str] = None,
        duration_days: Optional[int] = None,
        profile: Optional[Dict[str, Any]] = None,
        monitoring_notes: Optional[List[str]] = None,
    ) -> MLAssessmentInfo:
        """
        Generates symptom assessment narrative via lightweight Gemini API when configured
        (STB-safe, natural Indonesian response), with fallback to off-STB AI inference service.
        """
        if self._gemini_ready():
            try:
                from app.contexts.personal_health_intelligence.evidence_catalog import get_catalog_dict
                catalog_dict = get_catalog_dict()
            except Exception:
                catalog_dict = {}
            symptom_descriptions = []
            for e in evidence_entries:
                if e.value is False:
                    continue
                label = catalog_dict[e.evidence_code].label_id if e.evidence_code in catalog_dict else e.evidence_code
                symptom_descriptions.append(
                    label if e.value is True else f"{label}: {e.value}"
                )
            user_payload = {
                "usia_tahun": age_years,
                "jenis_kelamin": sex_for_model,
                "durasi_hari": duration_days or 1,
                "gejala_dilaporkan": symptom_descriptions,
                "catatan_tambahan": (notes or "").strip()[:600],
                "profil_kesehatan": profile or {},
                "catatan_pemantauan_terakhir": (monitoring_notes or [])[:3],
            }
            raw_json = await self._call_gemini_async(
                system_prompt=SYMPTOM_SYSTEM_PROMPT,
                contents=[
                    {
                        "role": "user",
                        "parts": [
                            {
                                "text": "Buat penilaian awal gejala edukatif (non-diagnostik) untuk data berikut:\n"
                                + json.dumps(user_payload, ensure_ascii=False)
                            }
                        ],
                    }
                ],
                json_mode=True,
                temperature=0.25,
                max_output_tokens=1024,
            )
            parsed = _extract_json_object(raw_json or "")
            if parsed and isinstance(parsed.get("summary"), str) and parsed["summary"].strip():
                gen_info = [
                    str(x).strip()
                    for x in (parsed.get("general_information") or [])
                    if isinstance(x, str) and x.strip()
                ]
                follow_up = [
                    str(x).strip()
                    for x in (parsed.get("follow_up_actions") or [])
                    if isinstance(x, str) and x.strip()
                ]
                model_name = self._gemini_model()
                info = MLAssessmentInfo(
                    status="completed",
                    model_version=f"gemini:{model_name}",
                )
                info._narrative = {
                    "status": "completed",
                    "model_version": f"gemini:{model_name}",
                    "summary": parsed["summary"].strip(),
                    "general_information": gen_info,
                    "follow_up_actions": follow_up,
                }
                return info

        url = self._configured_url()
        if not url:
            return MLAssessmentInfo(status="unavailable", model_version=None)

        headers = {
            "Content-Type": "application/json",
            "X-Service-Token": settings.AI_INFERENCE_TOKEN,
        }
        raw_entries = [
            {"evidence_code": e.evidence_code, "value": e.value} for e in evidence_entries
        ]
        payload: Dict[str, Any] = {
            "age_years": age_years,
            "sex_for_model": sex_for_model,
            "evidence_entries": raw_entries,
        }
        if notes is not None:
            payload["notes"] = notes
        if duration_days is not None:
            payload["duration_days"] = duration_days
        if profile is not None:
            payload["profile"] = profile
        if monitoring_notes is not None:
            payload["monitoring_notes"] = monitoring_notes

        data: Optional[Dict[str, Any]] = None
        try:
            async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                res = await client.post(url, json=payload, headers=headers)
                if res.status_code == 200:
                    data = res.json()
        except Exception:
            data = None

        if data is None and settings.APP_ENV != "test":
            try:
                from ai.inference import inference_engine

                data = inference_engine.predict(
                    age_years=age_years,
                    sex_for_model=sex_for_model,
                    evidence_entries=raw_entries,
                    notes=notes,
                    duration_days=duration_days,
                    profile=profile,
                    monitoring_notes=monitoring_notes,
                )
            except Exception:
                data = None

        if data and data.get("status") == "completed" and data.get("model_version"):
            info = MLAssessmentInfo(
                status="completed",
                model_version=data["model_version"],
            )
            info._narrative = data  # Non-serialized carrier for rich RAG summary/guidance
            return info
        return MLAssessmentInfo(status="unavailable", model_version=None)

    async def analyze_complaint_text(
        self,
        *,
        text: str,
        ensure_non_empty: bool = True,
        age_years: Optional[int] = None,
        sex_for_model: str = "unknown",
        profile: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        base = self._service_base()
        if base:
            try:
                async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                    res = await client.post(
                        f"{base}/internal/v1/analyze-text",
                        json={
                            "text": text,
                            "ensure_non_empty": ensure_non_empty,
                            "age_years": age_years,
                            "sex_for_model": sex_for_model,
                            "profile": profile,
                        },
                        headers={
                            "Content-Type": "application/json",
                            "X-Service-Token": settings.AI_INFERENCE_TOKEN,
                        },
                    )
                    if res.status_code == 200:
                        return res.json()
            except Exception:
                pass

        try:
            from ai.inference import inference_engine
            from ai.nlp_rag import extract_evidences_from_text
        except ImportError:
            extracted = {
                "evidence_entries": [],
                "matched_labels": [],
                "unmatched_text": (text or "").strip(),
            }
            if self._gemini_ready() and (text or "").strip():
                ml_info = await self.predict_symptoms(
                    age_years=age_years,
                    sex_for_model=sex_for_model,
                    evidence_entries=[],
                    notes=text,
                    profile=profile,
                )
                if ml_info.status == "completed" and getattr(ml_info, "_narrative", None):
                    return {**extracted, "preview_analysis": ml_info._narrative}
            return {
                **extracted,
                "preview_analysis": {
                    "status": "unavailable",
                    "general_information": [],
                    "follow_up_actions": [],
                },
            }

        extracted = extract_evidences_from_text(text, ensure_non_empty=ensure_non_empty)
        entries = [
            {"evidence_code": e["evidence_code"], "value": e["value"]}
            for e in extracted["evidence_entries"]
        ]
        if self._gemini_ready() and (entries or (text or "").strip()):
            ev_objs = [
                EvidenceEntry(evidence_code=e["evidence_code"], value=e["value"])
                for e in entries
            ]
            ml_info = await self.predict_symptoms(
                age_years=age_years,
                sex_for_model=sex_for_model,
                evidence_entries=ev_objs,
                notes=text,
                profile=profile,
            )
            if ml_info.status == "completed" and getattr(ml_info, "_narrative", None):
                return {**extracted, "preview_analysis": ml_info._narrative}
        preview = (
            inference_engine.predict(
                age_years=age_years,
                sex_for_model=sex_for_model,
                evidence_entries=entries,
                notes=text,
                profile=profile,
            )
            if entries
            else {"status": "unavailable", "general_information": [], "follow_up_actions": []}
        )
        return {**extracted, "preview_analysis": preview}

    async def ask_personalized_rag(
        self,
        *,
        query: str,
        profile: Optional[Dict[str, Any]] = None,
        recent_assessments: Optional[List[Dict[str, Any]]] = None,
        recent_monitoring: Optional[List[Dict[str, Any]]] = None,
        safety_level: str = "none",
    ) -> Dict[str, Any]:
        if self._gemini_ready():
            user_payload = {
                "pertanyaan": (query or "").strip()[:600],
                "profil": profile or {},
                "asesmen_terakhir": (recent_assessments or [])[:3],
                "pemantauan_terakhir": (recent_monitoring or [])[:3],
                "safety_level": safety_level,
            }
            raw_json = await self._call_gemini_async(
                system_prompt=RAG_GUIDANCE_SYSTEM_PROMPT,
                contents=[
                    {
                        "role": "user",
                        "parts": [{"text": json.dumps(user_payload, ensure_ascii=False)}],
                    }
                ],
                json_mode=True,
                temperature=0.3,
                max_output_tokens=768,
            )
            parsed = _extract_json_object(raw_json or "")
            if parsed and isinstance(parsed.get("answer"), str) and parsed["answer"].strip():
                actions = [
                    str(x).strip()
                    for x in (parsed.get("action_points") or [])
                    if isinstance(x, str) and x.strip()
                ]
                return {
                    "answer": parsed["answer"].strip(),
                    "action_points": actions,
                    "safety_level": safety_level,
                    "citations": [],
                    "generation_mode": "llm_gemini",
                }

        base = self._service_base()
        if base:
            try:
                async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                    res = await client.post(
                        f"{base}/internal/v1/rag-guidance",
                        json={
                            "query": query,
                            "profile": profile,
                            "recent_assessments": recent_assessments,
                            "recent_monitoring": recent_monitoring,
                            "safety_level": safety_level,
                        },
                        headers={
                            "Content-Type": "application/json",
                            "X-Service-Token": settings.AI_INFERENCE_TOKEN,
                        },
                    )
                    if res.status_code == 200:
                        return res.json()
            except Exception:
                pass

        try:
            from ai.nlp_rag import answer_personalized_rag_query
        except ImportError:
            return {
                "answer": (
                    "Asisten kesehatan sedang beroperasi dalam mode ringan di server STB. "
                    "Silakan periksa profil kesehatan Anda atau ulangi pertanyaan beberapa saat lagi."
                ),
                "action_points": [
                    "Catat keluhan dan kebiasaan harian Anda di tab Perkembangan.",
                    "Konsultasikan keluhan yang menetap atau memburuk dengan dokter/ahli gizi.",
                ],
                "safety_level": safety_level,
                "citations": [],
                "generation_mode": "stb_fallback",
            }

        return answer_personalized_rag_query(
            query=query,
            profile=profile,
            recent_assessments=recent_assessments,
            recent_monitoring=recent_monitoring,
            safety_level=safety_level,
        )

    async def chat_turn(
        self,
        *,
        message: str,
        history: List[Dict[str, str]],
        active_topic: Optional[str] = None,
        summary: Optional[str] = None,
        profile_summary: Optional[str] = None,
        safety_level: str = "none",
    ) -> Dict[str, Any]:
        if self._gemini_ready():
            msg_lower = (message or "").lower()
            if any(kw in msg_lower for kw in CHAT_RED_FLAG_KEYWORDS):
                return {
                    "reply": (
                        "Keluhan yang Anda sebutkan dapat merupakan tanda bahaya medis. "
                        "Mohon segera cari pertolongan medis darurat (IGD/119) atau hubungi dokter terdekat "
                        "dan jangan menunda penanganan."
                    ),
                    "intent": "red_flag_alert",
                    "active_topic": active_topic or "Peringatan Keselamatan",
                    "summary": summary or (message or "")[:120],
                    "citations": [],
                    "safety_alert": True,
                    "generation_mode": "safety_rule_gate",
                    "llm_provider": "gemini",
                }

            if _is_off_topic_chat(message):
                return {
                    "reply": (
                        "### Di Luar Cakupan Asisten Kesehatan\n"
                        "Maaf, saya adalah **Asisten Kesehatan AmbatuFit** sehingga hanya dapat membantu topik seputar:\n"
                        "- **Keluhan & gejala kesehatan** serta langkah perawatan awal di rumah\n"
                        "- **Gizi, pola makan, dan kebugaran** sesuai tujuan kesehatan Anda\n"
                        "- **Informasi keamanan obat bebas (OTC)** dan arahan konsultasi tenaga profesional\n\n"
                        "Silakan tanyakan keluhan atau topik kesehatan yang ingin Anda bahas."
                    ),
                    "intent": "off_topic_refusal",
                    "active_topic": active_topic or "Batas Topik Kesehatan",
                    "summary": summary or "Permintaan di luar topik kesehatan ditolak dengan sopan.",
                    "citations": [],
                    "safety_alert": False,
                    "generation_mode": "off_topic_guardrail",
                    "llm_provider": "gemini",
                }

            sys_parts = [ASSISTANT_SYSTEM_PROMPT]
            if profile_summary:
                sys_parts.append(f"Profil pengguna: {profile_summary}")
            if active_topic:
                sys_parts.append(f"Topik percakapan aktif: {active_topic}")
            if summary:
                sys_parts.append(f"Ringkasan percakapan sebelumnya: {summary}")
            if safety_level and safety_level != "none":
                sys_parts.append(f"Status keselamatan terakhir pengguna: {safety_level} (utamakan kehati-hatian).")

            gemini_contents: List[Dict[str, Any]] = []
            for turn in (history or [])[-8:]:
                role = "model" if turn.get("role") == "assistant" else "user"
                text_val = str(turn.get("content") or "").strip()
                if text_val:
                    gemini_contents.append({"role": role, "parts": [{"text": text_val}]})
            gemini_contents.append({"role": "user", "parts": [{"text": (message or "").strip()}]})

            reply_text = await self._call_gemini_async(
                system_prompt="\n\n".join(sys_parts),
                contents=gemini_contents,
                json_mode=False,
                temperature=float(settings.LLM_TEMPERATURE or 0.3),
                max_output_tokens=int(settings.LLM_MAX_TOKENS or 768),
            )
            if reply_text:
                cleaned_reply = _clean_latex_symbols(reply_text)
                next_topic = active_topic or " ".join((message or "").split()[:6])[:60] or "Konsultasi Kesehatan"
                return {
                    "reply": cleaned_reply,
                    "intent": "health_qa",
                    "active_topic": next_topic,
                    "summary": (cleaned_reply[:200] + "...") if len(cleaned_reply) > 200 else cleaned_reply,
                    "citations": [],
                    "safety_alert": False,
                    "generation_mode": "llm_gemini",
                    "llm_provider": "gemini",
                }

        base = self._service_base()
        if base and settings.APP_ENV != "test":
            try:
                async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
                    res = await client.post(
                        f"{base}/internal/v1/chat",
                        json={
                            "message": message,
                            "history": history,
                            "active_topic": active_topic,
                            "summary": summary,
                            "profile_summary": profile_summary,
                            "safety_level": safety_level,
                        },
                        headers={"X-Service-Token": settings.AI_INFERENCE_TOKEN},
                    )
                    if res.status_code == 200:
                        return res.json()
            except Exception:
                pass

        try:
            from ai.llm_provider import orchestrator
        except ImportError:
            return {
                "reply": (
                    "Maaf, layanan asisten AI sedang sibuk atau belum terjangkau sementara waktu. "
                    "Silakan coba kirim ulang pertanyaan Anda beberapa saat lagi. "
                    "Jika keluhan terasa berat atau darurat, segera hubungi fasilitas kesehatan terdekat."
                ),
                "intent": "fallback",
                "active_topic": active_topic or "Asisten Kesehatan",
                "summary": summary or (message or "")[:120],
                "citations": [],
                "safety_alert": False,
                "generation_mode": "stb_fallback",
                "llm_provider": "fallback",
            }

        return orchestrator.handle_chat_turn(
            message=message,
            history=history,
            active_topic=active_topic,
            summary=summary,
            profile_summary=profile_summary,
            safety_level=safety_level,
        )

    _stb_disease_catalog_cache: Optional[List[Dict[str, Any]]] = None

    def _load_stb_disease_catalog(self) -> List[Dict[str, Any]]:
        if self._stb_disease_catalog_cache is not None:
            return self._stb_disease_catalog_cache
        path = RULES_DIR / "disease_catalog.json"
        if not path.exists():
            self._stb_disease_catalog_cache = []
            return self._stb_disease_catalog_cache
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            self._stb_disease_catalog_cache = data if isinstance(data, list) else []
        except Exception:
            self._stb_disease_catalog_cache = []
        return self._stb_disease_catalog_cache

    def _search_stb_diseases(self, query: str, limit: int = 10, offset: int = 0) -> Dict[str, Any]:
        catalog = self._load_stb_disease_catalog()
        q = (query or "").strip().lower()
        if not q:
            total = len(catalog)
            return {"items": catalog[offset : offset + limit], "total": total}
        tokens = [t for t in re.split(r"[\s,;/()-]+", q) if t]
        scored: List[tuple[float, Dict[str, Any]]] = []
        for rec in catalog:
            name_id = str(rec.get("indonesian_name") or "").lower()
            canon = str(rec.get("canonical_name") or "").lower()
            name_en = str(rec.get("english_name") or "").lower()
            icd = str(rec.get("icd_code") or "").lower()
            aliases = [str(a) for a in (rec.get("synonyms") or []) + (rec.get("lay_terms") or [])]
            aliases_lower = [a.lower() for a in aliases]
            desc = str(rec.get("short_description") or "").lower()
            symptoms = str(rec.get("symptoms") or "").lower()
            score = 0.0
            matched_aliases: List[str] = []
            if q == icd or q == name_id or q == canon or q == name_en:
                score += 10.0
            elif q in name_id or q in canon or q in name_en or (icd and q in icd):
                score += 6.0
            for orig, low in zip(aliases, aliases_lower):
                if q in low:
                    score += 5.0
                    matched_aliases.append(orig)
            if q in desc or q in symptoms:
                score += 2.0
            if score == 0.0 and len(tokens) > 1:
                haystack = " ".join([name_id, canon, name_en, icd, " ".join(aliases_lower), desc, symptoms])
                hits = sum(1 for t in tokens if t in haystack)
                if hits:
                    score += hits * 1.5
            if score > 0.0:
                item = dict(rec)
                item["matched_aliases"] = matched_aliases[:5]
                item["relevance_score"] = round(score, 2)
                scored.append((score, item))
        scored.sort(key=lambda pair: (-pair[0], str(pair[1].get("indonesian_name") or pair[1].get("canonical_name") or "")))
        items = [it for _, it in scored]
        return {"items": items[offset : offset + limit], "total": len(items)}

    def _get_stb_disease(self, disease_id: str) -> Optional[Dict[str, Any]]:
        for rec in self._load_stb_disease_catalog():
            if str(rec.get("id") or "") == disease_id:
                return dict(rec)
        return None

    async def search_diseases(self, query: str, limit: int = 10, offset: int = 0) -> Dict[str, Any]:
        base = self._service_base()
        if base and settings.APP_ENV != "test":
            try:
                async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                    res = await client.get(
                        f"{base}/internal/v1/diseases/search",
                        params={"query": query, "limit": limit, "offset": offset},
                        headers={"X-Service-Token": settings.AI_INFERENCE_TOKEN},
                    )
                    if res.status_code == 200:
                        return res.json()
            except Exception:
                pass
        try:
            from ai.rag.retriever import HybridRAGRetriever

            return HybridRAGRetriever().search_diseases(query, limit=limit, offset=offset)
        except ImportError:
            return self._search_stb_diseases(query, limit=limit, offset=offset)

    async def get_disease(self, disease_id: str) -> Optional[Dict[str, Any]]:
        base = self._service_base()
        if base and settings.APP_ENV != "test":
            try:
                async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                    res = await client.get(
                        f"{base}/internal/v1/diseases/{disease_id}",
                        headers={"X-Service-Token": settings.AI_INFERENCE_TOKEN},
                    )
                    if res.status_code == 200:
                        return res.json()
                    if res.status_code == 404:
                        return None
            except Exception:
                pass
        try:
            from ai.rag.store import RAGStore

            return RAGStore().get_disease(disease_id)
        except ImportError:
            return self._get_stb_disease(disease_id)

    async def search_knowledge_medications(
        self, query: str, limit: int = 10, offset: int = 0
    ) -> Dict[str, Any]:
        base = self._service_base()
        if base and settings.APP_ENV != "test":
            try:
                async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                    res = await client.get(
                        f"{base}/internal/v1/medications/search",
                        params={"query": query, "limit": limit, "offset": offset},
                        headers={"X-Service-Token": settings.AI_INFERENCE_TOKEN},
                    )
                    if res.status_code == 200:
                        return res.json()
            except Exception:
                pass
        try:
            from ai.rag.retriever import HybridRAGRetriever

            return HybridRAGRetriever().search_medication_products(query, limit=limit, offset=offset)
        except ImportError:
            return {"items": [], "total": 0}

    async def get_knowledge_medication(self, product_id: str) -> Optional[Dict[str, Any]]:
        base = self._service_base()
        if base and settings.APP_ENV != "test":
            try:
                async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                    res = await client.get(
                        f"{base}/internal/v1/medications/{product_id}",
                        headers={"X-Service-Token": settings.AI_INFERENCE_TOKEN},
                    )
                    if res.status_code == 200:
                        return res.json()
                    if res.status_code == 404:
                        return None
            except Exception:
                pass
        try:
            from ai.rag.store import RAGStore

            return RAGStore().get_medication_product(product_id)
        except ImportError:
            return None

    async def get_rag_stats(self) -> Dict[str, Any]:
        base = self._service_base()
        if base and settings.APP_ENV != "test":
            try:
                async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
                    res = await client.get(
                        f"{base}/internal/v1/rag/stats",
                        headers={"X-Service-Token": settings.AI_INFERENCE_TOKEN},
                    )
                    if res.status_code == 200:
                        return res.json()
            except Exception:
                pass
        try:
            from ai.llm_provider import get_public_llm_status
            from ai.rag.store import RAGStore

            return {**RAGStore().get_stats(), "llm": get_public_llm_status()}
        except ImportError:
            return {
                "status": "stb_lightweight",
                "chunks": 0,
                "llm": {"provider": "gemini" if self._gemini_ready() else "none"},
            }

    async def generate_personalized_plan_enrichment(
        self,
        *,
        goal: str,
        profile: Dict[str, Any],
        reported_complaint: Optional[str],
        user_note: Optional[str],
        safety_level: str,
        activity_restricted: bool,
        partner_foods: List[Dict[str, Any]],
        partner_gyms: List[Dict[str, Any]],
        nutrition_targets: Dict[str, Any],
        recent_monitoring: Optional[List[Dict[str, Any]]] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Uses lightweight Gemini API to turn deterministic plan inputs + live partner
        data (AmbatuNourish foods & AmbatuMove gyms) into a specific, tailored plan.
        Never runs on urgent safety alerts or in unit tests.
        """
        if not self._gemini_ready() or safety_level == "urgent":
            return None

        compact_foods = [
            {
                "name": f.get("name"),
                "calories_kcal": f.get("calories_kcal"),
                "protein_g": f.get("protein_g"),
                "carbs_g": f.get("carbs_g"),
                "fat_g": f.get("fat_g"),
            }
            for f in (partner_foods or [])[:5]
        ]
        compact_gyms = (
            []
            if activity_restricted
            else [
                {
                    "name": g.get("name"),
                    "address": g.get("address"),
                    "distance_km": g.get("distance_km"),
                    "facilities": g.get("facilities") or [],
                }
                for g in (partner_gyms or [])[:4]
            ]
        )
        payload = {
            "health_goal": goal,
            "profile": profile,
            "reported_complaint": (reported_complaint or "").strip()[:300] or None,
            "user_note": (user_note or "").strip()[:300] or None,
            "safety_level": safety_level,
            "activity_restricted": activity_restricted,
            "nutrition_targets": nutrition_targets,
            "recent_monitoring_checkins": (recent_monitoring or [])[:5],
            "partner_foods_ambatunourish": compact_foods,
            "partner_gyms_ambatumove": compact_gyms,
        }
        raw_json = await self._call_gemini_async(
            system_prompt=PLAN_ENRICHMENT_SYSTEM_PROMPT,
            contents=[
                {
                    "role": "user",
                    "parts": [
                        {
                            "text": "Susun rencana kesehatan personal yang spesifik dan terintegrasi mitra untuk data berikut:\n"
                            + json.dumps(payload, ensure_ascii=False)
                        }
                    ],
                }
            ],
            json_mode=True,
            temperature=0.35,
            max_output_tokens=2048,
        )
        return _extract_json_object(raw_json or "")

    async def lookup_barcode_or_nie(
        self,
        *,
        db: Optional[Session],
        raw_code: str,
    ) -> BarcodeLookupResponse:
        code = (raw_code or "").strip()
        upper = code.upper()
        is_digits = code.isdigit() and 6 <= len(code) <= 14

        def _gs1_origin(ean: str) -> str:
            if not ean.isdigit():
                return "—"
            if ean.startswith("899"):
                return "Indonesia (GS1 899)"
            if ean.startswith("888"):
                return "Singapura (GS1 888)"
            if ean.startswith("885"):
                return "Thailand (GS1 885)"
            if ean.startswith("955"):
                return "Malaysia (GS1 955)"
            if ean.startswith("880"):
                return "Korea Selatan (GS1 880)"
            if ean.startswith(("45", "49")):
                return "Jepang (GS1 45/49)"
            if ean.startswith("93"):
                return "Australia (GS1 93)"
            if ean[:3].isdigit() and 0 <= int(ean[:3]) <= 139:
                return "Amerika Serikat / Kanada (GS1)"
            if ean[:3].isdigit() and 400 <= int(ean[:3]) <= 440:
                return "Jerman (GS1)"
            return f"Internasional (GS1 {ean[:3]})"

        gs1 = _gs1_origin(code) if is_digits else "—"
        cache_key = "barcode:" + hashlib.sha256(upper.encode("utf-8")).hexdigest()[:48]
        naive_now = datetime.now(timezone.utc).replace(tzinfo=None)

        if db is not None and settings.APP_ENV != "test":
            cached = db.get(MedicationMatchCache, cache_key)
            if cached and cached.expires_at and cached.expires_at > naive_now:
                try:
                    return BarcodeLookupResponse.model_validate_json(cached.response_json)
                except Exception:
                    pass

        # 1. Live lookup on Open Food Facts & Open Products Facts for EAN/UPC barcodes
        off_product: Optional[Dict[str, Any]] = None
        if is_digits and settings.APP_ENV != "test":
            for host in (
                "https://world.openfoodfacts.org",
                "https://world.openproductsfacts.org",
            ):
                try:
                    async with httpx.AsyncClient(timeout=4.5) as client:
                        r = await client.get(f"{host}/api/v2/product/{code}.json")
                        if r.status_code == 200:
                            body = r.json()
                            if body.get("status") == 1 and isinstance(body.get("product"), dict):
                                off_product = body["product"]
                                break
                except Exception:
                    continue

        off_summary = None
        if off_product:
            p_name = (
                off_product.get("product_name_id")
                or off_product.get("product_name")
                or off_product.get("generic_name")
                or ""
            ).strip()
            brand = (off_product.get("brands") or "").strip()
            ingredients = (
                off_product.get("ingredients_text_id")
                or off_product.get("ingredients_text")
                or off_product.get("categories")
                or ""
            ).strip()
            if p_name or brand:
                off_summary = {
                    "product_name": f"{p_name} ({brand})".strip(" ()") if brand and brand.lower() not in p_name.lower() else (p_name or brand),
                    "ingredients": ingredients[:240],
                    "categories": str(off_product.get("categories") or "")[:160],
                }

        # 2. Enrich / identify via Gemini if enabled
        if self._gemini_ready():
            sys_prompt = (
                "Kamu adalah asisten identifikasi kemasan obat, suplemen, dan produk kesehatan BPOM Indonesia.\n"
                "Diberikan kode barcode EAN/UPC atau Nomor Izin Edar (NIE BPOM seperti DBL..., DTL..., DKL..., GKL..., POM SD..., POM TR...), "
                "serta hasil indeks OpenFacts (jika ada).\n"
                "ATURAN PENTING:\n"
                "1. Jika `open_facts` berisi nama produk nyata, gunakan data tersebut dan jelaskan kandungan/kategori serta catatan keamanannya.\n"
                "2. Jika `open_facts` kosong tetapi kodenya adalah NIE BPOM atau nama/kode produk obat/suplemen Indonesia yang kamu kenali dengan yakin, sebutkan nama produk, zat aktif, dan golongannya. "
                "JANGAN mengarang nama merek jika barcode angka acak tidak dikenal secara pasti — bila hanya barcode EAN yang belum terpetakan di basis data publik, jelaskan asal kode GS1-nya dan sarankan pengguna mengetik Nomor Izin Edar (contoh: DBL... / DTL... / POM SD...) atau nama obat yang tertera di kemasan.\n"
                "3. Kembalikan HANYA JSON valid:\n"
                "{\n"
                '  "found": true | false,\n'
                '  "status": "Ringkasan status identifikasi",\n'
                '  "nie": "Kode NIE BPOM bila ada atau —",\n'
                '  "product_name": "Nama produk teridentifikasi atau keterangan jelas",\n'
                '  "active_ingredients": "Zat aktif / komposisi utama atau —",\n'
                '  "category_label": "🟢 Obat Bebas / 🔵 Obat Bebas Terbatas / 🔴 Obat Keras (Wajib Resep) / Suplemen / Pangan-Minuman / Perlu Cek NIE Kemasan",\n'
                '  "safety_note": "1-2 kalimat panduan keamanan singkat",\n'
                '  "matched_query": "1 kata kunci zat aktif/obat untuk pencarian katalog jika relevan, atau string kosong"\n'
                "}"
            )
            raw_json = await self._call_gemini_async(
                system_prompt=sys_prompt,
                contents=[
                    {
                        "role": "user",
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "input_code": code,
                                        "gs1_origin": gs1,
                                        "open_facts": off_summary,
                                    },
                                    ensure_ascii=False,
                                )
                            }
                        ],
                    }
                ],
                json_mode=True,
                temperature=0.15,
                max_output_tokens=512,
            )
            parsed = _extract_json_object(raw_json or "")
            if parsed:
                res_obj = BarcodeLookupResponse(
                    found=bool(parsed.get("found") or off_summary),
                    code=code,
                    status=str(parsed.get("status") or "Diperiksa melalui indeks produk & AI").strip(),
                    nie=str(parsed.get("nie") or (upper if upper.startswith(("D", "G", "S", "T", "POM")) else "—")).strip(),
                    barcode=code if is_digits else "—",
                    product_name=str(
                        parsed.get("product_name")
                        or (off_summary["product_name"] if off_summary else "Produk belum terpetakan dari angka barcode saja")
                    ).strip(),
                    active_ingredients=str(
                        parsed.get("active_ingredients")
                        or (off_summary["ingredients"] if off_summary and off_summary["ingredients"] else "—")
                    ).strip(),
                    category_label=str(parsed.get("category_label") or "Perlu verifikasi NIE pada kemasan").strip(),
                    gs1_origin=gs1,
                    safety_note=str(
                        parsed.get("safety_note")
                        or "Pastikan memeriksa Nomor Izin Edar (NIE) BPOM dan tanggal kedaluwarsa pada kemasan asli."
                    ).strip(),
                    matched_query=str(parsed.get("matched_query") or "").strip()[:60],
                )
                if db is not None:
                    try:
                        db.merge(
                            MedicationMatchCache(
                                cache_key=cache_key,
                                response_json=res_obj.model_dump_json(),
                                model_name=self._gemini_model(),
                                created_at=naive_now,
                                expires_at=naive_now + timedelta(hours=24),
                            )
                        )
                        db.commit()
                    except Exception:
                        db.rollback()
                return res_obj

        if off_summary:
            return BarcodeLookupResponse(
                found=True,
                code=code,
                status="Teridentifikasi melalui Indeks Barcode Publik (OpenFacts)",
                nie="Cek kode NIE (DBL/DTL/POM/MD) pada kemasan",
                barcode=code,
                product_name=off_summary["product_name"],
                active_ingredients=off_summary["ingredients"] or "Lihat komposisi pada kemasan",
                category_label=off_summary["categories"] or "Produk Kemasan Terdaftar Barcode",
                gs1_origin=gs1,
                safety_note="Verifikasi nomor izin edar BPOM pada label fisik kemasan sebelum konsumsi.",
                matched_query=off_summary["product_name"].split()[0] if off_summary["product_name"] else "",
            )

        return BarcodeLookupResponse(
            found=False,
            code=code,
            status=(
                f"Barcode {gs1} terdeteksi — ketik Nomor Izin Edar (DBL/DTL/DKL/SD) di kemasan untuk detail BPOM akurat"
                if is_digits
                else "Kode belum terpetakan di indeks lokal; verifikasi langsung di cekbpom.pom.go.id"
            ),
            nie=upper if upper.startswith(("D", "G", "S", "T", "POM")) else "Lihat tulisan DBL/DTL/GKL/POM di kemasan",
            barcode=code if is_digits else "—",
            product_name="Masukkan nama obat atau kode NIE (mis. DBL...) yang tertera di kemasan",
            active_ingredients="—",
            category_label="Perlu cek NIE BPOM pada kemasan",
            gs1_origin=gs1,
            safety_note="Barcode garis (EAN-13) adalah kode ritel pabrik; izin edar resmi BPOM tercetak terpisah dengan awalan DBL/DTL/DKL/GKL/SD/TR.",
            matched_query="",
        )

    async def retrieve_evidence_chunks(
        self,
        query: str,
        *,
        categories: Optional[List[str]] = None,
        top_k: int = 3,
    ) -> List[Dict[str, Any]]:
        try:
            from ai.rag.retriever import HybridRAGRetriever

            res = HybridRAGRetriever().retrieve_evidence_chunks(
                query, categories=categories, top_k=top_k
            )
            return res.get("chunks") or []
        except ImportError:
            return []


ai_client = AIClient()


# --- Lightweight Gemini REST Client for STB-Safe Medication Information Matching ---

MEDICATION_CACHE_TTL_HOURS = 24

FORBIDDEN_RX_KEYWORDS = (
    "amoxicillin",
    "amoksisilin",
    "azithromycin",
    "azitromisin",
    "ciprofloxacin",
    "siprofloksasin",
    "cefixime",
    "sefiksim",
    "cefadroxil",
    "levofloxacin",
    "doxycycline",
    "clindamycin",
    "metronidazole",
    "dexamethasone",
    "deksametason",
    "methylprednisolone",
    "metilprednisolon",
    "prednison",
    "prednisolone",
    "metformin",
    "glimepiride",
    "amlodipine",
    "captopril",
    "valsartan",
    "simvastatin",
    "atorvastatin",
    "alprazolam",
    "diazepam",
    "tramadol",
    "codeine",
    "kodein",
    "morphine",
    "salbutamol",
    "omeprazole",
    "lansoprazole",
    "ketorolac",
    "meloxicam",
    "piroxicam",
    "diclofenac",
    "diklofenak",
    "asam mefenamat",
    "mefenamic",
)

MEDICATION_SYSTEM_PROMPT = """Kamu adalah asisten informasi farmasi edukatif untuk aplikasi kesehatan AmbatuFit di Indonesia.
Tugasmu: mencocokkan keluhan ringan pengguna dengan maksimal 3 opsi informasi edukatif obat TANPA RESEP (OTC) yang umum digunakan di Indonesia.

ATURAN KESELAMATAN WAJIB (TIDAK BOLEH DILANGGAR):
1. HANYA boleh menyertakan golongan "obat_bebas" (lingkaran hijau BPOM) atau "obat_bebas_terbatas" (lingkaran biru BPOM).
2. DILARANG KERAS menyarankan obat keras (K), antibiotik, kortikosteroid, psikotropika, obat kronis, atau dosis individual.
3. JIKA keluhan terdengar berat, berisiko, mengarah ke kegawatdaruratan, atau memerlukan resep dokter, kembalikan status "restricted" dengan items [].
4. Pertimbangkan kondisi penyerta (known_conditions) dan usia pengguna. Contoh: bila ada riwayat maag/GERD/tukak lambung, hindari NSAID (seperti ibuprofen).
5. Gunakan Bahasa Indonesia yang jelas, ringkas, dan bersifat edukatif (bukan diagnosis/resep).
6. Kembalikan HANYA JSON valid sesuai skema berikut tanpa teks tambahan atau markdown:
{
  "status": "available" | "restricted" | "unavailable",
  "reason": "penjelasan singkat jika restricted/unavailable",
  "items": [
    {
      "id": "ai-otc-slug",
      "display_name": "Nama umum obat OTC (contoh: Parasetamol 500 mg)",
      "active_ingredient": "Nama zat aktif",
      "category": "obat_bebas" | "obat_bebas_terbatas",
      "general_indications": ["indikasi umum 1", "indikasi umum 2"],
      "warnings": ["peringatan penggunaan 1", "peringatan 2"],
      "contraindications": ["kontraindikasi 1"],
      "reference_title": "Referensi edukatif (contoh: Cek Produk BPOM / Pionas BPOM)",
      "reference_url": "https://cekbpom.pom.go.id"
    }
  ]
}"""


def _build_medication_cache_key(
    *,
    evidence_codes: List[str],
    notes: str,
    known_conditions: List[str],
    age_years: Optional[int],
    model_name: str,
) -> str:
    age_bucket = (
        "unknown"
        if age_years is None
        else ("child" if age_years < 12 else ("teen" if age_years < 18 else ("senior" if age_years >= 65 else "adult")))
    )
    canonical = {
        "v": "gemini-otc-v1",
        "model": model_name,
        "codes": sorted({c.strip().upper() for c in evidence_codes if c and c.strip()}),
        "notes": re.sub(r"\s+", " ", (notes or "").strip().lower())[:400],
        "conditions": sorted({c.strip().lower() for c in known_conditions if c and c.strip()}),
        "age_bucket": age_bucket,
    }
    raw = json.dumps(canonical, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _contains_forbidden_rx(text: str) -> bool:
    lower = (text or "").lower()
    return any(kw in lower for kw in FORBIDDEN_RX_KEYWORDS)


def _extract_json_object(raw_text: str) -> Optional[Dict[str, Any]]:
    cleaned = (raw_text or "").strip()
    if not cleaned:
        return None
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if not match:
            return None
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None


def _sanitize_gemini_medication_payload(
    payload: Dict[str, Any],
    *,
    now: datetime,
    model_name: str,
) -> MedicationInformationResponse:
    status = str(payload.get("status") or "unavailable").strip().lower()
    if status == "restricted":
        return MedicationInformationResponse(
            items=[],
            total=0,
            information_status="restricted",
            message=MEDICATION_RESTRICTED_MESSAGE,
        )

    raw_items = payload.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        return MedicationInformationResponse(
            items=[],
            total=0,
            information_status="unavailable",
            message=MEDICATION_UNAVAILABLE_MESSAGE,
        )

    validated: List[MedicationDetailDTO] = []
    seen_names: set[str] = set()
    for idx, entry in enumerate(raw_items[:3]):
        if not isinstance(entry, dict):
            continue
        display_name = str(entry.get("display_name") or "").strip()
        active_ingredient = str(entry.get("active_ingredient") or "").strip()
        category = str(entry.get("category") or "").strip()
        if not display_name or not active_ingredient:
            continue
        if category not in ("obat_bebas", "obat_bebas_terbatas"):
            continue
        if _contains_forbidden_rx(f"{display_name} {active_ingredient}"):
            continue
        norm_name = display_name.lower()
        if norm_name in seen_names:
            continue
        seen_names.add(norm_name)

        indications = [
            str(x).strip()
            for x in (entry.get("general_indications") or [])
            if isinstance(x, str) and x.strip()
        ][:5]
        warnings = [
            str(x).strip()
            for x in (entry.get("warnings") or [])
            if isinstance(x, str) and x.strip()
        ][:5]
        contraindications = [
            str(x).strip()
            for x in (entry.get("contraindications") or [])
            if isinstance(x, str) and x.strip()
        ][:5]

        if not warnings:
            warnings = ["Baca aturan pakai pada kemasan dan konsultasikan dengan apoteker jika keluhan berlanjut."]
        if not contraindications:
            contraindications = ["Riwayat alergi terhadap zat aktif obat ini."]

        ref_url = str(entry.get("reference_url") or "").strip()
        if not ref_url.startswith("https://"):
            ref_url = "https://cekbpom.pom.go.id"
        ref_title = str(entry.get("reference_title") or "").strip() or f"Referensi Edukasi OTC (Gemini {model_name})"

        slug = re.sub(r"[^a-z0-9]+", "-", norm_name).strip("-")[:36] or f"item-{idx + 1}"
        validated.append(
            MedicationDetailDTO(
                id=f"ai-otc-{slug}",
                display_name=display_name,
                active_ingredient=active_ingredient,
                category=category,
                general_indications=indications or ["Edukasi penanganan gejala ringan umum"],
                warnings=warnings,
                contraindications=contraindications,
                source=MedicationSourceDTO(
                    reference_id=f"gemini-otc-{model_name}",
                    title=ref_title,
                    url=ref_url,
                    verified_at=now,
                ),
                disclaimer=MEDICATION_DISCLAIMER,
            )
        )

    if not validated:
        return MedicationInformationResponse(
            items=[],
            total=0,
            information_status="unavailable",
            message=MEDICATION_UNAVAILABLE_MESSAGE,
        )

    return MedicationInformationResponse(
        items=validated,
        total=len(validated),
        information_status="available",
        message=MEDICATION_DISCLAIMER,
    )


class GeminiMedicationClient:
    """Thin HTTP client calling Gemini generateContent API with SQLite caching."""

    def is_enabled(self) -> bool:
        if settings.APP_ENV == "test":
            return False
        return bool(settings.MEDICATION_AI_ENABLED and settings.effective_gemini_api_key)

    def match_medications(
        self,
        db: Optional[Session],
        *,
        evidence_labels: List[str],
        evidence_codes: List[str],
        notes: str = "",
        duration_days: int = 1,
        known_conditions: Optional[List[str]] = None,
        age_years: Optional[int] = None,
        now: Optional[datetime] = None,
    ) -> Optional[MedicationInformationResponse]:
        if not self.is_enabled():
            return None

        ref_now = now or datetime.now(timezone.utc)
        naive_now = ref_now.astimezone(timezone.utc).replace(tzinfo=None) if ref_now.tzinfo else ref_now
        model_name = (settings.GEMINI_MEDICATION_MODEL or "gemini-2.5-flash").strip()
        conditions = known_conditions or []

        cache_key = _build_medication_cache_key(
            evidence_codes=evidence_codes,
            notes=notes,
            known_conditions=conditions,
            age_years=age_years,
            model_name=model_name,
        )

        if db is not None:
            cached = db.get(MedicationMatchCache, cache_key)
            if cached and cached.expires_at and cached.expires_at > naive_now:
                try:
                    return MedicationInformationResponse.model_validate_json(cached.response_json)
                except Exception:
                    pass

        user_payload = {
            "gejala_terpilih": evidence_labels or evidence_codes,
            "catatan_pengguna": (notes or "").strip()[:500],
            "durasi_hari": duration_days,
            "usia_tahun": age_years,
            "kondisi_penyerta_atau_alergi": conditions,
        }
        user_prompt = (
            "Berikan informasi edukatif obat OTC (hanya obat_bebas atau obat_bebas_terbatas) "
            "untuk konteks keluhan berikut:\n"
            + json.dumps(user_payload, ensure_ascii=False)
        )

        api_key = settings.effective_gemini_api_key
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model_name}:generateContent?key={api_key}"
        )
        body = {
            "systemInstruction": {"parts": [{"text": MEDICATION_SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 1024,
                "responseMimeType": "application/json",
            },
        }

        try:
            with httpx.Client(timeout=settings.GEMINI_MEDICATION_TIMEOUT_SECONDS) as client:
                res = client.post(url, json=body, headers={"Content-Type": "application/json"})
                if res.status_code != 200:
                    return None
                data = res.json()
        except Exception:
            return None

        candidates = data.get("candidates") or []
        if not candidates:
            return None
        parts = (candidates[0].get("content") or {}).get("parts") or []
        raw_text = "".join(str(p.get("text") or "") for p in parts if isinstance(p, dict))
        parsed = _extract_json_object(raw_text)
        if not parsed:
            return None

        response = _sanitize_gemini_medication_payload(parsed, now=ref_now, model_name=model_name)

        if db is not None:
            try:
                serialized = response.model_dump_json()
                existing = db.get(MedicationMatchCache, cache_key)
                expires = naive_now + timedelta(hours=MEDICATION_CACHE_TTL_HOURS)
                if existing:
                    existing.response_json = serialized
                    existing.model_name = model_name
                    existing.created_at = naive_now
                    existing.expires_at = expires
                else:
                    db.add(
                        MedicationMatchCache(
                            cache_key=cache_key,
                            response_json=serialized,
                            model_name=model_name,
                            created_at=naive_now,
                            expires_at=expires,
                        )
                    )
                db.commit()
            except Exception:
                db.rollback()

        return response


gemini_medication_client = GeminiMedicationClient()
