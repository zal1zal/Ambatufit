import { AuthSession } from './AuthSession';
import { ApiError } from './apiErrors';
import {
  assessmentInputSchema,
  assessmentResultSchema,
  bookingInputSchema,
  evidenceSchema,
  monitoringInputSchema,
  profileUpdateSchema,
  registerInputSchema,
  accountUpdateInputSchema,
  passwordChangeInputSchema,
  passwordChangeResponseSchema,
  logoutResponseSchema,
  listSchema, userSchema, loginSchema, profileSchema, assessmentListItemSchema,
  guidanceSchema, monitoringSchema, medicationDetailSchema, medicationInformationSchema,
  professionalSchema, slotSchema, bookingSchema,
  consentInputSchema, consentSchema, capabilitiesSchema, sharedAssessmentSchema,
  nutritionSchema, gymsSchema,
  diseaseSearchSchema, diseaseDetailSchema,
  medicationProductSearchSchema, medicationProductSchema, knowledgeSourceSchema,
  conversationSchema, chatMessageSchema, chatTurnSchema,
  personalizedPlanSchema, progressSummarySchema,
  ambatuMoveEnvelopeSchema, ambatuMoveFacilitySchema, ambatuMoveGymSchema,
  nourishLinkStatusSchema, nourishPlanSchema, nourishConflictsSchema,
  nourishDailyTargetsSchema, nourishDailySummarySchema, nourishPreferenceSchema,
  nourishBookingOfferSchema, nourishProductSchema, nourishProductListSchema,
  nourishProductAssessmentSchema, nourishMealAssessmentSchema,
  nourishComparisonResponseSchema, nourishCompareInputSchema,
  nourishFavoriteListSchema, nourishMealPlanListSchema,
} from '../contracts/schemas';
import { z } from 'zod';

const DEFAULT_CORE_URL = 'https://ambatufit.stei.fun/api/v1';
const DEFAULT_INTEGRATION_URL = 'https://ambatufit.stei.fun/api/integration/v1';
const DEFAULT_MOVE_URL = 'https://nizdri.stei.fun/api/v1';
const DEFAULT_NOURISH_URL = 'https://stb.stei.fun/api/v1';

