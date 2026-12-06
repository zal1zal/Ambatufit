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

export function ProfessionalDetailScreen({ navigation, route }) {
  const id = route.params?.professional_id;
  const professionalName = route.params?.professional_name;
  const professionalSpecialty = route.params?.professional_specialty;
  const r = useRemote(() => ApiService.professionals.slots(id), [id], navigation);
  const slots = records(r.data);
  const isExternalCalCom = slots.some((s) => String(s.id || '').startsWith('calcom:'));
  const [chosen, setChosen] = useState(null);
  return (
    <Page
      navigation={navigation}
      route={route}
      title="DETAIL KONSULTASI"
      subtitle={professionalName ? `${professionalName} · Pilih jadwal yang tersedia` : 'Pilih jadwal yang tersedia'}
    >
      {isExternalCalCom && (
        <Card>
          <TechnicalLabel>JADWAL EKSTERNAL · CAL.COM</TechnicalLabel>
          <Text style={styles.bodySmall}>
            Ketersediaan slot disinkronkan secara langsung dari penyedia jadwal eksternal Cal.com.
          </Text>
        </Card>
      )}
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={slots.length ? '' : 'Tidak ada jadwal yang tersedia saat ini.'}
      />
      {slots.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {slots.map((x) => {
            const parts = formatSlotDateParts(x.starts_at || x.start_time, x.ends_at || x.end_time);
            const isSelected = chosen?.id === x.id;
            return (
              <Pressable
                key={x.id}
                onPress={() => setChosen(x)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={{
                  width: '48%',
                  minHeight: 112,
                  borderRadius: tokens.radius.md,
                  borderWidth: isSelected ? 2 : 1,
                  borderColor: isSelected ? tokens.color.text : tokens.color.border,
                  backgroundColor: isSelected ? tokens.color.warningBackground : tokens.color.surface,
                  padding: 12,
                  justifyContent: 'space-between',
                  gap: 4,
                }}
              >
                <Text
                  style={{
                    fontFamily: fontFamilies.mono,
                    fontSize: 11,
                    letterSpacing: 1,
                    color: tokens.color.accent,
                  }}
                >
                  {parts.day}
                </Text>
                <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 15, color: tokens.color.text }}>
                  {parts.date}
                </Text>
                <Text style={{ fontFamily: fontFamilies.body, fontSize: 13, color: tokens.color.textMuted }}>
                  {parts.time || x.label || x.id}
                </Text>
                <Text
                  style={{
                    fontFamily: fontFamilies.bodySemiBold,
                    fontSize: 12,
                    color: isSelected ? tokens.color.warning : tokens.color.text,
                    marginTop: 2,
                  }}
                >
                  {isSelected ? '✓ Dipilih' : 'Pilih jadwal'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <PrimaryButton
        title="Lanjutkan pemesanan"
        disabled={!chosen || r.loading || !!r.error || !slots.some((slot) => slot.id === chosen.id)}
        onPress={() =>
          navigation.navigate(ROUTES.Booking, {
            professional_id: id,
            professional_name: professionalName,
            professional_specialty: professionalSpecialty,
            slot_id: chosen?.id,
            slot_starts_at: chosen?.starts_at || chosen?.start_time,
            slot_ends_at: chosen?.ends_at || chosen?.end_time,
            assessment_id: route.params?.assessment_id,
          })
        }
      />
    </Page>
  );
}

export default ProfessionalDetailScreen;
