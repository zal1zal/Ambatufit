import asyncio
from fastapi.testclient import TestClient
from integration.server import app
from integration.adapters.ambatunoutrish import AmbatuNoutrishAdapter
from integration.adapters.ambatumove import AmbatuMoveAdapter
from app.config import Settings
import httpx
import pytest


def test_missing_partners_do_not_return_synthetic_live_data():
    assert asyncio.run(AmbatuNoutrishAdapter().get_foods()) == ([], 'not_configured')
    assert asyncio.run(AmbatuMoveAdapter().get_gyms()) == ([], 'not_configured')


def test_mobile_endpoints_require_bearer_without_shipping_service_secret(demo_user_token):
    with TestClient(app) as client:
        for route in ('nutrition/foods', 'fitness/gyms'):
            denied = client.get(f'/integration/v1/{route}')
            assert denied.status_code == 401
            assert denied.json()['error']['request_id']
            response = client.get(f'/integration/v1/{route}', headers={'Authorization': f'Bearer {demo_user_token}'})
            assert response.status_code == 200
            assert response.json() == {'items': [], 'total': 0, 'provider_status': 'not_configured'}


def test_dotenv_settings_activate_confirmed_adapter_without_environment_export(monkeypatch):
    from integration.adapters import ambatumove
    from pathlib import Path
    env_file = Path(__file__).resolve().parents[1] / 'var' / 'integration-test.env'
    env_file.parent.mkdir(exist_ok=True)
    env_file.write_text('INTEGRATION_MODE=live\nPARTNER_CONTRACTS_CONFIRMED=true\nGYM_PROVIDER_BASE_URL=https://partner.test\nGYM_PROVIDER_API_KEY=test-key\n')
    monkeypatch.delenv('INTEGRATION_MODE', raising=False)
    try:
        configured = Settings(_env_file=env_file)
    finally:
        env_file.unlink()
    monkeypatch.setattr(ambatumove, 'settings', configured)
    original_client = httpx.AsyncClient
    def handle(request):
        assert request.headers['X-API-Key'] == 'test-key'
        return httpx.Response(200, json={'items': [{'id': 'demo-gym', 'name': 'Synthetic facility'}]})
    monkeypatch.setattr(ambatumove.httpx, 'AsyncClient', lambda **kwargs: original_client(transport=httpx.MockTransport(handle), **kwargs))
    items, status = asyncio.run(AmbatuMoveAdapter(configured.GYM_PROVIDER_BASE_URL, configured.GYM_PROVIDER_API_KEY).get_gyms())
    assert status == 'available'
    assert items[0]['provider_id'] == 'ambatumove'
    assert items[0]['latitude'] is None
    assert items[0]['longitude'] is None
    assert items[0]['opening_hours'] is None


@pytest.mark.parametrize('status,body', [(429, {}), (503, {}), (200, {'items': 'invalid'}), (200, {'items': [{'name': 'Missing ID'}]})])
def test_provider_errors_and_malformed_payloads_remain_unavailable(monkeypatch, status, body):
    from integration.adapters import ambatunoutrish
    monkeypatch.setattr(ambatunoutrish.settings, 'INTEGRATION_MODE', 'live')
    monkeypatch.setattr(ambatunoutrish.settings, 'PARTNER_CONTRACTS_CONFIRMED', True)
    original_client = httpx.AsyncClient
    monkeypatch.setattr(ambatunoutrish.httpx, 'AsyncClient', lambda **kwargs: original_client(transport=httpx.MockTransport(lambda req: httpx.Response(status, json=body)), **kwargs))
    assert asyncio.run(AmbatuNoutrishAdapter('https://partner.test').get_foods()) == ([], 'unavailable')


def test_ambatumove_adapter_parses_live_nizdri_envelope_and_coordinates(monkeypatch):
    from integration.adapters import ambatumove
    monkeypatch.setattr(ambatumove.settings, 'INTEGRATION_MODE', 'live')
    monkeypatch.setattr(ambatumove.settings, 'PARTNER_CONTRACTS_CONFIRMED', True)
    original_client = httpx.AsyncClient

    seen_queries = []

    def handle(request):
        assert request.url.path == '/api/v1/gyms'
        seen_queries.append(request.url.params.get('q'))
        if request.url.params.get('q') == 'Bandung':
            return httpx.Response(200, json={'data': [], 'meta': {'pagination': {'total': 0}}})
        return httpx.Response(
            200,
            json={
                'data': [
                    {
                        'id': 'gym_bandung_79_gym',
                        'name': '79 Gym Fitness Center',
                        'address': {
                            'street': 'Jl. Pelesiran No. 79',
                            'city': 'Bandung',
                            'region': 'West Java',
                            'country': 'Indonesia',
                        },
                        'location': {'latitude': -6.8953791, 'longitude': 107.6053138},
                    }
                ],
                'meta': {'pagination': {'total': 1}},
            },
        )

    monkeypatch.setattr(
        ambatumove.httpx,
        'AsyncClient',
        lambda **kwargs: original_client(transport=httpx.MockTransport(handle), **kwargs),
    )
    items, status = asyncio.run(
        AmbatuMoveAdapter('https://nizdri.stei.fun/api/v1').get_gyms(city='Bandung')
    )
    assert seen_queries[0] == 'Bandung'
    assert status == 'available'
    assert len(items) == 1
    assert items[0]['name'] == '79 Gym Fitness Center'
    assert items[0]['address'] == 'Jl. Pelesiran No. 79, Bandung, West Java, Indonesia'
    assert items[0]['latitude'] == pytest.approx(-6.8953791)
    assert items[0]['longitude'] == pytest.approx(107.6053138)


