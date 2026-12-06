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

export function ProfessionalSharedAssessmentScreen({ navigation, route }) {
  const id = route.params?.booking_id;
  const r = useRemote(() => ApiService.professional.sharedAssessment(id), [id], navigation);
  const shared = r.data;
  const createdParts = shared?.created_at ? formatSlotDateParts(shared.created_at) : null;
  return (
    <Page
      navigation={navigation}
      route={route}
      title="RINGKASAN PRA-KONSULTASI"
      subtitle="Hanya untuk profesional dengan izin aktif"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {shared && (
        <>
          <SafetyNotice
            level={shared.safety_level || 'none'}
            message={
              shared.safety_level === 'urgent'
                ? 'Terdeteksi indikator urgensi tinggi pada penilaian pasien.'
                : shared.safety_level === 'review_recommended'
                  ? 'Disarankan peninjauan klinis lebih lanjut selama sesi konsultasi.'
                  : 'Tidak ada indikator gawat darurat otomatis pada penilaian ini.'
            }
          />
          <Card>
            <TechnicalLabel>AKSES DENGAN IZIN · INTERNAL AMBATUFIT</TechnicalLabel>
            <Text style={styles.cardTitle}>Ringkasan Penilaian Pasien</Text>
            <Text style={styles.body}>{shared.summary || 'Ringkasan terbatas tersedia.'}</Text>
            {createdParts ? (
              <Text style={styles.bodySmall}>
                Dicatat: {createdParts.day}, {createdParts.date} · {createdParts.time}
              </Text>
            ) : null}
            {shared.assessment_id ? (
              <Text style={styles.bodySmall}>ID Penilaian: {shared.assessment_id}</Text>
            ) : null}
          </Card>
          {Array.isArray(shared.general_information) && shared.general_information.length > 0 && (
            <Card>
              <TechnicalLabel>INFORMASI UMUM TERKAIT</TechnicalLabel>
              {shared.general_information.map((line, i) => (
                <Text key={i} style={styles.bodySmall}>
                  • {line}
                </Text>
              ))}
            </Card>
          )}
          {shared.disclaimer ? (
            <Text style={styles.bodySmall}>{shared.disclaimer}</Text>
          ) : null}
        </>
      )}
    </Page>
  );
}


export default ProfessionalSharedAssessmentScreen;
