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
  Card,
  ContentCard,
  DarkHeroCard,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  TechnicalLabel,
  uiStyles as styles,
} from '../components/UI';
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
      ?.catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const readiness = guidanceReadiness(guidance.data);
  const displayName = profile?.display_name || auth?.user?.display_name || '';
  const bmi =
    profile?.height_cm && profile?.weight_kg
      ? (profile.weight_kg / (profile.height_cm / 100) ** 2).toFixed(1)
      : null;
  const profileIncomplete =
    profile &&
    (!profile.height_cm || !profile.weight_kg || !profile.busy_hours || !profile.personal_notes);

  const fallbackWidth = Math.max(280, Math.min(windowWidth || 390, tokens.layout.contentMaxWidth) - 32);
  const slideWidth = carouselWidth > 0 ? carouselWidth : fallbackWidth;
  const isCompact = (windowWidth || 390) < 375;

  const shortcuts = [
    { key: 'assess', label: 'Cek Gejala', icon: IconSymptom, route: ROUTES.SymptomAssessment },
    { key: 'plan', label: 'Rencana', icon: IconPlan, route: ROUTES.PersonalizedPlan },
    { key: 'nutrition', label: 'Nutrisi', icon: IconNutrition, route: ROUTES.Nutrition },
    { key: 'gyms', label: 'Gym', icon: IconGym, route: ROUTES.Gyms },
    { key: 'meds', label: 'Info Obat', icon: IconMedication, route: ROUTES.Medications },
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
      eyebrow="AMBATUFIT / BERANDA"
      title={displayName ? `HALO, ${displayName.toUpperCase()}` : 'PANTAU KESEHATANMU'}
      subtitle="Ringkasan layanan kesehatan personal"
    >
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
              eyebrow="PENILAIAN AWAL"
              rightLabel="01"
              title="Cek Gejala dengan AI"
              subtitle="Penilaian awal berdasarkan gejala terstruktur. Bukan diagnosis medis."
              style={{ minHeight: isCompact ? 188 : 203, justifyContent: 'space-between' }}
            >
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
              eyebrow="KEAMANAN & RENCANA"
              title="Rencana kesehatan Anda"
              subtitle="Lihat status rencana dan catatan keamanan."
              style={{ minHeight: isCompact ? 188 : 203, justifyContent: 'space-between' }}
            >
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
              eyebrow="CHECK-IN HARIAN"
              title="Catat kondisi hari ini"
              subtitle="Simpan perubahan yang Anda rasakan."
              style={{ minHeight: isCompact ? 188 : 203, justifyContent: 'space-between' }}
            >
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

      {/* Horizontal Scrollable Shortcut Icons (10 unique icons) */}
      <View style={{ gap: 8, marginTop: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.sectionTitle}>Akses cepat</Text>
          <TechnicalLabel>GESER →</TechnicalLabel>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: isCompact ? 8 : 10, paddingVertical: 2 }}
        >
          {shortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={() => navigation.navigate(item.route)}
                style={({ pressed }) => ({
                  width: isCompact ? 76 : 82,
                  minHeight: 84,
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  paddingTop: 4,
                  gap: 6,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <View
                  style={{
                    width: 54,
                    height: 48,
                    borderRadius: tokens.radius.md,
                    borderWidth: 1,
                    borderColor: tokens.color.border,
                    backgroundColor: tokens.color.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon width={24} color={tokens.color.text} />
                </View>
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: fontFamilies.bodyMedium,
                    fontSize: 12,
                    lineHeight: 16,
                    letterSpacing: 0.1,
                    color: tokens.color.text,
                    textAlign: 'center',
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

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
          {bmi ? <StatusBadge label={`IMT ${bmi}`} variant="info" /> : null}
        </View>
        <Text style={[styles.bodySmall, { marginTop: 0 }]}>
          {profile
            ? [
                GOAL_LABEL_ID[profile.health_goal] || 'Kesehatan Personal',
                profile.city ? `Domisili: ${profile.city}` : null,
                profile.busy_hours ? `Sibuk: ${profile.busy_hours}` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'Catat perkembangan Anda atau lihat riwayat sebelumnya.'}
        </Text>
        {readiness === 'needs_review' ? (
          <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.warning }]}>
            Rekomendasi olahraga ditunda sementara sampai keluhan Anda diperiksa dokter.
          </Text>
        ) : null}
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
