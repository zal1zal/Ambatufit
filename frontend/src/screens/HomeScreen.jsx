import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Image, Linking, Text, View, Pressable } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { t } from '../theme/copy';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import { assets } from '../theme/assets';
import {
  GymMapCard,
  getCurrentUserLocation,
  haversineKm,
  openGymInMaps,
} from '../components/GymMapCard';
import {
  CameraBarcodeScanner,
  Card,
  ConsentToggle,
  EvidenceInput,
  FormattedText,
  GuidanceCard,
  MedicationInformationCard,
  MedicationSafetyNotice,
  MedicationSourceAttribution,
  PageTitle,
  PrimaryButton,
  ProviderAttribution,
  ProfessionalCard,
  SafetyNotice,
  ScreenShell,
  ScreenState,
  SecondaryButton,
  ServiceStatusNotice,
  SimpleTable,
  TextField,
  TechnicalLabel,
  cleanWebCitations,
  formatIndonesianDate,
  formatSlotDateParts,
  uiStyles as styles,
} from '../components/UI';
import { useAuth } from '../state/AuthContext';
import {
  GOAL_LABEL_ID,
  PREF_LABEL_ID,
  PLAN_STATUS_LABEL_ID,
  BPOM_SCAN_PRESETS,
  toHumanPrefList,
  records,
  getError,
  findMatchedAllergies,
  useRemote,
  guidanceReadiness,
  DataState,
  Page,
} from './screenHelpers';

