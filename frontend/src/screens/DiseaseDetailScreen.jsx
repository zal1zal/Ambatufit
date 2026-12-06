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

export function DiseaseDetailScreen({ navigation, route }) {
  const id = route?.params?.disease_id;
  const r = useRemote(
    () => (id ? ApiService.diseases.get(id) : Promise.reject(new Error('ID penyakit tidak ada.'))),
    [id],
    navigation,
  );
  const d = r.data;
  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.DiseaseDetail }}
      eyebrow="AMBATUFIT / DISEASE DETAIL"
      title="INFORMASI PENYAKIT"
      subtitle="Data bersumber terverifikasi (field kosong berarti belum tersedia di sumber)"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {d && (
        <>
          <SafetyNotice level="review_recommended" message={d.disclaimer} />
          <Card>
            <TechnicalLabel>{d.icd_code ? `ICD-10: ${d.icd_code}` : 'ENTITY'}</TechnicalLabel>
            <Text style={styles.cardTitle}>{d.indonesian_name || d.canonical_name}</Text>
            <Text style={styles.bodySmall}>Nama resmi / Inggris: {d.english_name || d.canonical_name}</Text>
            {(d.synonyms || []).length > 0 && (
              <Text style={styles.bodySmall}>Sinonim: {d.synonyms.join(', ')}</Text>
            )}
            {(d.lay_terms || []).length > 0 && (
              <Text style={styles.bodySmall}>Istilah awam: {d.lay_terms.join(', ')}</Text>
            )}
          </Card>
          <Card>
            <TechnicalLabel>RINGKASAN</TechnicalLabel>
            <Text style={styles.body}>
              {d.short_description || 'Belum tersedia pada sumber terverifikasi.'}
            </Text>
          </Card>
          <Card>
            <TechnicalLabel>GEJALA TERKAIT SUMBER</TechnicalLabel>
            <Text style={styles.body}>
              {d.symptoms || 'Belum tersedia secara terstruktur dari sumber.'}
            </Text>
          </Card>
          <Card>
            <TechnicalLabel>PENYEBAB & PENCEGAHAN</TechnicalLabel>
            <Text style={styles.bodySmall}>
              Penyebab: {d.causes || 'Belum tersedia dari sumber klinis terindeks.'}
            </Text>
            <Text style={styles.bodySmall}>
              Faktor risiko: {d.risk_factors || 'Belum tersedia dari sumber klinis terindeks.'}
            </Text>
          </Card>
          <Card>
            <TechnicalLabel>SUMBER REFERENSI</TechnicalLabel>
            {(d.source_references || []).map((s, idx) => (
              <Text key={idx} style={styles.bodySmall}>
                • [{s.source_id}] {s.title} ({s.url})
              </Text>
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}


export default DiseaseDetailScreen;