const CORE = process.env.EXPO_PUBLIC_API_BASE_URL || DEFAULT_CORE_URL;
const INTEGRATION = process.env.EXPO_PUBLIC_INTEGRATION_API_BASE_URL || DEFAULT_INTEGRATION_URL;
const getMoveBase = () => process.env.EXPO_PUBLIC_MOVE_API_BASE_URL || DEFAULT_MOVE_URL;
const getMoveApiKey = () => process.env.EXPO_PUBLIC_MOVE_API_KEY || '';
const getNourishBase = () => {
  const raw = process.env.EXPO_PUBLIC_NOURISH_API_BASE_URL;
  if (raw === 'disabled') return '';
  const target = (raw || DEFAULT_NOURISH_URL).trim();
  if (!target) return '';
  const cleaned = target.replace(/\/$/, '');
  return cleaned.endsWith('/api/v1') ? cleaned : `${cleaned}/api/v1`;
};
const TIMEOUT = 10000;
export function requireApiBaseUrls({ integration = false } = {}) {
  if (!validBase(CORE, '/api/v1')) throw new Error('EXPO_PUBLIC_API_BASE_URL must end in /api/v1');
  if (integration && !validBase(INTEGRATION, '/integration/v1'))
    throw new Error('EXPO_PUBLIC_INTEGRATION_API_BASE_URL must end in /integration/v1');
  return { CORE, INTEGRATION };
}
function validBase(base, suffix) {
  if (!base) return false;
  try {
    const parsed = new URL(base);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password && !parsed.search && !parsed.hash && parsed.pathname.replace(/\/$/, '').endsWith(suffix);
  } catch { return false; }
}
function url(base, path) {
  if (!base || !path.startsWith('/'))
    throw new ApiError({ code: 'not_configured', message: 'Alamat layanan belum dikonfigurasi.' });
  return `${base.replace(/\/$/, '')}${path}`;
}
async function request({
  base = CORE,
  path,
  method = 'GET',
  body,
  auth = true,
  clearSessionOn401 = auth,
  headers = {},
  timeout = TIMEOUT,
}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const token = AuthSession.getToken();
    const response = await fetch(url(base, path), {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const requestId = response.headers?.get?.('x-request-id') || null;
    if (response.status === 204) return null;
    let data = null;
    try {
      data = await response.json();
    } catch {}
    if (!response.ok) {
      const envelope = data?.error || {};
      if (response.status === 401 && clearSessionOn401) await AuthSession.clear();
      throw new ApiError({
        status: response.status,
        code: envelope.code || data?.code || `http_${response.status}`,
        requestId: envelope.request_id || data?.meta?.request_id || requestId,
        message: envelope.message || data?.message || 'Permintaan belum dapat diproses.',
        data: data?.data ?? envelope.data ?? data,
      });
    }
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError({
      code: error?.name === 'AbortError' ? 'timeout' : 'network_error',
      message:
        error?.name === 'AbortError'
          ? 'Waktu tunggu habis. Periksa koneksi lalu coba lagi.'
          : 'Layanan sedang tidak dapat dihubungi.',
    });
  } finally {
    clearTimeout(timer);
  }
}
const core = (path, method = 'GET', body) => request({ path, method, body });
const move = (path) => {
  const apiKey = getMoveApiKey();
  return request({
    base: getMoveBase(),
    path,
    auth: false,
    headers: apiKey ? { 'X-API-Key': apiKey } : {},
  });
};
let nourishMemoryToken = null;

const nourish = async (path, method = 'GET', body, { auth = true, clearSessionOn401 = false } = {}) => {
  const base = getNourishBase();
  if (!base) {
    throw new ApiError({
      code: 'not_configured',
      message: 'Layanan AmbatuNourish belum dikonfigurasi.',
    });
  }
  const usingMemoryToken = Boolean(auth && nourishMemoryToken);
  const extraHeaders = usingMemoryToken ? { Authorization: `Bearer ${nourishMemoryToken}` } : {};
  try {
    return await request({
      base,
      path,
      method,
      body,
      auth: auth && !usingMemoryToken,
      clearSessionOn401,
      headers: extraHeaders,
    });
  } catch (err) {
    if (err?.status === 401 && usingMemoryToken) {
      nourishMemoryToken = null;
    }
    throw err;
  }
};
const partner = async (path) => {
  try {
    return await request({ base: INTEGRATION, path, timeout: 8000 });
  } catch (err) {
    if ((err?.code === 'network_error' || err?.code === 'timeout') && CORE) {
      const coreIntegrationBase = CORE.replace(/\/api\/v1\/?$/, '/api/integration/v1');
      if (coreIntegrationBase !== INTEGRATION) {
        return await request({ base: coreIntegrationBase, path, timeout: 8000 });
      }
    }
    throw err;
  }
};
const checked = async (schema, response) => validateResponse(schema, await response);
const qs = (values) => {
  const p = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};
function validate(schema, value) {
  try {
    return schema.parse(value);
  } catch {
    throw new ApiError({
      status: 422,
      code: 'invalid_request',
      message: 'Periksa kembali data yang Anda masukkan.',
    });
  }
}
function validateResponse(schema, value) {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new ApiError({
      code: 'invalid_response',
      message: 'Format data dari layanan belum dapat dibaca.',
    });
  return parsed.data;
}
export const ApiService = {
  auth: {
    register: (email, password, displayName) =>
      checked(
        userSchema,
        request({
          path: '/auth/register',
          method: 'POST',
          body: validate(registerInputSchema, {
            email,
            password,
            ...(displayName !== undefined ? { display_name: displayName } : {}),
          }),
          auth: false,
        }),
      ),
    login: async (email, password) => {
      const data = await checked(loginSchema, request({ path: '/auth/login', method: 'POST', body: { email, password }, auth: false }));
      if (data?.access_token) await AuthSession.set(data.access_token);
      return data;
    },
    me: () => checked(userSchema, core('/auth/me')),
    updateAccount: (payload) =>
      checked(userSchema, core('/auth/me', 'PUT', validate(accountUpdateInputSchema, payload))),
    changePassword: (currentPassword, newPassword) =>
      checked(
        passwordChangeResponseSchema,
        core(
          '/auth/change-password',
          'POST',
          validate(passwordChangeInputSchema, {
            current_password: currentPassword,
            new_password: newPassword,
          }),
        ),
      ),
    logout: async () => {
      try {
        return await checked(logoutResponseSchema, core('/auth/logout', 'POST'));
      } finally {
        await AuthSession.clear();
      }
    },
  },
  profile: {
    get: () => checked(profileSchema, core('/profile')),
    update: (profile) => checked(profileSchema, core('/profile', 'PUT', validate(profileUpdateSchema, profile))),
  },
  assessments: {
    evidences: async () => {
      const data = await core('/assessments/evidences');
      if (!listSchema(evidenceSchema).safeParse(data).success)
        throw new ApiError({
          code: 'invalid_response',
          message: 'Katalog pertanyaan dari layanan belum dapat dibaca.',
        });
      return data;
    },
    create: async (input) =>
      validateResponse(
        assessmentResultSchema,
        await request({
          path: '/assessments',
          method: 'POST',
          body: validate(assessmentInputSchema, input),
          timeout: 30000,
        }),
      ),
    analyzeText: (payload) =>
      request({ path: '/assessments/analyze-text', method: 'POST', body: payload, timeout: 30000 }),
    list: (limit = 20, offset = 0) => checked(listSchema(assessmentListItemSchema), core(`/assessments${qs({ limit, offset })}`)),
    get: async (id) =>
      validateResponse(
        assessmentResultSchema,
        await core(`/assessments/${encodeURIComponent(id)}`),
      ),
  },
  guidance: {
    get: () => checked(guidanceSchema, core('/guidance')),
    ask: (payload) =>
      request({ path: '/guidance/ask', method: 'POST', body: payload, timeout: 30000 }),
  },
  medications: {
    search: ({ query, indication, limit = 20, offset = 0 } = {}) =>
      checked(
        medicationInformationSchema,
        request({
          path: `/medications${qs({ query, indication, limit, offset })}`,
          timeout: 25000,
        }),
      ),
    get: (id) => checked(medicationDetailSchema, core(`/medications/${encodeURIComponent(id)}`)),
    barcodeLookup: (code) =>
      request({ path: `/medications/barcode-lookup${qs({ code })}`, timeout: 25000 }),
    forAssessment: (assessmentId) =>
      checked(
        medicationInformationSchema,
        request({
          path: `/assessments/${encodeURIComponent(assessmentId)}/medication-information`,
          timeout: 25000,
        }),
      ),
  },
  monitoring: {
    list: (limit = 20, offset = 0) => checked(listSchema(monitoringSchema), core(`/monitoring/entries${qs({ limit, offset })}`)),
    create: (entry) => checked(monitoringSchema, core('/monitoring/entries', 'POST', validate(monitoringInputSchema, entry))),
  },
  professionals: {
    list: (specialty) => checked(listSchema(professionalSchema), core(`/professionals${qs({ specialty })}`)),
    slots: (id) => checked(listSchema(slotSchema), core(`/professionals/${encodeURIComponent(id)}/slots`)),
  },
  bookings: {
    create: (professionalId, slotId) =>
      checked(bookingSchema, core(
        '/bookings',
        'POST',
        validate(bookingInputSchema, { professional_id: professionalId, slot_id: slotId }),
      )),
    list: () => checked(listSchema(bookingSchema), core('/bookings')),
  },
  consents: {
    grantAssessmentSharing: (payload) => checked(consentSchema, core('/consents/assessment-sharing', 'POST', validate(consentInputSchema, payload))),
    revokeAssessmentSharing: (id) =>
      core(`/consents/assessment-sharing/${encodeURIComponent(id)}`, 'DELETE'),
  },
  integration: {
    nutritionFoods: (query) => checked(nutritionSchema, partner(`/nutrition/foods${qs({ query })}`)),
    fitnessGyms: (city, geo = {}) =>
      checked(
        gymsSchema,
        partner(
          `/fitness/gyms${qs({
            city,
            latitude: geo?.latitude,
            longitude: geo?.longitude,
            radius_km: geo?.radius_km,
          })}`,
        ),
      ),
  },
  professional: {
    sharedAssessment: (id) =>
      checked(sharedAssessmentSchema, core(`/professional/bookings/${encodeURIComponent(id)}/shared-assessment`)),
  },
  diseases: {
    search: (query = '', limit = 10, offset = 0) =>
      checked(diseaseSearchSchema, core(`/diseases${qs({ query, limit, offset })}`)),
    get: (id) => checked(diseaseDetailSchema, core(`/diseases/${encodeURIComponent(id)}`)),
  },
  knowledgeMedications: {
    search: (query = '', limit = 10, offset = 0) =>
      checked(
        medicationProductSearchSchema,
        core(`/knowledge/medications${qs({ query, limit, offset })}`),
      ),
    get: (id) =>
      checked(medicationProductSchema, core(`/knowledge/medications/${encodeURIComponent(id)}`)),
    sources: () => checked(listSchema(knowledgeSourceSchema), core('/knowledge/sources')),
  },
  knowledge: {
    sources: () => checked(listSchema(knowledgeSourceSchema), core('/knowledge/sources')),
  },
  conversations: {
    list: () => checked(listSchema(conversationSchema), core('/conversations')),
    create: (title) =>
      checked(conversationSchema, core('/conversations', 'POST', { ...(title ? { title } : {}) })),
    messages: (id) =>
      checked(listSchema(chatMessageSchema), core(`/conversations/${encodeURIComponent(id)}/messages`)),
    sendMessage: (id, message) =>
      checked(
        chatTurnSchema,
        request({ path: `/conversations/${encodeURIComponent(id)}/messages`, method: 'POST', body: { message }, timeout: 25000 }),
      ),
    remove: (id) => core(`/conversations/${encodeURIComponent(id)}`, 'DELETE'),
  },
  plans: {
    list: () => checked(listSchema(personalizedPlanSchema), core('/plans')),
    get: (id) => checked(personalizedPlanSchema, core(`/plans/${encodeURIComponent(id)}`)),
    createDraft: (payload = {}) =>
      checked(
        personalizedPlanSchema,
        request({ path: '/plans/draft', method: 'POST', body: payload, timeout: 30000 }),
      ),
    activate: (id) =>
      checked(personalizedPlanSchema, core(`/plans/${encodeURIComponent(id)}/activate`, 'POST')),
    revise: (id, payload) =>
      checked(
        personalizedPlanSchema,
        request({
          path: `/plans/${encodeURIComponent(id)}/revise`,
          method: 'POST',
          body: payload,
          timeout: 30000,
        }),
      ),
  },
  progress: {
    summary: () => checked(progressSummarySchema, core('/progress/summary')),
  },
  move: {
    facilities: () =>
      checked(
        ambatuMoveEnvelopeSchema(z.array(ambatuMoveFacilitySchema)),
        move('/facilities'),
      ),
    gyms: ({
      q,
      latitude,
      longitude,
      radius_km,
      facility,
      equipment,
      verification_status,
      limit = 20,
      offset = 0,
    } = {}) =>
      checked(
        ambatuMoveEnvelopeSchema(z.array(ambatuMoveGymSchema)),
        move(
          `/gyms${qs({
            q,
            latitude,
            longitude,
            radius_km,
            facility,
            equipment,
            verification_status,
            limit,
            offset,
          })}`,
        ),
      ),
    gymDetail: (gymId) =>
      checked(
        ambatuMoveEnvelopeSchema(ambatuMoveGymSchema),
        move(`/gyms/${encodeURIComponent(gymId)}`),
      ),
    gymFacilities: (gymId) =>
      checked(
        ambatuMoveEnvelopeSchema(z.array(ambatuMoveFacilitySchema)),
        move(`/gyms/${encodeURIComponent(gymId)}/facilities`),
      ),
  },
  nourish: {
    isConfigured: () => Boolean(getNourishBase()),
    hasToken: () => Boolean(nourishMemoryToken),
    clearToken: () => {
      nourishMemoryToken = null;
    },
    login: async (email, password) => {
      const data = await nourish('/auth/login', 'POST', { email, password }, { auth: false });
      const tok = data?.access_token || data?.accessToken || data?.token || data?.data?.access_token || data?.data?.token;
      if (tok) nourishMemoryToken = tok;
      return data;
    },
    linkStatus: () => checked(nourishLinkStatusSchema, nourish('/auth/ambatufit')),
    linkAccount: (payload = {}) =>
      checked(nourishLinkStatusSchema, nourish('/auth/ambatufit/link', 'POST', payload)),
    unlinkAccount: () => nourish('/auth/ambatufit/link', 'DELETE'),
    nutritionPlan: async () => {
      const res = await nourish('/nutrition-plan');
      if (res === null) return null;
      return validateResponse(nourishPlanSchema, res);
    },
    bookingOffer: () => checked(nourishBookingOfferSchema, nourish('/nutrition-plan/booking-offer')),
    conflicts: () => checked(nourishConflictsSchema, nourish('/nutrition-plan/conflicts')),
    dailyTargets: () => checked(nourishDailyTargetsSchema, nourish('/consumption/daily-targets')),
    dailySummary: (date, timezone = 'Asia/Jakarta') =>
      checked(
        nourishDailySummarySchema,
        nourish(`/consumption/daily-summary${qs({ date, timezone })}`),
      ),
    mealPlans: ({ from, to } = {}) =>
      checked(nourishMealPlanListSchema, nourish(`/meal-plans${qs({ from, to })}`)),
    favorites: () => checked(nourishFavoriteListSchema, nourish('/favorites')),
    preferences: () =>
      checked(
        z.union([nourishPreferenceSchema, z.array(nourishPreferenceSchema)]),
        nourish('/preferences'),
      ),
    updatePreference: (id, payload) =>
      checked(
        nourishPreferenceSchema,
        nourish(`/preferences/${encodeURIComponent(id)}`, 'PUT', payload),
      ),
    products: ({ q, page, source } = {}) =>
      checked(nourishProductListSchema, nourish(`/products${qs({ q, page, source })}`)),
    productDetail: (id) =>
      checked(nourishProductSchema, nourish(`/products/${encodeURIComponent(id)}`)),
    assessProduct: (payload) =>
      checked(nourishProductAssessmentSchema, nourish('/assessment/product', 'POST', payload)),
    assessMeal: (payload) =>
      checked(nourishMealAssessmentSchema, nourish('/assessment/meal', 'POST', payload)),
    compareProducts: async (payload) =>
      checked(
        nourishComparisonResponseSchema,
        nourish('/assessment/compare', 'POST', validate(nourishCompareInputSchema, payload)),
      ),
  },
  system: { capabilities: () => checked(capabilitiesSchema, core('/system/capabilities')) },
};
