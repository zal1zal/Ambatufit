import { ApiService } from '../src/services/ApiService';
import { AuthSession } from '../src/services/AuthSession';
import { ApiError, userMessage } from '../src/services/apiErrors';
jest.mock('../src/services/AuthSession', () => ({
  AuthSession: { getToken: () => null, set: jest.fn(), clear: jest.fn() },
}));
beforeEach(() => {
  global.fetch = jest.fn();
});
test('posts evidence using core API and does not retry', async () => {
  global.fetch.mockResolvedValue({
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => ({
      id: 'a1',
      status: 'model_unavailable',
      created_at: '2026-11-20T09:15:00Z',
      summary: 'Ringkasan',
      general_information: ['Informasi umum'],
      follow_up_actions: ['Konsultasikan bila berlanjut'],
      safety: { level: 'none', message: '', rule_ids: [] },
      ml_assessment: { status: 'unavailable', model_version: null },
      disclaimer: 'Bukan diagnosis medis.',
    }),
  });
  await ApiService.assessments.create({ evidence_entries: [{ evidence_code: 'E1', value: true }] });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toContain('/assessments');
});
test('preserves HTTP status and request ID on conflict', async () => {
  global.fetch.mockResolvedValue({
    ok: false,
    status: 409,
    headers: { get: () => null },
    json: async () => ({ error: { code: 'slot_conflict', message: 'Conflict', request_id: 'r1' } }),
  });
  await expect(ApiService.bookings.create('p', 's')).rejects.toMatchObject({
    status: 409,
    code: 'slot_conflict',
    requestId: 'r1',
  });
});
test('rejects an empty evidence payload before sending a request', async () => {
  await expect(ApiService.assessments.create({ evidence_entries: [] })).rejects.toMatchObject({
    status: 422,
    code: 'invalid_request',
  });
  expect(global.fetch).not.toHaveBeenCalled();
});

test.each([
  () => ApiService.assessments.evidences(),
  () => ApiService.guidance.get(),
  () => ApiService.medications.search(),
  () => ApiService.medications.forAssessment('a1'),
  () => ApiService.profile.get(),
  () => ApiService.integration.nutritionFoods('ayam'),
  () => ApiService.integration.fitnessGyms('Bandung'),
])('rejects malformed success DTOs instead of showing empty or invented data', async (call) => {
  global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ unexpected: true }) });
  await expect(call()).rejects.toMatchObject({ code: 'invalid_response' });
});

test('integration sends user bearer and handles 401 as session expiry', async () => {
  AuthSession.getToken = () => 'synthetic-token';
  global.fetch.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: { code: 'UNAUTHORIZED', message: 'Expired', request_id: 'r2' } }) });
  await expect(ApiService.integration.nutritionFoods()).rejects.toMatchObject({ status: 401 });
  expect(global.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer synthetic-token');
  expect(AuthSession.clear).toHaveBeenCalled();
});

test('AmbatuMove API fetches facilities, gyms with filters, and gym detail using envelope', async () => {
  global.fetch
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ data: [{ id: 'shower', label: 'Shower', category: 'amenity' }], meta: { request_id: 'm1' } }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        data: [
          {
            id: 'g1',
            name: 'Ambatu Strength',
            address: { street: 'Jl. Sudirman', city: 'Bandung' },
            location: { latitude: -6.895, longitude: 107.605 },
            verification_status: 'verified',
          },
        ],
        meta: { request_id: 'm2', pagination: { limit: 10, offset: 0, total: 1, has_more: false } },
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        data: { id: 'g1', name: 'Ambatu Strength', opening_hours: { monday: '06:00-22:00' } },
        meta: { request_id: 'm3' },
      }),
    });

  const fac = await ApiService.move.facilities();
  expect(fac.data).toHaveLength(1);
  expect(global.fetch.mock.calls[0][0]).toContain('https://nizdri.stei.fun/api/v1/facilities');
  expect(global.fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();

  const gyms = await ApiService.move.gyms({ q: 'Sudirman', radius_km: 5, verification_status: 'verified' });
  expect(gyms.data[0].id).toBe('g1');
  expect(global.fetch.mock.calls[1][0]).toContain('/gyms?');
  expect(global.fetch.mock.calls[1][0]).toContain('q=Sudirman');

  const detail = await ApiService.move.gymDetail('g1');
  expect(detail.data.opening_hours.monday).toBe('06:00-22:00');
  expect(global.fetch.mock.calls[2][0]).toContain('/gyms/g1');
});

