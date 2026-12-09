import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  IconAssistant,
  IconConsult,
  IconDisease,
  IconGuideBook,
  IconGym,
  IconMedication,
  IconNutrition,
  IconPlan,
  IconProgressChart,
  IconSymptom,
} from '../components/FeatureIcons';
import {
  BannerAccentVisual,
  Card,
  ContentCard,
  DarkHeroCard,
  PrimaryButton,
  SafetyNotice,
  SecondaryButton,
  StatusBadge,
  uiStyles as styles,
} from '../components/UI';
import { PagedShortcutGrid } from '../components/PagedShortcutGrid';
import { useAuth } from '../state/AuthContext';
import { GOAL_LABEL_ID, useRemote, guidanceReadiness, Page } from './screenHelpers';

export function HomeScreen({ navigation }) {
  const auth = useAuth();
  const { width: windowWidth } = useWindowDimensions();
  const guidance = useRemote(() => ApiService.guidance.get(), [], navigation);
  const [profile, setProfile] = useState(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselWidth, setCarouselWidth] = useState(0);

  useEffect(() => {
    let alive = true;
    ApiService.profile
      ?.get?.()
      ?.then((res) => {
        if (alive && res) setProfile(res);
      })
      ?.catch(() => { });
    return () => {
      alive = false;
    };
  }, []);

  const readiness = guidanceReadiness(guidance.data);
  const displayName = profile?.display_name || auth?.user?.display_name || '';
  const rawBmi =
    Number(profile?.height_cm) > 0 && Number(profile?.weight_kg) > 0
      ? Number(profile.weight_kg) / (Number(profile.height_cm) / 100) ** 2
      : NaN;
  const bmi = Number.isFinite(rawBmi) ? rawBmi.toFixed(1) : null;
  const bmiCategory = !Number.isFinite(rawBmi)
    ? null
    : rawBmi < 18.5
      ? 'Kurus'
      : rawBmi < 25
        ? 'Normal'
        : rawBmi < 30
          ? 'Berlebih'
          : 'Obesitas';
  const profileIncomplete =
    profile &&
    (!profile.height_cm || !profile.weight_kg || !profile.busy_hours || !profile.personal_notes);

  const fallbackWidth = Math.max(280, Math.min(windowWidth || 390, tokens.layout.contentMaxWidth) - 32);
  const slideWidth = carouselWidth > 0 ? carouselWidth : fallbackWidth;
  const isCompact = (windowWidth || 390) < 375;

  const shortcuts = [
    { key: 'assess', label: 'Cek Gejala', icon: IconSymptom, route: ROUTES.SymptomAssessment },
    { key: 'plan', label: 'Rencana', icon: IconPlan, route: ROUTES.PersonalizedPlan },
    { key: 'meds', label: 'Info Obat', icon: IconMedication, route: ROUTES.Medications },
    { key: 'gyms', label: 'Gym', icon: IconGym, route: ROUTES.Gyms },
    { key: 'nutrition', label: 'Info Gizi', icon: IconNutrition, route: ROUTES.Nutrition },
    { key: 'disease', label: 'Penyakit', icon: IconDisease, route: ROUTES.DiseaseSearch },
    { key: 'assistant', label: 'Asisten AI', icon: IconAssistant, route: ROUTES.AssistantChat },
    { key: 'consult', label: 'Konsultasi', icon: IconConsult, route: ROUTES.Professionals },
    { key: 'guide', label: 'Panduan', icon: IconGuideBook, route: ROUTES.Guidance },
    { key: 'progress', label: 'Progres', icon: IconProgressChart, route: ROUTES.Progress },
  ];

  const handleBannerScroll = (event) => {
    const offsetX = event?.nativeEvent?.contentOffset?.x || 0;
    const idx = Math.round(offsetX / Math.max(slideWidth, 1));
    setActiveSlide(Math.max(0, Math.min(2, idx)));
  };

  return (
    <Page
      navigation={navigation}
      route={{ name: 'Home' }}
      title={displayName ? `Halo, ${displayName}` : 'Pantau Kesehatanmu'}
    >
      {readiness === 'needs_review' ? (
        <SafetyNotice
          level="review_recommended"
          title="Perlu Tinjauan Dokter"
          message="Aktivitas fisik berat ditunda sementara hingga keluhan Anda ditinjau dokter."
        />
      ) : null}

      {/* Top Info Banner Carousel (3 slides + pagination dots) */}
      <View
        style={{ gap: 8, width: '100%' }}
        onLayout={(e) => {
          const w = Math.floor(e?.nativeEvent?.layout?.width || 0);
          if (w > 0 && w !== carouselWidth) setCarouselWidth(w);
        }}
      >
        <ScrollView
          horizontal
          pagingEnabled
          snapToInterval={slideWidth}
          snapToAlignment="start"
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          onMomentumScrollEnd={handleBannerScroll}
        >
          <View style={{ width: slideWidth, paddingRight: 2 }}>
            <DarkHeroCard
              style={{ minHeight: isCompact ? 168 : 180, justifyContent: 'space-between' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text style={[styles.sectionTitle, { color: tokens.color.textOnDark }]}>
                    Cek Gejala dengan AI
                  </Text>
                  <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0 }]}>
                    Penilaian awal terstruktur. Bukan diagnosis medis.
                  </Text>
                </View>
                <BannerAccentVisual kind="symptom" size={56} />
              </View>
              <PrimaryButton
                title="Mulai Cek Gejala"
                onPress={() => navigation.navigate(ROUTES.SymptomAssessment)}
                style={{ marginTop: 8 }}
              />
            </DarkHeroCard>
          </View>

          <View style={{ width: slideWidth, paddingRight: 2 }}>
            <ContentCard
              tone="accent"
              compact={false}
              style={{ minHeight: isCompact ? 168 : 180, justifyContent: 'space-between' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text style={styles.sectionTitle}>Rencana & Info Gizi</Text>
                  <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                    Target harian disesuaikan dengan profil gizi Anda.
                  </Text>
                </View>
                <BannerAccentVisual kind="nutrition" size={56} />
              </View>
              <SecondaryButton
                title="Lihat Rencana"
                onPress={() => navigation.navigate(ROUTES.PersonalizedPlan)}
                style={{ marginTop: 8 }}
              />
            </ContentCard>
          </View>

          <View style={{ width: slideWidth, paddingRight: 2 }}>
            <ContentCard
              tone="light"
              compact={false}
              style={{ minHeight: isCompact ? 168 : 180, justifyContent: 'space-between' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text style={styles.sectionTitle}>Catat kondisi hari ini</Text>
                  <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                    Simpan keluhan atau kebiasaan harian.
                  </Text>
                </View>
                <BannerAccentVisual kind="progress" size={56} />
              </View>
              <SecondaryButton
                title="Catat Kondisi"
                onPress={() => navigation.navigate(ROUTES.Progress)}
                style={{ marginTop: 8 }}
              />
            </ContentCard>
          </View>
        </ScrollView>

        <View
          accessibilityRole="adjustable"
          accessibilityLabel={`Slide ${activeSlide + 1} dari 3`}
          style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}
        >
          {[0, 1, 2].map((idx) => (
            <View
              key={idx}
              style={{
                width: 6,
                height: 6,
                borderRadius: tokens.radius.pill,
                backgroundColor: activeSlide === idx ? tokens.color.accent : tokens.color.border,
              }}
            />
          ))}
        </View>
      </View>

      {/* Paged Shortcut Grid (4 tombol per halaman) */}
      <PagedShortcutGrid
        title="Akses cepat"
        items={shortcuts}
        pageSize={4}
        isCompact={isCompact}
        onSelectItem={(item) => navigation.navigate(item.route)}
      />

      {/* 1 Kartu Ringkasan Dinamis */}
      <Card style={{ padding: 16, gap: 8, marginTop: 4 }}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Text style={[styles.cardTitle, { marginTop: 0, flexShrink: 1 }]}>Ringkasan hari ini</Text>
          {bmi ? (
            <StatusBadge
              label={`Indeks Massa Tubuh ${bmi}${bmiCategory ? ` · ${bmiCategory}` : ''}`}
              variant={bmiCategory === 'Normal' ? 'active' : 'info'}
            />
          ) : null}
        </View>
        <Text style={[styles.bodySmall, { marginTop: 0 }]}>
          {profile
            ? [
              GOAL_LABEL_ID[profile.health_goal] || 'Kesehatan Personal',
              profile.city || null,
            ]
              .filter(Boolean)
              .join(' · ')
            : 'Profil kesehatan belum dilengkapi.'}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginTop: 4 }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate(ROUTES.Progress)}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text
              style={{
                fontFamily: fontFamilies.bodySemiBold,
                fontSize: 16,
                lineHeight: 22,
                letterSpacing: 0.1,
                color: tokens.color.accent,
              }}
            >
              Lihat Perkembangan →
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate(ROUTES.AssessmentHistory)}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text
              style={{
                fontFamily: fontFamilies.bodySemiBold,
                fontSize: 14,
                lineHeight: 20,
                color: tokens.color.textMuted,
              }}
            >
              Riwayat penilaian
            </Text>
          </Pressable>
        </View>
        {profileIncomplete ? (
          <SecondaryButton
            title="Lengkapi Data Personal & Kesibukan"
            onPress={() => navigation.navigate(ROUTES.HealthProfileEdit)}
          />
        ) : null}
      </Card>
    </Page>
  );
}

export default HomeScreen;
