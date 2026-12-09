from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
import httpx
from app.config import settings

VALID_STATUSES = frozenset({"available", "unavailable", "not_configured"})


class IntegrationClient:
    def _is_enabled(self) -> bool:
        base_url = (settings.INTEGRATION_API_BASE_URL or "").strip()
        if not base_url or "replace" in base_url:
            return False
        if settings.INTEGRATION_MODE == "mock" and not settings.PARTNER_CONTRACTS_CONFIRMED:
            return False
        return True

    def _service_headers(self, bearer_token: Optional[str] = None) -> Dict[str, str]:
        headers: Dict[str, str] = {}
        token = (settings.INTEGRATION_API_TOKEN or "").strip()
        if token and not token.startswith("replace"):
            headers["X-Service-Token"] = token
        elif bearer_token:
            headers["Authorization"] = f"Bearer {bearer_token}"
        return headers

    async def get_provider_status(self) -> Dict[str, str]:
        """
        Returns provider status for AmbatuNoutrish and AmbatuMove (ambatumove).
        Status: available | unavailable | not_configured
        """
        status = {
            "ambatunoutrish": "not_configured",
            "ambatumove": "not_configured",
        }
        base_url = (settings.INTEGRATION_API_BASE_URL or "").strip()
        if settings.INTEGRATION_MODE == "mock" or not base_url or "replace" in base_url:
            return status

        headers = {"X-Service-Token": settings.INTEGRATION_API_TOKEN}
        try:
            async with httpx.AsyncClient(timeout=settings.INTEGRATION_TIMEOUT_SECONDS) as client:
                res = await client.get(f"{base_url.rstrip('/')}/status", headers=headers)
                if res.status_code == 200:
                    data = res.json()
                    for provider in status:
                        value = data.get(provider)
                        status[provider] = value if value in VALID_STATUSES else "unavailable"
                else:
                    return {provider: "unavailable" for provider in status}
        except Exception:
            return {provider: "unavailable" for provider in status}

        return status

    async def get_foods(
        self, query: Optional[str] = None, bearer_token: Optional[str] = None
    ) -> Tuple[List[Dict[str, Any]], str]:
        """Fetches food & nutrition records from AmbatuNoutrish via off-STB integration service. Sends only sanitized query."""
        base_url = (settings.INTEGRATION_API_BASE_URL or "").strip()
        if not self._is_enabled():
            return [], "not_configured"
        try:
            async with httpx.AsyncClient(timeout=settings.INTEGRATION_TIMEOUT_SECONDS) as client:
                res = await client.get(
                    f"{base_url.rstrip('/')}/nutrition/foods",
                    params={"query": query} if query else {},
                    headers=self._service_headers(bearer_token),
                )
                if res.status_code != 200:
                    return [], "unavailable"
                data = res.json()
                p_status = data.get("provider_status", "unavailable")
                if p_status not in VALID_STATUSES:
                    p_status = "unavailable"
                return list(data.get("items") or []), p_status
        except Exception:
            return [], "unavailable"

    async def get_gyms(
        self,
        city: Optional[str] = None,
        bearer_token: Optional[str] = None,
        *,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
        radius_km: Optional[float] = None,
    ) -> Tuple[List[Dict[str, Any]], str]:
        """Fetches gym & fitness facility records from AmbatuMove via off-STB integration service."""
        base_url = (settings.INTEGRATION_API_BASE_URL or "").strip()
        if not self._is_enabled():
            return [], "not_configured"
        params: Dict[str, Any] = {}
        if city:
            params["city"] = city
        if latitude is not None and longitude is not None:
            params["latitude"] = latitude
            params["longitude"] = longitude
            if radius_km is not None:
                params["radius_km"] = radius_km
        try:
            async with httpx.AsyncClient(timeout=settings.INTEGRATION_TIMEOUT_SECONDS) as client:
                res = await client.get(
                    f"{base_url.rstrip('/')}/fitness/gyms",
                    params=params,
                    headers=self._service_headers(bearer_token),
                )
                if res.status_code != 200:
                    return [], "unavailable"
                data = res.json()
                p_status = data.get("provider_status", "unavailable")
                if p_status not in VALID_STATUSES:
                    p_status = "unavailable"
                return list(data.get("items") or []), p_status
        except Exception:
            return [], "unavailable"


integration_client = IntegrationClient()


# --- Lightweight External Booking Client (Cal.com v2 API) ---


def _parse_iso_utc(raw: str) -> Optional[datetime]:
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
        return dt
    except Exception:
        return None


