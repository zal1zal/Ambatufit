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

export function AssessmentHistoryScreen({ navigation }) {
  const r = useRemote(() => ApiService.assessments.list(), [], navigation);
  const items = records(r.data);
  return (
    <Page
      navigation={navigation}
      route={{ name: ROUTES.AssessmentHistory }}
      title="RIWAYAT PENILAIAN"
      subtitle="Riwayat tersimpan pada akun Anda"
    >
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={items.length ? '' : t('empty.assessments')}
      />
      {items.map((x) => (
        <Pressable
          key={x.id}
          onPress={() => navigation.navigate(ROUTES.AssessmentResult, { assessment_id: x.id })}
        >
          <Card>
            <TechnicalLabel>{x.created_at || x.id}</TechnicalLabel>
            <Text style={styles.cardTitle}>
              {x.status === 'safety_alert'
                ? 'Perlu perhatian medis'
                : x.status === 'model_unavailable'
                  ? 'Analisis AI tidak tersedia'
                  : 'Ringkasan penilaian awal'}
            </Text>
            <Text style={styles.bodySmall}>
              {x.summary || 'Buka untuk melihat informasi tersimpan.'}
            </Text>
          </Card>
        </Pressable>
      ))}
    </Page>
  );
}


export default AssessmentHistoryScreen;