def test_ambatunoutrish_adapter_parses_live_stb_products_schema(monkeypatch):
    from integration.adapters import ambatunoutrish
    monkeypatch.setattr(ambatunoutrish.settings, 'INTEGRATION_MODE', 'live')
    monkeypatch.setattr(ambatunoutrish.settings, 'PARTNER_CONTRACTS_CONFIRMED', True)
    monkeypatch.setattr(ambatunoutrish.settings, 'NUTRITION_PROVIDER_BEARER_TOKEN', 'demo-jwt')
    original_client = httpx.AsyncClient

    def handle(request):
        assert request.url.path == '/api/v1/products'
        assert request.url.params.get('q') == 'susu'
        assert request.headers.get('Authorization') == 'Bearer demo-jwt'
        return httpx.Response(
            200,
            json=[
                {
                    'id': 'prod-001',
                    'name': 'Susu Rendah Lemak',
                    'brand': 'Ultra',
                    'nutrientsPer100': {
                        'energy': 110,
                        'protein': 6.5,
                        'carbohydrate': 12.0,
                        'fat': 3.2,
                    },
                }
            ],
        )

    monkeypatch.setattr(
        ambatunoutrish.httpx,
        'AsyncClient',
        lambda **kwargs: original_client(transport=httpx.MockTransport(handle), **kwargs),
    )
    items, status = asyncio.run(
        AmbatuNoutrishAdapter('https://stb.stei.fun/api/v1').get_foods(query='susu')
    )
    assert status == 'available'
    assert len(items) == 1
    assert items[0]['name'] == 'Susu Rendah Lemak (Ultra)'
    assert items[0]['calories_kcal'] == 110
    assert items[0]['protein_g'] == 6.5
    assert items[0]['carbs_g'] == 12.0
    assert items[0]['fat_g'] == 3.2


def test_partner_adapters_serve_last_known_good_cache_when_upstream_fails(monkeypatch):
    from integration.adapters import ambatunoutrish, ambatumove
    monkeypatch.setattr(ambatunoutrish.settings, 'INTEGRATION_MODE', 'live')
    monkeypatch.setattr(ambatunoutrish.settings, 'PARTNER_CONTRACTS_CONFIRMED', True)
    monkeypatch.setattr(ambatunoutrish.settings, 'NUTRITION_PROVIDER_BEARER_TOKEN', 'demo-jwt')
    monkeypatch.setattr(ambatumove.settings, 'INTEGRATION_MODE', 'live')
    monkeypatch.setattr(ambatumove.settings, 'PARTNER_CONTRACTS_CONFIRMED', True)
    original_client = httpx.AsyncClient

    state = {'down': False}

    def handle(request):
        if state['down']:
            return httpx.Response(503, json={'error': 'down'})
        if request.url.path.endswith('/products'):
            return httpx.Response(200, json=[{'id': 'p-1', 'name': 'Susu Kedelai', 'nutrientsPer100': {'energy': 80}}])
        return httpx.Response(200, json={'data': [{'id': 'g-1', 'name': '79 Gym', 'location': {'latitude': -6.89, 'longitude': 107.60}}]})

    monkeypatch.setattr(httpx, 'AsyncClient', lambda **kwargs: original_client(transport=httpx.MockTransport(handle), **kwargs))

    n_adapter = AmbatuNoutrishAdapter('https://stb.stei.fun/api/v1')
    m_adapter = AmbatuMoveAdapter('https://nizdri.stei.fun/api/v1')

    # 1. Warm up live cache
    foods_live, n_st1 = asyncio.run(n_adapter.get_foods('susu'))
    gyms_live, m_st1 = asyncio.run(m_adapter.get_gyms())
    assert n_st1 == 'available' and len(foods_live) == 1
    assert m_st1 == 'available' and len(gyms_live) == 1

    # 2. Partner goes down (503) -> serves last-known-good cache without crashing
    state['down'] = True
    foods_cached, n_st2 = asyncio.run(n_adapter.get_foods('susu'))
    gyms_cached, m_st2 = asyncio.run(m_adapter.get_gyms())
    assert n_st2 == 'available' and foods_cached[0]['name'] == 'Susu Kedelai'
    assert m_st2 == 'available' and gyms_cached[0]['name'] == '79 Gym'


def test_nginx_gateway_config_enforces_http_429_rate_limit():
    from pathlib import Path
    nginx_conf = (Path(__file__).resolve().parents[1] / 'nginx.conf').read_text(encoding='utf-8')
    assert 'limit_req_zone' in nginx_conf
    assert 'limit_req_status 429;' in nginx_conf
    assert 'RATE_LIMITED' in nginx_conf
