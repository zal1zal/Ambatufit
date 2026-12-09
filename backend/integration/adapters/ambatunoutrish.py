from typing import Any, Dict, List, Optional, Tuple
import time
import httpx
from app.config import settings
from integration.schemas import Food

_CACHE_TTL_SECONDS = 900.0  # 15 menit cache data terakhir saat mitra down
_CACHE_MAX_KEYS = 32


def _clean_nonneg(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    try:
        num = float(val)
        return round(num, 2) if num >= 0 else None
    except (ValueError, TypeError):
        return None


def _normalize_food_item(item: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    Normalizes both AmbatuNourish live Product schema (https://stb.stei.fun/api/v1/products)
    with `nutrientsPer100.{energy,protein,carbohydrate,fat}` and legacy flat `/foods` schema.
    """
    if not isinstance(item, dict) or "id" not in item or "name" not in item:
        raise ValueError("Missing required food fields")

    raw_name = str(item.get("name") or "").strip()
    brand = str(item.get("brand") or "").strip()
    if not raw_name and not brand:
        return None
    name = raw_name or brand
    display_name = f"{name} ({brand})" if brand and brand.lower() not in name.lower() else name

    nutrients = item.get("nutrientsPer100")
    if isinstance(nutrients, dict):
        calories = _clean_nonneg(nutrients.get("energy"))
        protein = _clean_nonneg(nutrients.get("protein"))
        carbs = _clean_nonneg(nutrients.get("carbohydrate"))
        fat = _clean_nonneg(nutrients.get("fat"))
    else:
        calories = _clean_nonneg(item.get("calories_kcal", item.get("calories")))
        protein = _clean_nonneg(item.get("protein_g", item.get("protein")))
        carbs = _clean_nonneg(item.get("carbs_g", item.get("carbs")))
        fat = _clean_nonneg(item.get("fat_g", item.get("fat")))

    return Food.model_validate(
        {
            "id": str(item["id"]),
            "name": display_name,
            "calories_kcal": calories,
            "protein_g": protein,
            "carbs_g": carbs,
            "fat_g": fat,
        }
    ).model_dump()


class AmbatuNoutrishAdapter:
    """
    AmbatuNoutrish / AmbatuNourish nutrition adapter supporting live
    https://stb.stei.fun/api/v1 (/products with BearerAuth or X-API-Key)
    and legacy `/foods` fixtures.
    """

    def __init__(self, base_url=None, api_key=None, cache_ttl_seconds: float = _CACHE_TTL_SECONDS):
        self.base_url = base_url
        self.api_key = api_key
        self._cached_bearer: Optional[str] = None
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

    def _is_stb_nourish(self) -> bool:
        return "stb.stei.fun" in (self.base_url or "").lower()

    async def _resolve_headers(self, client: httpx.AsyncClient) -> Dict[str, str]:
        headers: Dict[str, str] = {"Accept": "application/json"}
        bearer = (settings.NUTRITION_PROVIDER_BEARER_TOKEN or "").strip() or self._cached_bearer
        if not bearer and settings.NUTRITION_PROVIDER_EMAIL and settings.NUTRITION_PROVIDER_PASSWORD:
            try:
                login_res = await client.post(
                    f"{self.base_url.rstrip('/')}/auth/login",
                    json={
                        "email": settings.NUTRITION_PROVIDER_EMAIL.strip(),
                        "password": settings.NUTRITION_PROVIDER_PASSWORD,
                    },
                )
                if login_res.status_code == 200:
                    payload = login_res.json()
                    bearer = payload.get("token") or payload.get("accessToken") or payload.get("access_token")
                    if bearer:
                        self._cached_bearer = str(bearer)
            except httpx.HTTPError:
                pass
        if bearer:
            headers["Authorization"] = f"Bearer {bearer}"
        if self.api_key:
            headers["X-API-Key"] = self.api_key
        return headers

    async def get_foods(self, query: Optional[str] = None):
        if not self.base_url or settings.INTEGRATION_MODE != "live" or not settings.PARTNER_CONTRACTS_CONFIRMED:
            return [], "not_configured"
        base = self.base_url.rstrip("/")
        use_products_endpoint = self._is_stb_nourish()
        endpoint = f"{base}/products" if use_products_endpoint else f"{base}/foods"
        params: Dict[str, Any] = {"q": query} if query else {}

        timeout = max(float(settings.INTEGRATION_TIMEOUT_SECONDS or 10.0), 10.0)
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                headers = await self._resolve_headers(client)
                response = await client.get(endpoint, params=params, headers=headers)
                if response.status_code == 401 and self._cached_bearer:
                    self._cached_bearer = None
                    headers = await self._resolve_headers(client)
                    response = await client.get(endpoint, params=params, headers=headers)
                response.raise_for_status()
                data = response.json()
                items = (data["data"] if "data" in data else data.get("items")) if isinstance(data, dict) else data
                if not isinstance(items, list):
                    raise ValueError("Invalid provider list")

                # If local catalog on stb.stei.fun has 0 hits for query, trigger OpenFoodFacts discovery
                if use_products_endpoint and query and len(items) == 0:
                    disc_res = await client.get(
                        endpoint,
                        params={"q": query, "discover": "1"},
                        headers=headers,
                    )
                    if disc_res.status_code == 200:
                        disc_data = disc_res.json()
                        if isinstance(disc_data, list):
                            items = disc_data

                normalized: List[Dict[str, Any]] = []
                for item in items:
                    norm = _normalize_food_item(item)
                    if norm is not None:
                        normalized.append(norm)
                cache_key = (query or "").strip().lower() or "__all__"
                self._store_cache(cache_key, normalized)
                return normalized, "available"
        except (httpx.HTTPError, ValueError, TypeError, KeyError):
            cache_key = (query or "").strip().lower() or "__all__"
            cached = self._get_cached(cache_key)
            if cached is not None:
                return cached, "available"
            return [], "unavailable"