test('AmbatuNourish API enforces env config and calls linked/plan/summary/booking-offer endpoints', async () => {
  process.env.EXPO_PUBLIC_NOURISH_API_BASE_URL = 'disabled';
  expect(ApiService.nourish.isConfigured()).toBe(false);
  await expect(ApiService.nourish.linkStatus()).rejects.toMatchObject({ code: 'not_configured' });

  process.env.EXPO_PUBLIC_NOURISH_API_BASE_URL = 'https://nourish.example.invalid';
  AuthSession.getToken = () => 'nourish-token';
  expect(ApiService.nourish.isConfigured()).toBe(true);

  global.fetch
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ linked: true }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        date: '2026-12-07',
        timezone: 'Asia/Jakarta',
        incompleteCount: 2,
        totals: { caloriesKcal: 1420 },
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        recommended: true,
        safetyLevel: 'review_recommended',
        safetyNotes: ['Konsultasikan target natrium.'],
        professionals: [{ id: 'pro-1', display_name: 'Dr. Gizi' }],
      }),
    });

  const status = await ApiService.nourish.linkStatus();
  expect(status.linked).toBe(true);
  expect(global.fetch.mock.calls[0][0]).toBe('https://nourish.example.invalid/api/v1/auth/ambatufit');
  expect(global.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer nourish-token');

  const summary = await ApiService.nourish.dailySummary('2026-12-07', 'Asia/Jakarta');
  expect(summary.incompleteCount).toBe(2);
  expect(global.fetch.mock.calls[1][0]).toContain(
    '/api/v1/consumption/daily-summary?date=2026-12-07&timezone=Asia%2FJakarta',
  );

  const offer = await ApiService.nourish.bookingOffer();
  expect(offer.recommended).toBe(true);
  expect(offer.safetyLevel).toBe('review_recommended');

  delete process.env.EXPO_PUBLIC_NOURISH_API_BASE_URL;
});

test('userMessage provides uniform Indonesian messages for 404, 409, 422, 429, 500, and 503', () => {
  expect(userMessage(new ApiError({ status: 404 }))).toContain('tidak ditemukan');
  expect(userMessage(new ApiError({ status: 409 }))).toContain('tidak lagi tersedia');
  expect(userMessage(new ApiError({ status: 422 }))).toContain('Periksa kembali');
  expect(userMessage(new ApiError({ status: 429 }))).toContain('Terlalu banyak');
  expect(userMessage(new ApiError({ status: 500 }))).toContain('kendala pada server');
  expect(userMessage(new ApiError({ status: 503 }))).toContain('tidak tersedia');
});

test('knowledge.sources validates GET /knowledge/sources and nourish.nutritionPlan handles null', async () => {
  global.fetch
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        items: [{ source_id: 'SRC-01', title: 'Kemenkes RI', verification_status: 'verified' }],
        total: 1,
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => null,
    });

  const sources = await ApiService.knowledge.sources();
  expect(sources.items[0].source_id).toBe('SRC-01');
  expect(global.fetch.mock.calls[0][0]).toContain('/knowledge/sources');

  process.env.EXPO_PUBLIC_NOURISH_API_BASE_URL = 'https://nourish.example.invalid';
  const plan = await ApiService.nourish.nutritionPlan();
  expect(plan).toBeNull();
  delete process.env.EXPO_PUBLIC_NOURISH_API_BASE_URL;
});

test('AmbatuNourish v1.0.0 endpoints validate products, assessments, max-3 compare, and 401 session clear', async () => {
  process.env.EXPO_PUBLIC_NOURISH_API_BASE_URL = 'https://nourish.example.invalid';
  AuthSession.getToken = () => 'bearer-nourish';
  AuthSession.clear.mockClear();

  await expect(
    ApiService.nourish.compareProducts({ productIds: ['p1', 'p2', 'p3', 'p4'] }),
  ).rejects.toMatchObject({ status: 422, code: 'invalid_request' });
  expect(global.fetch).not.toHaveBeenCalled();

  global.fetch
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ items: [{ id: 'p1', brand: 'Fiesta', name: 'Dada Ayam' }], total: 1 }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ status: 'COCOK', evidence: ['Gula aman.'] }),
    })
    .mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: { get: () => null },
      json: async () => ({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Token kedaluwarsa',
        data: { reason: 'expired' },
      }),
    });

  const prods = await ApiService.nourish.products({ q: 'ayam', page: 1 });
  expect(prods.items[0].brand).toBe('Fiesta');
  expect(global.fetch.mock.calls[0][0]).toContain('/products?q=ayam&page=1');

  const assessed = await ApiService.nourish.assessProduct({ productId: 'p1' });
  expect(assessed.status).toBe('COCOK');

  await expect(ApiService.nourish.favorites()).rejects.toMatchObject({
    status: 401,
    code: 'UNAUTHORIZED',
    message: 'Token kedaluwarsa',
    data: { reason: 'expired' },
  });
  expect(AuthSession.clear).not.toHaveBeenCalled();
  delete process.env.EXPO_PUBLIC_NOURISH_API_BASE_URL;
});
