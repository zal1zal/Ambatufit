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

export function MyBookingsScreen({ navigation, route }) {
  const { user } = useAuth();
  const r = useRemote(() => ApiService.bookings.list(), [], navigation);
  const items = records(r.data);
  const isProfessional = user?.role === 'professional';
  return (
    <Page
      navigation={navigation}
      route={route}
      title="RIWAYAT KONSULTASI"
      subtitle="Daftar pemesanan dan status janji"
    >
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={
          items.length
            ? ''
            : 'Belum ada pemesanan. Pilih tenaga profesional untuk membuat janji konsultasi.'
        }
      />
      {items.map((x) => {
        const rawStart = x.starts_at || x.scheduled_at;
        const slotParts = rawStart ? formatSlotDateParts(rawStart, x.ends_at) : null;
        return (
          <Card key={x.id}>
            <TechnicalLabel>
              {(x.status || 'PEMESANAN').toUpperCase()}
              {x.external_provider ? ` · ${String(x.external_provider).toUpperCase()}` : ''}
            </TechnicalLabel>
            <Text style={styles.cardTitle}>{x.professional_name || x.professional_id}</Text>
            <Text style={styles.body}>
              {slotParts
                ? `${slotParts.day}, ${slotParts.date} · ${slotParts.time}`
                : rawStart || x.slot_id}
            </Text>
            {x.external_booking_id ? (
              <Text style={styles.bodySmall}>
                Referensi jadwal eksternal: {x.external_booking_id}
              </Text>
            ) : null}
            {x.consent_id ? (
              <>
                <Text style={styles.bodySmall}>
                  Izin berbagi ringkasan penilaian aktif untuk konsultasi ini.
                </Text>
                <SecondaryButton
                  title="Cabut izin berbagi"
                  onPress={async () => {
                    try {
                      await ApiService.consents.revokeAssessmentSharing(x.consent_id);
                      r.reload();
                    } catch (e) {
                      Alert.alert('Izin belum dicabut', getError(e));
                    }
                  }}
                />
              </>
            ) : null}
            {isProfessional ? (
              <PrimaryButton
                title="Lihat Ringkasan Pra-Konsultasi"
                onPress={() =>
                  navigation.navigate(ROUTES.ProfessionalSharedAssessment, {
                    booking_id: x.id,
                  })
                }
              />
            ) : null}
          </Card>
        );
      })}
    </Page>
  );
}

export default MyBookingsScreen;
