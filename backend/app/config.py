import os
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
RULES_DIR = BACKEND_DIR / "rules"


def find_env_file() -> str:
    """
    Locates the .env file whether running from /backend, repository root, or Docker.
    """
    # 1. Look in backend directory relative to config.py
    backend_env = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"
    )
    if os.path.exists(backend_env):
        return backend_env

    # 2. Look in current working directory
    cwd_env = os.path.join(os.getcwd(), ".env")
    if os.path.exists(cwd_env):
        return cwd_env

    # 3. Look in cwd/backend/.env
    nested_env = os.path.join(os.getcwd(), "backend", ".env")
    if os.path.exists(nested_env):
        return nested_env

    return ".env"


class Settings(BaseSettings):
    APP_ENV: str = "development"
    DATABASE_URL: str = "sqlite:///./var/ambatufit.db"
    JWT_SECRET: str = "ambatufit-development-jwt-super-secret-key-32chars"
    JWT_ALGORITHM: str = "HS256"
    JWT_TTL_MINUTES: int = 120
    CORS_ORIGINS: str = "https://ambatufit.stei.fun,http://localhost:19006,http://localhost:8081,http://127.0.0.1:19006,http://localhost:8080"
    
    # Off-STB AI service
    AI_INFERENCE_URL: str = "http://127.0.0.1:8100/internal/v1/infer"
    AI_INFERENCE_TOKEN: str = "replace-for-external-host-ai-token"
    AI_TIMEOUT_SECONDS: float = 4.0
    
    # Off-STB Integration service
    INTEGRATION_API_BASE_URL: str = "http://127.0.0.1:8200/integration/v1"
    INTEGRATION_API_TOKEN: str = "replace-for-external-host-integration-token"
    INTEGRATION_TIMEOUT_SECONDS: float = 5.0
    INTEGRATION_MODE: str = "mock"  # mock or live
    PARTNER_CONTRACTS_CONFIRMED: bool = False
    NUTRITION_PROVIDER_BASE_URL: str = ''
    GYM_PROVIDER_BASE_URL: str = ''
    NUTRITION_PROVIDER_API_KEY: str = ''
    NUTRITION_PROVIDER_BEARER_TOKEN: str = ''
    NUTRITION_PROVIDER_EMAIL: str = ''
    NUTRITION_PROVIDER_PASSWORD: str = ''
    GYM_PROVIDER_API_KEY: str = ''
    
    # Partner API Keys for server-to-server calls to AmbatuFit
    # Format: "provider_id:api_key,provider_id2:api_key2"
    PARTNER_API_KEYS: str = "ambatunoutrish:noutrish-sec-key-123,ambatumove:move-sec-key-456"

    # External Booking Provider (Cal.com v2 API) - Shared Assessment stays internal
    BOOKING_PROVIDER: str = "internal"  # internal | calcom
    CALCOM_API_BASE_URL: str = "https://api.cal.com/v2"
    CALCOM_API_KEY: str = ""
    CALCOM_EVENT_TYPE_MAP: str = ""  # Format: "pro-demo-001:123456,pro-demo-002:123457"
    CALCOM_DEFAULT_EVENT_TYPE_ID: str = ""
    CALCOM_TIMEOUT_SECONDS: float = 8.0

    # Lightweight Gemini API for STB-safe Medication Information Matching
    GEMINI_API_KEY: str = ""
    GEMINI_MEDICATION_MODEL: str = "gemini-2.5-flash"
    GEMINI_MEDICATION_TIMEOUT_SECONDS: float = 12.0
    MEDICATION_AI_ENABLED: bool = True

    # Pretrained LLM Runtime Configuration (Section 4.1 & 9 - Off-STB)
    LLM_PROVIDER: str = ""
    LLM_BASE_URL: str = ""
    LLM_API_KEY: str = ""
    LLM_MODEL: str = ""
    LLM_TIMEOUT_SECONDS: float = 20.0
    LLM_TEMPERATURE: float = 0.3
    LLM_TOP_P: float = 0.9
    LLM_TOP_K: int = 40
    LLM_MAX_TOKENS: int = 768
    LLM_REPETITION_PENALTY: float = 1.08
    LLM_STOP_SEQUENCES: str = ""

    # RAG Embedding & Knowledge Registry Settings
    EMBEDDING_PROVIDER: str = "local_lsa"
    EMBEDDING_MODEL: str = "local-multilingual-charword-lsa-v1"
    SATUSEHAT_CLIENT_ID: str = ""
    SATUSEHAT_CLIENT_SECRET: str = ""
    WHO_ICD_CLIENT_ID: str = ""
    WHO_ICD_CLIENT_SECRET: str = ""

    model_config = SettingsConfigDict(
        env_file=find_env_file(),
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def partner_key_dict(self) -> dict[str, str]:
        keys = {}
        for entry in self.PARTNER_API_KEYS.split(","):
            if ":" in entry:
                provider, key = entry.split(":", 1)
                keys[key.strip()] = provider.strip()
        return keys

    @property
    def calcom_event_type_dict(self) -> dict[str, str]:
        mapping: dict[str, str] = {}
        for entry in self.CALCOM_EVENT_TYPE_MAP.split(","):
            if ":" in entry:
                pro_id, event_id = entry.split(":", 1)
                if pro_id.strip() and event_id.strip():
                    mapping[pro_id.strip()] = event_id.strip()
        return mapping

    @property
    def effective_gemini_api_key(self) -> str:
        key = (self.GEMINI_API_KEY or "").strip()
        if key and "replace" not in key.lower():
            return key
        if (self.LLM_PROVIDER or "").strip().lower() == "gemini":
            llm_key = (self.LLM_API_KEY or "").strip()
            if llm_key and "replace" not in llm_key.lower():
                return llm_key
        return ""


settings = Settings()
