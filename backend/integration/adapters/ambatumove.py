from typing import Any, Dict, List, Optional, Tuple
import time
import httpx
from app.config import settings
from integration.schemas import Gym

_CACHE_TTL_SECONDS = 900.0  # 15 menit cache data terakhir saat mitra down
_CACHE_MAX_KEYS = 32


def _format_address(raw_address: Any) -> Optional[str]:
    if isinstance(raw_address, str):
        return raw_address.strip() or None
    if isinstance(raw_address, dict):
        parts = [
            str(raw_address.get(k) or "").strip()
            for k in ("street", "city", "region", "country")
        ]
        joined = ", ".join(p for p in parts if p)
        return joined or None
    return None


def _extract_coords(item: Dict[str, Any]) -> Tuple[Optional[float], Optional[float]]:
    loc = item.get("location")
    if isinstance(loc, dict):
        lat = loc.get("latitude", item.get("latitude"))
        lng = loc.get("longitude", item.get("longitude"))
        return lat, lng
    return item.get("latitude"), item.get("longitude")


def _extract_facilities(item: Dict[str, Any]) -> List[str]:
    raw = item.get("facilities")
    if isinstance(raw, list):
        out: List[str] = []
        for entry in raw:
            if isinstance(entry, str) and entry.strip():
                out.append(entry.strip())
            elif isinstance(entry, dict):
                label = str(entry.get("name") or entry.get("label") or entry.get("id") or "").strip()
                if label:
                    out.append(label)
        return out
    return []


class AmbatuMoveAdapter:
    """
    AmbatuMove gym & fitness adapter compatible with live https://nizdri.stei.fun/api/v1/gyms
    (data envelope, nested address/location, query params q/latitude/longitude/radius_km)
    as well as legacy flat contract fixtures. Missing coordinates/hours stay null, never invented.
    """

    def __init__(self, base_url=None, api_key=None, cache_ttl_seconds: float = _CACHE_TTL_SECONDS):
        self.base_url = base_url
        self.api_key = api_key
        self._cache_ttl_seconds = cache_ttl_seconds
        self._last_good_cache: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}

    def _store_cache(self, key: str, items: List[Dict[str, Any]]) -> None:
        if not items:
            return
        now = time.monotonic()
        if len(self._last_good_cache) >= _CACHE_MAX_KEYS and key not in self._last_good_cache:
            oldest_key = min(self._last_good_cache, key=lambda k: self._last_good_cache[k][0])
            self._last_good_cache.pop(oldest_key, None)
        snapshot = [dict(x) for x in items]
        self._last_good_cache[key] = (now, snapshot)
        self._last_good_cache["__default__"] = (now, snapshot)

    def _get_cached(self, key: str) -> Optional[List[Dict[str, Any]]]:
        now = time.monotonic()
        for candidate_key in (key, "__default__"):
            entry = self._last_good_cache.get(candidate_key)
            if entry and (now - entry[0]) <= self._cache_ttl_seconds:
                return [dict(x) for x in entry[1]]
        return None

    @staticmethod
    def _parse_items(data: Any) -> List[Dict[str, Any]]:
        if isinstance(data, dict):
            items = data["data"] if "data" in data else data.get("items")
        else:
            items = data
        if not isinstance(items, list):
            raise ValueError("Invalid provider list")
        normalized: List[Dict[str, Any]] = []
        for item in items:
            lat, lng = _extract_coords(item)
            normalized.append(
                Gym.model_validate(
                    {
                        "id": str(item["id"]),
                        "name": item["name"],
                        "address": _format_address(item.get("address")),
                        "latitude": lat,
                        "longitude": lng,
                        "facilities": _extract_facilities(item),
                        "opening_hours": item.get("opening_hours"),
                        "class_schedule": item.get("class_schedule", []) or [],
                    }
                ).model_dump()
            )
        return normalized

    async def get_gyms(
        self,
        city: Optional[str] = None,
        *,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
        radius_km: Optional[float] = None,
        limit: int = 20,
    ):
        if not self.base_url or settings.INTEGRATION_MODE != "live" or not settings.PARTNER_CONTRACTS_CONFIRMED:
            return [], "not_configured"

        headers = {"Accept": "application/json"}
        if self.api_key:
            headers["X-API-Key"] = self.api_key

        geo_params: Dict[str, Any] = {}
        if latitude is not None and longitude is not None:
            geo_params["latitude"] = latitude
            geo_params["longitude"] = longitude
            if radius_km is not None:
                geo_params["radius_km"] = radius_km

        params: Dict[str, Any] = {"limit": limit, **geo_params}
        clean_city = (city or "").strip()
        if clean_city:
            params["q"] = clean_city

        url = f"{self.base_url.rstrip('/')}/gyms"
        try:
            async with httpx.AsyncClient(timeout=settings.INTEGRATION_TIMEOUT_SECONDS) as client:
                response = await client.get(url, params=params, headers=headers)
                response.raise_for_status()
                normalized = self._parse_items(response.json())

                # AmbatuMove's upstream `?q=` matches gym name only, not nested address.city/street.
                # Augment with address matching when a city/area filter was provided.
                if clean_city and len(normalized) < limit:
                    needle = clean_city.lower()
                    all_resp = await client.get(
                        url,
                        params={"limit": max(limit, 50), **geo_params},
                        headers=headers,
                    )
                    if all_resp.status_code == 200:
                        seen_ids = {g["id"] for g in normalized}
                        for candidate in self._parse_items(all_resp.json()):
                            haystack = f"{candidate.get('name') or ''} {candidate.get('address') or ''}".lower()
                            if needle in haystack and candidate["id"] not in seen_ids:
                                normalized.append(candidate)
                                seen_ids.add(candidate["id"])
                                if len(normalized) >= limit:
                                    break

                cache_key = clean_city.lower() or "__all__"
                self._store_cache(cache_key, normalized)
                return normalized, "available"
        except (httpx.HTTPError, ValueError, TypeError, KeyError):
            cache_key = clean_city.lower() or "__all__"
            cached = self._get_cached(cache_key)
            if cached is not None:
                return cached, "available"
            return [], "unavailable"
