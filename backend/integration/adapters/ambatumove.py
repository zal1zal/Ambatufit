from typing import Any, Dict, List, Optional, Tuple
import httpx
from app.config import settings
from integration.schemas import Gym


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

    def __init__(self, base_url=None, api_key=None):
        self.base_url = base_url
        self.api_key = api_key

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

        params: Dict[str, Any] = {"limit": limit}
        if city:
            # AmbatuMove (nizdri.stei.fun) uses `q` for gym name/address/city search
            params["q"] = city
        if latitude is not None and longitude is not None:
            params["latitude"] = latitude
            params["longitude"] = longitude
            if radius_km is not None:
                params["radius_km"] = radius_km

        try:
            async with httpx.AsyncClient(timeout=settings.INTEGRATION_TIMEOUT_SECONDS) as client:
                response = await client.get(
                    f"{self.base_url.rstrip('/')}/gyms",
                    params=params,
                    headers=headers,
                )
                response.raise_for_status()
                data = response.json()
                if isinstance(data, dict):
                    items = data["data"] if "data" in data else data.get("items")
                else:
                    items = data
                if not isinstance(items, list):
                    raise ValueError("Invalid provider list")
                normalized = []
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
                return normalized, "available"
        except (httpx.HTTPError, ValueError, TypeError, KeyError):
            return [], "unavailable"
