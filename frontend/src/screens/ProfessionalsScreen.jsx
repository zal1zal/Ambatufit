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

export function ProfessionalsScreen({ navigation, route }) {
  const [specialty, setSpecialty] = useState(() => route?.params?.specialty || '');
  useEffect(() => {
    if (route?.params?.specialty !== undefined) {
      setSpecialty(route.params.specialty);
    }
  }, [route?.params?.specialty]);
  const r = useRemote(() => ApiService.professionals.list(specialty), [specialty], navigation);
  const items = records(r.data);
  return (
    <Page
      navigation={navigation}
      route={route}
      title="TENAGA PROFESIONAL"
      subtitle="Layanan pendukung untuk pemeriksaan lebih lanjut"
    >
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[
          ['', 'Semua'],
          ['doctor', 'Dokter'],
          ['dietitian', 'Ahli gizi'],
        ].map(([v, l]) => (
          <SecondaryButton key={l} title={l} onPress={() => setSpecialty(v)} />
        ))}
      </View>
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={
          items.length ? '' : 'Direktori tenaga profesional belum tersedia dari layanan AmbatuFit.'
        }
      />
      {items.map((x) => (
        <ProfessionalCard
          key={x.id}
          item={x}
          onPress={() =>
            navigation.navigate(ROUTES.ProfessionalDetail, {
              professional_id: x.id,
              professional_name: x.display_name,
              professional_specialty: x.specialty,
              assessment_id: route.params?.assessment_id,
            })
          }
        />
      ))}
    </Page>
  );
}

export default ProfessionalsScreen;
