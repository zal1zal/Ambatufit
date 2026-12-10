import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import {
  computeDailyAdequacy,
  computeProductContribution,
  extractEvidenceSummary,
  mapSuitabilityBadge,
  mapTargetSourceLabel,
  summarizeTodayMonitoringMeals,
} from '../src/services/nutritionHelpers';
import {
  nourishDailySummarySchema,
  nourishDailyTargetsSchema,
} from '../src/contracts/schemas';
import { NutritionScreen } from '../src/screens/NutritionScreen';
import { ApiService } from '../src/services/ApiService';
import { ApiError } from '../src/services/apiErrors';

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('../assets/icon-next.svg', () => 'View');

jest.mock('../src/services/ApiService', () => ({
  ApiService: {
    nourish: {
      isConfigured: jest.fn(() => true),
      login: jest.fn(),
      linkStatus: jest.fn(),
      nutritionPlan: jest.fn(),
      dailyTargets: jest.fn(),
      dailySummary: jest.fn(),
      preferences: jest.fn(),
      updatePreference: jest.fn(),
      bookingOffer: jest.fn(),
      products: jest.fn(),
      assessProduct: jest.fn(),
      compareProducts: jest.fn(),
    },
  },
}));

const navigation = { navigate: jest.fn(), canGoBack: () => true, goBack: jest.fn() };

describe('nutritionHelpers (kalkulasi kecukupan & mapping tanpa raw enum)', () => {
  test('calculates daily adequacy percentages and flags incompleteCount or null fields', () => {
    const result = computeDailyAdequacy(
      {
        incompleteCount: 2,
        totals: {
          caloriesKcal: 1420,
          proteinG: 68,
          carbsG: 176,
          fatG: 48,
          sugarG: 32,
          sodiumMg: null,
        },
      },
      {
        caloriesKcal: 2000,
        proteinG: 90,
        carbsG: 250,
        fatG: 65,
        sugarLimitG: 50,
        sodiumLimitMg: 2000,
      },
    );

    expect(result.percents.energy).toBe(71);
    expect(result.percents.protein).toBe(76);
    expect(result.percents.sugar).toBe(64);
    expect(result.percents.sodium).toBeNull();
    expect(result.hasNullNutrient).toBe(true);
    expect(result.hasIncompleteData).toBe(true);
  });

  test('maps suitability and target source enums to natural Indonesian without raw tokens', () => {
    expect(mapSuitabilityBadge('COCOK').label).toBe('Cocok');
    expect(mapSuitabilityBadge('KURANG_COCOK').label).toBe('Kurang Cocok');
    expect(mapSuitabilityBadge('BELUM_DAPAT_DINILAI').label).toBe('Belum Dapat Dinilai');
    expect(mapTargetSourceLabel('USER', false)).toBe('Target Pribadi');
    expect(mapTargetSourceLabel('NUTRITION_PLAN', true)).toBe('Rencana Gizi');

    const cleanedEvidence = extractEvidenceSummary({
      evidence: ['Status KURANG_COCOK berdasarkan OPEN_FOOD_FACTS'],
    });
    expect(cleanedEvidence).not.toMatch(/KURANG_COCOK|OPEN_FOOD_FACTS/);
    expect(cleanedEvidence).toContain('kurang cocok');
  });

  test('computes product contribution percentage against daily targets', () => {
    const label = computeProductContribution(
      { nutrients: { proteinG: 22, caloriesKcal: 180 } },
      { protein: 90, energy: 2000 },
    );
    expect(label).toBe('+22 g protein · 24% target harian');
  });

  test('handles wrapped envelopes, snake_case, numeric strings, and null/corrupt payloads without throwing', () => {
    const parsedTargets = nourishDailyTargetsSchema.parse({
      data: {
        source: 'NUTRITION_PLAN',
        daily_calories_kcal: '2200',
        protein_g: '110.5',
        carbs_g: '',
        fat_g: null,
        sugar_limit_g: '45',
        sodium_limit_mg: '1800',
      },
    });
    const parsedSummary = nourishDailySummarySchema.parse({
      data: {
        incomplete_count: '1',
        totals: {
          calories_kcal: '1100',
          protein_g: '55',
          carbs_g: '120',
          fat_g: '30',
        },
      },
    });

    const adequacy = computeDailyAdequacy(parsedSummary, parsedTargets);
    expect(adequacy.targets.energy).toBe(2200);
    expect(adequacy.targets.protein).toBe(110.5);
    expect(adequacy.consumed.energy).toBe(1100);
    expect(adequacy.percents.energy).toBe(50);
    expect(adequacy.incompleteCount).toBe(1);

    // Null / empty / invalid shapes never crash
    const empty = computeDailyAdequacy(null, undefined, null, null);
    expect(empty.consumed.energy).toBeNull();
    expect(empty.targets.energy).toBeNull();
  });

  test('summarizes today monitoring meal_logs safely including mixed string and object entries', () => {
    const now = new Date('2026-12-10T10:00:00');
    const summary = summarizeTodayMonitoringMeals(
      [
        {
          recorded_at: '2026-12-10T08:00:00',
          meal_logs: [
            { name: 'Nasi Ayam', calories_kcal: '450', protein_g: 32, carbs_g: 50, fat_g: 10 },
            'Pisang 1 buah',
          ],
        },
        {
          recorded_at: '2026-12-09T18:00:00',
          meal_logs: [{ name: 'Kemarin', calories_kcal: 999 }],
        },
      ],
      now,
    );
    expect(summary).not.toBeNull();
    expect(summary.mealCount).toBe(2);
    expect(summary.incompleteCount).toBe(1);
    expect(summary.totals.caloriesKcal).toBe(450);
    expect(summary.totals.proteinG).toBe(32);
  });
});

