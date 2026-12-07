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

export function GuidanceScreen({ navigation }) {
  const r = useRemote(() => ApiService.guidance.get(), [], navigation);
  const items = records(r.data);
  const readiness = guidanceReadiness(r.data);
  const status = r.data?.provider_status || {};
  const [liveMoveStatus, setLiveMoveStatus] = useState(null);
  const [liveNourishStatus, setLiveNourishStatus] = useState(null);
  const [askQuery, setAskQuery] = useState(''),
    [askBusy, setAskBusy] = useState(false),
    [askError, setAskError] = useState(''),
    [askResult, setAskResult] = useState(null);

  useEffect(() => {
    let alive = true;
    ApiService.move
      ?.facilities?.()
      ?.then(() => {
        if (alive) setLiveMoveStatus('available');
      })
      ?.catch(() => {
        if (alive) setLiveMoveStatus('unavailable');
      });
    if (ApiService.nourish?.isConfigured?.()) {
      setLiveNourishStatus('available');
    }
    return () => {
      alive = false;
    };
  }, []);

  const resolvedNourishStatus = liveNourishStatus || status.ambatunoutrish || 'not_configured';
  const resolvedMoveStatus = liveMoveStatus || status.ambatumove || 'not_configured';

  const askRag = async () => {
    if (!askQuery.trim()) {
      setAskError('Tulis pertanyaan kesehatan atau kebugaran Anda terlebih dahulu.');
      return;
    }
    setAskBusy(true);
    setAskError('');
    try {
      const res = await ApiService.guidance.ask({ query: askQuery.trim() });
      setAskResult(res);
    } catch (e) {
      setAskError(getError(e));
    } finally {
      setAskBusy(false);
    }
  };

  return (
    <Page
      navigation={navigation}
      route={{ name: 'Guidance' }}
      eyebrow="AMBATUFIT / PANDUAN"
      title="PANDUAN PERSONAL"
      subtitle="Panduan kesehatan sesuai profil, riwayat, dan preferensi Anda"
    >
      <Card dark>
        <TechnicalLabel dark>TANYA PANDUAN KESEHATAN</TechnicalLabel>
        <Text style={[styles.cardTitle, { color: tokens.color.textOnDark }]}>
          Tanya Asisten Kesehatan Personal
        </Text>
        <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
          Jawaban disesuaikan otomatis dengan profil, tujuan kesehatan, riwayat keluhan, serta
          referensi kesehatan tepercaya.
        </Text>
        <TextField
          dark
          label="Pertanyaan Anda"
          value={askQuery}
          onChangeText={setAskQuery}
          multiline
          placeholder="Contoh: Menu makanan atau olahraga apa yang aman saat saya batuk & pemulihan?"
        />
        {askError ? <Text style={styles.error}>{askError}</Text> : null}
        <PrimaryButton title="Tanyakan Sekarang" onPress={askRag} loading={askBusy} />
        {askResult ? (
          <View style={{ marginTop: 10, gap: 6 }}>
            <TechnicalLabel dark>PENJELASAN & PANDUAN</TechnicalLabel>
            <FormattedText text={askResult.answer} dark />
            {(askResult.retrieved_sources || [])
              .filter((src) => String(src.reference_id || '').startsWith('https://'))
              .map((src) => (
                <Text key={src.doc_id} style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
                  • Sumber Internet: {src.title} ({src.reference_id})
                </Text>
              ))}
          </View>
        ) : null}
      </Card>
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {!r.loading &&
        !r.error &&
        items.map((x, i) => <GuidanceCard key={x.id || i} item={x} status={x.readiness} />)}
      {readiness === 'needs_review' && (
        <>
          <SafetyNotice
            level="review_recommended"
            message="Aktivitas fisik dapat ditunda sampai keluhan ditinjau oleh tenaga profesional."
          />
          <Card>
            <TechnicalLabel>KONSULTASI KONTEKSTUAL</TechnicalLabel>
            <Text style={styles.cardTitle}>Tinjau Keluhan Bersama Tenaga Profesional</Text>
            <Text style={styles.bodySmall}>
              Riwayat penilaian Anda menunjukkan perlunya peninjauan profesional sebelum menjalankan program olahraga intensitas sedang-berat.
            </Text>
            <PrimaryButton
              title="Konsultasi Dokter / Ahli Gizi"
              onPress={() => navigation.navigate(ROUTES.Professionals, { specialty: 'doctor' })}
            />
          </Card>
        </>
      )}
      <Card>
        <TechnicalLabel>RENCANA & ASISTEN</TechnicalLabel>
        <PrimaryButton
          title="Kelola Rencana Kesehatan Personal"
          onPress={() => navigation.navigate(ROUTES.PersonalizedPlan)}
        />
        <SecondaryButton
          title="Buka Percakapan Asisten AI"
          onPress={() => navigation.navigate(ROUTES.AssistantChat)}
        />
      </Card>
      <Card>
        <TechnicalLabel>STATUS MITRA</TechnicalLabel>
        <ServiceStatusNotice provider="AMBATUNOURISH" status={resolvedNourishStatus} />
        <ServiceStatusNotice provider="AMBATUMOVE" status={resolvedMoveStatus} />
        <SecondaryButton
          title="Lihat Status Layanan Lengkap"
          onPress={() => navigation.navigate(ROUTES.ServiceStatus)}
        />
        <SecondaryButton
          title="Informasi obat & keamanan"
          onPress={() => navigation.navigate(ROUTES.Medications)}
        />
        <SecondaryButton
          title="Informasi makanan & nutrisi"
          onPress={() => navigation.navigate(ROUTES.Nutrition)}
        />
        {readiness === 'ready' ? (
          <SecondaryButton
            title="Lokasi & fasilitas gym"
            onPress={() => navigation.navigate(ROUTES.Gyms)}
          />
        ) : null}
      </Card>
    </Page>
  );
}


export default GuidanceScreen;
