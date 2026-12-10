import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { buildPlanGymProfile, rankGymsForCase } from '../src/services/planGymMatcher';
import { PersonalizedPlanScreen } from '../src/screens/PersonalizedPlanScreen';
import { ApiService } from '../src/services/ApiService';

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('../assets/icon-next.svg', () => 'View');

jest.mock('../src/services/ApiService', () => ({
  ApiService: {
    profile: { get: jest.fn() },
    plans: {
      list: jest.fn(),
      createDraft: jest.fn(),
      activate: jest.fn(),
      revise: jest.fn(),
    },
    move: {
      gyms: jest.fn(),
    },
    integration: {
      fitnessGyms: jest.fn(),
    },
  },
}));

const navigation = {
  navigate: jest.fn(),
  canGoBack: () => true,
  goBack: jest.fn(),
};

describe('planGymMatcher (pencocokan gym dengan kasus/masalah pengguna)', () => {
  test('matches knee injury complaint to low-impact facilities and ranks matching gym higher', () => {
    const plan = {
      goal: 'active_lifestyle',
      safety_level: 'review_recommended',
      activity: { restricted_by_safety: true },
      personalization_basis: {
        reported_complaint: 'Nyeri lutut setelah futsal',
        activity_preferences: ['running'],
      },
    };
    const profile = buildPlanGymProfile(plan);
    expect(profile.caseId).toBe('knee_joint');
    expect(profile.safetyMode).toBe('caution');
    expect(profile.hasSpecificCase).toBe(true);
    expect(profile.recommendedFacilities.some((f) => /sepeda|yoga|renang/i.test(f))).toBe(true);
    expect(profile.avoidActivities.some((a) => /squat|lari/i.test(a))).toBe(true);

    const gyms = [
      { id: 'g-heavy', name: 'Powerlifting Gym', facilities: ['Locker'], equipment: ['Barbell', 'Squat Rack'] },
      { id: 'g-rehab', name: 'Harmony Studio', facilities: ['Studio Yoga', 'Kolam Renang'], equipment: ['Sepeda Statis'] },
    ];
    const ranked = rankGymsForCase(gyms, profile);
    expect(ranked[0].id).toBe('g-rehab');
    expect(ranked[0].matchedTags.length).toBeGreaterThan(0);
    expect(ranked[0].matchReason).toContain('Nyeri lutut setelah futsal');
  });

  test('blocks gym activity when plan safety_level is urgent', () => {
    const plan = {
      goal: 'general_wellbeing',
      safety_level: 'urgent',
      personalization_basis: { reported_complaint: 'Nyeri dada berat' },
    };
    const profile = buildPlanGymProfile(plan);
    expect(profile.safetyMode).toBe('blocked');
  });

  test('matches muscle_gain goal to strength facilities when no complaint exists', () => {
    const plan = {
      goal: 'muscle_gain',
      safety_level: 'none',
      personalization_basis: { health_goal: 'muscle_gain', activity_preferences: ['strength'] },
    };
    const profile = buildPlanGymProfile(plan);
    expect(profile.caseId).toBe('muscle_gain');
    expect(profile.safetyMode).toBe('ready');
    expect(profile.directoryEquipmentHint).toBe('dumbbell');
  });
});

describe('PersonalizedPlanScreen (tab Aktivitas & Gym sesuai kasus)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ApiService.profile.get.mockResolvedValue({ city: 'Bandung', allergies: ['kacang'] });
  });

  test('renders case-matched gym recommendations from AmbatuMove and passes params to GymsScreen', async () => {
    ApiService.plans.list.mockResolvedValue({
      items: [
        {
          id: 'plan-knee-1',
          version: 2,
          status: 'needs_review',
          goal: 'active_lifestyle',
          goal_summary: 'Pemulihan Nyeri Lutut',
          personalization_basis: {
            health_goal: 'active_lifestyle',
            dietary_preferences: ['balanced_meals'],
            activity_preferences: ['walking'],
            reported_complaint: 'Nyeri lutut kanan',
            recovery_focus_title: 'Pemulihan Sendi Lutut',
            recovery_focus: 'Utamakan latihan low-impact.',
          },
          habits: [],
          nutrition: {
            targets: { daily_calories_kcal: 2000, protein_g: 80, carbs_g: 250, fat_g: 60 },
            guidance_notes: [],
            foods: [{ id: 'f1', name: 'Susu Kacang Almond', calories_kcal: 60, protein_g: 2 }],
          },
          activity: {
            restricted_by_safety: true,
            gyms: [],
            guidance_notes: ['Tunda olahraga benturan tinggi.'],
          },
          safety_level: 'review_recommended',
          safety_notes: ['Keluhan lutut terdeteksi.'],
          rag_citations: [],
          monitoring_guidance: [],
          clarification_questions: [],
        },
      ],
    });
    ApiService.move.gyms.mockResolvedValue({
      data: [
        {
          id: 'gym-1',
          name: 'Bandung Wellness & Yoga',
          address: 'Jl. Dago No. 10, Bandung',
          latitude: -6.89,
          longitude: 107.61,
          facilities: ['Studio Yoga', 'Area Peregangan'],
          equipment: ['Sepeda Statis'],
          verification_status: 'verified',
        },
      ],
    });

    const view = render(
      <PersonalizedPlanScreen navigation={navigation} route={{ name: 'PersonalizedPlan' }} />,
    );

    await waitFor(() => expect(view.getByText('Pemulihan Nyeri Lutut')).toBeTruthy());

    // Switch to Aktivitas & Gym tab
    fireEvent.press(view.getByRole('button', { name: 'Aktivitas & Gym' }));

    await waitFor(() => expect(view.getAllByText('Bandung Wellness & Yoga').length).toBeGreaterThan(0));
    expect(view.getByText('Pemulihan & Latihan Ramah Sendi')).toBeTruthy();
    expect(view.getByText(/Hindari untuk kondisi ini/)).toBeTruthy();
    expect(view.getByText('Sumber: AmbatuMove')).toBeTruthy();

    // Navigate to Gyms directory with case-matched params
    fireEvent.press(view.getByRole('button', { name: 'Cari Gym untuk Rencana Ini' }));
    expect(navigation.navigate).toHaveBeenCalledWith(
      'Gyms',
      expect.objectContaining({
        initialQuery: 'Bandung',
        initialEquipment: 'sepeda',
        recommendedReason: expect.stringContaining('Nyeri lutut kanan'),
      }),
    );

    // Switch to Gizi & Kebiasaan tab and verify allergy warning on plan food
    fireEvent.press(view.getByRole('button', { name: 'Gizi & Kebiasaan' }));
    await waitFor(() => expect(view.getByText('Susu Kacang Almond')).toBeTruthy());
    expect(view.getByText(/Peringatan alergi profil: mengandung kacang/i)).toBeTruthy();
  });
});