describe('NutritionScreen (Rekomendasi Produk, Bandingkan, Unlinked, Error)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ApiService.nourish.isConfigured.mockReturnValue(true);
  });

  test('renders daily adequacy, brand recommendations without raw enums, and compares selected products', async () => {
    ApiService.nourish.linkStatus.mockResolvedValue({ linked: true });
    ApiService.nourish.nutritionPlan.mockResolvedValue({
      sourceName: 'Dari AmbatuFit',
      version: 3,
      targets: { caloriesKcal: 2000, proteinG: 90, carbsG: 250, fatG: 65 },
    });
    ApiService.nourish.dailyTargets.mockResolvedValue({
      source: 'NUTRITION_PLAN',
      caloriesKcal: 2000,
      proteinG: 90,
      carbsG: 250,
      fatG: 65,
      sugarLimitG: 50,
      sodiumLimitMg: 2000,
    });
    ApiService.nourish.dailySummary.mockResolvedValue({
      incompleteCount: 2,
      totals: { caloriesKcal: 1420, proteinG: 68, carbsG: 176, fatG: 48, sugarG: 32, sodiumMg: 1260 },
    });
    ApiService.nourish.preferences.mockResolvedValue({
      id: 'pref-1',
      sugarLimitG: 10,
      sodiumLimitMg: 400,
      avoidedIngredients: ['Kacang', 'Susu'],
    });
    ApiService.nourish.bookingOffer.mockResolvedValue({ recommended: false, safetyLevel: 'none' });
    ApiService.nourish.products.mockResolvedValue({
      items: [
        {
          id: 'p1',
          brand: 'Fiesta',
          name: 'Dada Ayam Panggang',
          serving: '100 g / porsi',
          nutrients: { caloriesKcal: 165, proteinG: 22, sugarG: 1, sodiumMg: 290 },
        },
        {
          id: 'p2',
          brand: 'Fitbar',
          name: 'Multigrain Fruits',
          serving: '22 g / batang',
          nutrients: { caloriesKcal: 90, carbsG: 14, sugarG: 12, sodiumMg: 55 },
        },
      ],
    });
    ApiService.nourish.assessProduct
      .mockResolvedValueOnce({
        status: 'COCOK',
        evidence: ['Gula 1 g & natrium 290 mg aman di bawah batas porsi.'],
      })
      .mockResolvedValueOnce({
        status: 'KURANG_COCOK',
        evidence: ['Gula 12 g melebihi batas 10 g per porsi Anda.'],
      });
    ApiService.nourish.compareProducts.mockResolvedValue({
      columns: [
        {
          productId: 'p1',
          product: { id: 'p1', brand: 'Fiesta', name: 'Dada Ayam Panggang' },
          assessment: { status: 'COCOK', evidence: ['Tinggi protein & rendah gula.'] },
          nutrients: { caloriesKcal: 165, proteinG: 22, sugarG: 1, sodiumMg: 290 },
        },
        {
          productId: 'p2',
          product: { id: 'p2', brand: 'Fitbar', name: 'Multigrain Fruits' },
          assessment: { status: 'KURANG_COCOK', evidence: ['Gula di atas batas porsi.'] },
          nutrients: { caloriesKcal: 90, proteinG: 2, sugarG: 12, sodiumMg: 55 },
        },
      ],
    });

    const view = render(<NutritionScreen navigation={navigation} />);

    await waitFor(() => expect(view.getByText('Fiesta · Dada Ayam Panggang')).toBeTruthy());
    expect(view.getByText('Data belum lengkap · 2 catatan tanpa detail gizi.')).toBeTruthy();
    expect(view.getByText('Cocok')).toBeTruthy();
    expect(view.getByText('Kurang Cocok')).toBeTruthy();
    expect(view.getByText('+22 g protein · 24% target harian')).toBeTruthy();
    expect(view.queryByText(/COCOK|KURANG_COCOK|BELUM_DAPAT_DINILAI|OPEN_FOOD_FACTS/)).toBeNull();

    // Select 2 products and compare
    fireEvent.press(view.getByLabelText('Bandingkan Fiesta · Dada Ayam Panggang'));
    fireEvent.press(view.getByLabelText('Bandingkan Fitbar · Multigrain Fruits'));
    fireEvent.press(view.getByLabelText('Bandingkan Produk'));

    await waitFor(() => expect(view.getByText('165 kkal')).toBeTruthy());
    expect(view.getByText('22 g')).toBeTruthy();
    expect(view.getByText('1 g')).toBeTruthy();
    expect(view.getByText('290 mg')).toBeTruthy();
    expect(view.getByText('Tinggi protein & rendah gula.')).toBeTruthy();
    expect(ApiService.nourish.compareProducts).toHaveBeenCalledWith({ productIds: ['p1', 'p2'] });
  });

  test('renders unlinked state when linked is false and handles 429/503 error state gracefully', async () => {
    ApiService.nourish.linkStatus.mockResolvedValue({ linked: false });
    ApiService.nourish.nutritionPlan.mockResolvedValue(null);
    ApiService.nourish.dailyTargets.mockResolvedValue({ source: 'USER', caloriesKcal: 1900 });
    ApiService.nourish.dailySummary.mockResolvedValue({ totals: { caloriesKcal: 1000 } });
    ApiService.nourish.preferences.mockResolvedValue(null);
    ApiService.nourish.bookingOffer.mockResolvedValue({ recommended: false });
    ApiService.nourish.products.mockRejectedValue(
      new ApiError({ status: 429, code: 'rate_limited', message: 'Terlalu banyak permintaan.' }),
    );

    const view = render(<NutritionScreen navigation={navigation} />);

    await waitFor(() => expect(view.getByText('Hubungkan akun AmbatuNourish')).toBeTruthy());
    expect(view.getByText('Target Pribadi')).toBeTruthy();
    expect(view.queryByText('USER')).toBeNull();
    expect(view.getByText('Terlalu banyak permintaan. Coba lagi sebentar.')).toBeTruthy();
  });
});
