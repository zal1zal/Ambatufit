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

export function MedicationDetailScreen({ navigation, route }) {
  const id = route?.params?.medication_id;
  const productItem = route?.params?.product_item;
  const medicationItem = route?.params?.medication_item;
  const r = useRemote(
    () => {
      if (productItem) return Promise.resolve({ __kind: 'product', ...productItem });
      if (medicationItem) return Promise.resolve(medicationItem);
      if (!id) return Promise.reject(new Error('ID informasi obat tidak tersedia.'));
      if (
        (String(id).startsWith('fda-') || String(id).startsWith('medref-')) &&
        ApiService.knowledgeMedications?.get
      ) {
        return ApiService.knowledgeMedications.get(id).then((d) => ({ __kind: 'product', ...d }));
      }
      return ApiService.medications.get(id);
    },
    [id, productItem, medicationItem],
    navigation,
  );
  const med = r.data;
  if (med && med.__kind === 'product') {
    return (
      <Page
        navigation={navigation}
        route={route || { name: ROUTES.MedicationDetail }}
        eyebrow="AMBATUFIT / MEDICATION LABEL REF"
        title="DETAIL PRODUK OBAT"
        subtitle="Informasi label obat & status registrasi"
      >
        <SafetyNotice
          level="review_recommended"
          message="Informasi produk berasal dari label sumber internasional (FDA AS) dan BUKAN bukti izin edar Indonesia (BPOM). Konsultasikan dengan dokter atau apoteker."
        />
        <Card>
          <TechnicalLabel>STATUS: {med.registration_status}</TechnicalLabel>
          <Text style={styles.cardTitle}>{med.product_name}</Text>
          <Text style={styles.body}>Nama generik: {med.generic_name || '—'}</Text>
          <Text style={styles.bodySmall}>
            Nama dagang: {med.brand_name || '—'} · Zat aktif:{' '}
            {(med.active_ingredients || []).join(', ')}
          </Text>
          <Text style={styles.bodySmall}>
            Kekuatan: {med.strength || '—'} · Bentuk: {med.dosage_form || '—'} · Rute:{' '}
            {med.route || '—'}
          </Text>
          <Text style={styles.bodySmall}>
            Pemegang/Produsen: {med.marketing_authorization_holder || '—'} · Kode NDC/Ref:{' '}
            {med.registration_number || '—'}
          </Text>
        </Card>
        {med.indications ? (
          <Card>
            <TechnicalLabel>INDIKASI SESUAI LABEL SUMBER</TechnicalLabel>
            <Text style={styles.bodySmall}>{med.indications}</Text>
          </Card>
        ) : null}
        {med.warnings ? (
          <Card>
            <TechnicalLabel>PERINGATAN PENGGUNAAN</TechnicalLabel>
            <Text style={styles.bodySmall}>{med.warnings}</Text>
          </Card>
        ) : null}
        {med.contraindications ? (
          <Card>
            <TechnicalLabel>KONTRAINDIKASI</TechnicalLabel>
            <Text style={styles.bodySmall}>{med.contraindications}</Text>
          </Card>
        ) : null}
        {med.interactions ? (
          <Card>
            <TechnicalLabel>INTERAKSI OBAT (SUMBER LABEL)</TechnicalLabel>
            <Text style={styles.bodySmall}>{med.interactions}</Text>
          </Card>
        ) : null}
        <Card>
          <TechnicalLabel>SUMBER REFERENSI</TechnicalLabel>
          <Text style={styles.bodySmall}>Source ID: {med.source_id}</Text>
          <Text style={styles.bodySmall}>URL: {med.source_url}</Text>
          <Text style={styles.bodySmall}>Diperbarui: {med.updated_at}</Text>
        </Card>
      </Page>
    );
  }
  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.MedicationDetail }}
      eyebrow="AMBATUFIT / MEDICATION SAFETY"
      title="DETAIL OBAT"
      subtitle="Indikasi umum, peringatan, kontraindikasi, dan sumber referensi"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {med && (
        <>
          <SafetyNotice level="review_recommended" message={med.disclaimer || t('medication.disclaimer')} />
          <Card>
            <TechnicalLabel>
              {med.category === 'obat_bebas_terbatas' ? 'OBAT BEBAS TERBATAS' : 'OBAT BEBAS'}
            </TechnicalLabel>
            <Text style={styles.cardTitle}>{med.display_name}</Text>
            <Text style={styles.body}>Kandungan aktif: {med.active_ingredient}</Text>
          </Card>
          <Card>
            <TechnicalLabel>INDIKASI UMUM</TechnicalLabel>
            {(med.general_indications || []).map((line, i) => (
              <Text key={i} style={styles.body}>
                • {line}
              </Text>
            ))}
          </Card>
          <Card>
            <TechnicalLabel>PERINGATAN PENGGUNAAN</TechnicalLabel>
            {(med.warnings || []).map((line, i) => (
              <Text key={i} style={styles.body}>
                • {line}
              </Text>
            ))}
          </Card>
          <Card>
            <TechnicalLabel>KONTRAINDIKASI</TechnicalLabel>
            {(med.contraindications || []).map((line, i) => (
              <Text key={i} style={styles.body}>
                • {line}
              </Text>
            ))}
          </Card>
          <Card>
            <MedicationSourceAttribution source={med.source} />
          </Card>
        </>
      )}
    </Page>
  );
}


export default MedicationDetailScreen;
