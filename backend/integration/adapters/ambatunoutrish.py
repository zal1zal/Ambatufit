from typing import Any, Dict, List, Optional
import httpx
from app.config import settings
from integration.schemas import Food


def _normalize_food_item(item: Dict[str, Any]) -> Dict[str, Any]:
    """
    Normalizes both AmbatuNourish live Product schema (https://stb.stei.fun/api/v1/products)
    with `nutrientsPer100.{energy,protein,carbohydrate,fat}` and legacy flat `/foods` schema.
    """
    nutrients = item.get("nutrientsPer100")
    if isinstance(nutrients, dict):
        calories = nutrients.get("energy")
        protein = nutrients.get("protein")
        carbs = nutrients.get("carbohydrate")
        fat = nutrients.get("fat")
    else:
        calories = item.get("calories_kcal", item.get("calories"))
        protein = item.get("protein_g", item.get("protein"))
        carbs = item.get("carbs_g", item.get("carbs"))
        fat = item.get("fat_g", item.get("fat"))

    name = str(item["name"]).strip()
    brand = str(item.get("brand") or "").strip()
    display_name = f"{name} ({brand})" if brand and brand.lower() not in name.lower() else name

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

    def __init__(self, base_url=None, api_key=None):
        self.base_url = base_url
        self.api_key = api_key
        self._cached_bearer: Optional[str] = None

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
        params: Dict[str, Any] = {}
        if query:
            params["q"] = query
            if use_products_endpoint:
                params["discover"] = "1"

        try:
            async with httpx.AsyncClient(timeout=settings.INTEGRATION_TIMEOUT_SECONDS) as client:
                headers = await self._resolve_headers(client)
                response = await client.get(endpoint, params=params, headers=headers)
                if response.status_code == 401 and self._cached_bearer:
                    # Token expired; clear cache and retry once
                    self._cached_bearer = None
                    headers = await self._resolve_headers(client)
                    response = await client.get(endpoint, params=params, headers=headers)
                response.raise_for_status()
                data = response.json()
                if isinstance(data, dict):
                    items = data["data"] if "data" in data else data.get("items")
                else:
                    items = data
                if not isinstance(items, list):
                    raise ValueError("Invalid provider list")
                normalized: List[Dict[str, Any]] = [_normalize_food_item(item) for item in items]
                return normalized, "available"
        except (httpx.HTTPError, ValueError, TypeError, KeyError):
            return [], "unavailable"