export function HomeScreen({ navigation }) {
  const auth = useAuth();
  const guidance = useRemote(() => ApiService.guidance.get(), [], navigation);
  const [profile, setProfile] = useState(null);
  useEffect(() => {
    let alive = true;
    ApiService.profile
      ?.get?.()
      .then((res) => {
        if (alive && res) setProfile(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const readiness = guidanceReadiness(guidance.data);
  const displayName = profile?.display_name || auth?.user?.display_name || '';
  const bmi =
    profile?.height_cm && profile?.weight_kg
      ? (profile.weight_kg / ((profile.height_cm / 100) ** 2)).toFixed(1)
      : null;
  const profileIncomplete =
    profile &&
    (!profile.height_cm || !profile.weight_kg || !profile.busy_hours || !profile.personal_notes);
  return (
    <Page
      navigation={navigation}
      route={{ name: 'Home' }}
      eyebrow="AMBATUFIT / BERANDA"
      title={displayName ? `HALO, ${displayName.toUpperCase()}` : 'PANTAU KESEHATANMU'}
      subtitle="Layanan informasi kesehatan, pemeriksaan gejala, dan panduan hidup sehat personal"
    >
      {profile && (
        <Card>
          <TechnicalLabel>RINGKASAN PERSONAL ANDA</TechnicalLabel>
          <Text style={styles.cardTitle}>
            {GOAL_LABEL_ID[profile.health_goal] || 'Kesehatan Personal'}
          </Text>
          <Text style={styles.bodySmall}>
            {[
              bmi ? `IMT ${bmi}` : null,
              profile.city ? `Domisili: ${profile.city}` : null,
              profile.busy_hours ? `Sibuk: ${profile.busy_hours}` : null,
              Array.isArray(profile.allergies) && profile.allergies.length
                ? `Alergi: ${profile.allergies.join(', ')}`
                : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Lengkapi data personal agar saran AI, nutrisi, dan jadwal lebih akurat.'}
          </Text>
          {profileIncomplete && (
            <SecondaryButton
              title="Lengkapi Data Personal & Kesibukan"
              onPress={() => navigation.navigate(ROUTES.HealthProfileEdit)}
            />
          )}
        </Card>
      )}
      <Card dark>
        <TechnicalLabel dark>LAYANAN UTAMA</TechnicalLabel>
        <Text style={[styles.cardTitle, { color: tokens.color.textOnDark }]}>
          Tanya Asisten & Cek Gejala
        </Text>
        <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
          Tanyakan informasi kesehatan secara bebas atau periksa keluhan yang sedang Anda rasakan.
        </Text>
        <PrimaryButton
          title="Tanya Asisten Kesehatan"
          onPress={() => navigation.navigate(ROUTES.AssistantChat)}
        />
        <SecondaryButton
          title="Mulai Cek Gejala"
          onPress={() => navigation.navigate(ROUTES.SymptomAssessment)}
        />
      </Card>
      <Pressable onPress={() => navigation.navigate(ROUTES.PersonalizedPlan)}>
        <Card>
          <TechnicalLabel>PANDUAN HARIAN</TechnicalLabel>
          <Text style={styles.cardTitle}>Rencana Hidup Sehat Personal</Text>
          <Text style={styles.bodySmall}>
            Jadwal makan, kebiasaan sehat, dan aktivitas aman dalam bentuk tabel yang mudah diikuti.
          </Text>
        </Card>
      </Pressable>
      <Pressable onPress={() => navigation.navigate(ROUTES.Guidance)}>
        <Card>
          <TechnicalLabel>TANYA PANDUAN</TechnicalLabel>
          <Text style={styles.cardTitle}>Panduan Kesehatan Harian</Text>
          <Text style={styles.bodySmall}>
            Saran harian yang disesuaikan dengan usia, tujuan kesehatan, dan kondisi Anda.
          </Text>
        </Card>
      </Pressable>
      <Pressable onPress={() => navigation.navigate(ROUTES.DiseaseSearch)}>
        <Card>
          <TechnicalLabel>KAMUS KESEHATAN</TechnicalLabel>
          <Text style={styles.cardTitle}>Cari Informasi Penyakit</Text>
          <Text style={styles.bodySmall}>
            Cari nama penyakit, keluhan yang mirip, istilah awam, atau kode diagnosis medis.
          </Text>
        </Card>
      </Pressable>
      <Pressable onPress={() => navigation.navigate(ROUTES.Medications)}>
        <Card>
          <TechnicalLabel>OBAT & CEK BPOM</TechnicalLabel>
          <Text style={styles.cardTitle}>Informasi Obat & Scan Barcode BPOM</Text>
          <Text style={styles.bodySmall}>
            Cari kegunaan dan peringatan obat, serta periksa izin edar BPOM melalui barcode kemasan.
          </Text>
        </Card>
      </Pressable>
      <Card>
        <TechnicalLabel>GIZI & OLAHRAGA</TechnicalLabel>
        <Text style={styles.cardTitle}>Kandungan Gizi & Lokasi Olahraga</Text>
        <Text style={styles.bodySmall}>
          Lihat informasi kalori makanan harian dan cari lokasi fasilitas olahraga terdekat.
        </Text>
        <SecondaryButton
          title="Informasi nutrisi"
          onPress={() => navigation.navigate(ROUTES.Nutrition)}
        />
        {readiness === 'ready' ? (
          <SecondaryButton
            title="Lihat fasilitas kebugaran"
            onPress={() => navigation.navigate(ROUTES.Gyms)}
          />
        ) : readiness === 'needs_review' ? (
          <Text style={styles.bodySmall}>
            Rekomendasi olahraga ditunda sementara sampai keluhan Anda diperiksa dokter.
          </Text>
        ) : null}
      </Card>
      <Card>
        <TechnicalLabel>CATATAN & KONSULTASI DOKTER</TechnicalLabel>
        <Text style={styles.cardTitle}>Catatan Perkembangan & Janji Konsultasi</Text>
        <Text style={styles.bodySmall}>
          Catat kondisi tubuh harian, lihat hasil pemeriksaan sebelumnya, atau pesan jadwal konsultasi.
        </Text>
        <SecondaryButton
          title="Catatan perkembangan"
          onPress={() => navigation.navigate(ROUTES.Progress)}
        />
        <SecondaryButton
          title="Riwayat penilaian"
          onPress={() => navigation.navigate(ROUTES.AssessmentHistory)}
        />
        <SecondaryButton
          title="Konsultasi profesional"
          onPress={() => navigation.navigate(ROUTES.Professionals)}
        />
      </Card>
    </Page>
  );
}


export default HomeScreen;