class CalComClient:
    """Thin HTTP adapter for Cal.com v2 REST API (slots & bookings)."""

    def is_configured(self) -> bool:
        if settings.APP_ENV == "test":
            return False
        provider = (settings.BOOKING_PROVIDER or "internal").strip().lower()
        api_key = (settings.CALCOM_API_KEY or "").strip()
        return provider == "calcom" and bool(api_key) and "replace" not in api_key.lower()

    def get_event_type_id(self, professional_id: str) -> Optional[str]:
        mapped = settings.calcom_event_type_dict.get(professional_id)
        if mapped:
            return mapped
        default_id = (settings.CALCOM_DEFAULT_EVENT_TYPE_ID or "").strip()
        return default_id or None

    def fetch_available_slots(
        self,
        professional_id: str,
        *,
        days_ahead: int = 7,
        slot_duration_minutes: int = 60,
    ) -> Optional[List[Dict[str, Any]]]:
        if not self.is_configured():
            return None
        event_type_id = self.get_event_type_id(professional_id)
        if not event_type_id:
            return None

        now = datetime.now(timezone.utc)
        start_time = now.isoformat().replace("+00:00", "Z")
        end_time = (now + timedelta(days=days_ahead)).isoformat().replace("+00:00", "Z")
        base_url = settings.CALCOM_API_BASE_URL.rstrip("/")

        headers = {
            "Authorization": f"Bearer {settings.CALCOM_API_KEY.strip()}",
            "cal-api-version": "2024-09-04",
            "Accept": "application/json",
        }
        params = {
            "eventTypeId": event_type_id,
            "startTime": start_time,
            "endTime": end_time,
            "timeZone": "Asia/Jakarta",
        }

        try:
            with httpx.Client(timeout=settings.CALCOM_TIMEOUT_SECONDS) as client:
                res = client.get(f"{base_url}/slots/available", headers=headers, params=params)
                if res.status_code != 200:
                    return None
                payload = res.json()
        except Exception:
            return None

        slots_by_date = (payload.get("data") or {}).get("slots") or {}
        normalized: List[Dict[str, Any]] = []
        for _date_key, entries in slots_by_date.items():
            if not isinstance(entries, list):
                continue
            for entry in entries:
                raw_time = entry.get("time") if isinstance(entry, dict) else entry
                if not isinstance(raw_time, str):
                    continue
                starts_at = _parse_iso_utc(raw_time)
                if starts_at is None:
                    continue
                ends_at = starts_at + timedelta(minutes=slot_duration_minutes)
                slot_id = f"calcom:{event_type_id}:{starts_at.strftime('%Y%m%dT%H%M%SZ')}"
                normalized.append(
                    {
                        "id": slot_id,
                        "professional_id": professional_id,
                        "starts_at": starts_at,
                        "ends_at": ends_at,
                        "is_available": True,
                    }
                )
        return normalized

    def create_booking(
        self,
        *,
        professional_id: str,
        starts_at: datetime,
        attendee_name: str,
        attendee_email: str,
        time_zone: str = "Asia/Jakarta",
    ) -> Optional[Dict[str, Any]]:
        if not self.is_configured():
            return None
        event_type_id = self.get_event_type_id(professional_id)
        if not event_type_id:
            return None

        start_iso = starts_at.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
        base_url = settings.CALCOM_API_BASE_URL.rstrip("/")
        headers = {
            "Authorization": f"Bearer {settings.CALCOM_API_KEY.strip()}",
            "cal-api-version": "2024-08-13",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        try:
            event_type_val: Any = int(event_type_id) if event_type_id.isdigit() else event_type_id
        except Exception:
            event_type_val = event_type_id

        body = {
            "eventTypeId": event_type_val,
            "start": start_iso,
            "attendee": {
                "name": attendee_name or "Pengguna AmbatuFit",
                "email": attendee_email or "user@ambatufit.local",
                "timeZone": time_zone,
            },
        }

        try:
            with httpx.Client(timeout=settings.CALCOM_TIMEOUT_SECONDS) as client:
                res = client.post(f"{base_url}/bookings", headers=headers, json=body)
                if res.status_code in (200, 201):
                    data = res.json().get("data") or {}
                    return {
                        "uid": str(data.get("uid") or data.get("id") or ""),
                        "status": str(data.get("status") or "confirmed").lower(),
                    }
                if res.status_code in (400, 409):
                    return {"conflict": True}
        except Exception:
            return None
        return None


calcom_client = CalComClient()
