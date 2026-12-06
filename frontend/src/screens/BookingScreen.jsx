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

export function BookingScreen({ navigation, route }) {
  const {
    professional_id,
    professional_name,
    professional_specialty,
    slot_id,
    slot_starts_at,
    slot_ends_at,
    assessment_id,
  } = route.params || {};
  const slotParts = slot_starts_at ? formatSlotDateParts(slot_starts_at, slot_ends_at) : null;
  const isCalComSlot = String(slot_id || '').startsWith('calcom:');
  const [share, setShare] = useState(false),
    [expiry, setExpiry] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const handleToggleShare = (next) => {
    setShare(next);
    if (next && !expiry.trim()) {
      setExpiry(new Date(Date.now() + 7 * 86400000).toISOString());
    }
  };
  const setExpiryDays = (days) => {
    setExpiry(new Date(Date.now() + days * 86400000).toISOString());
  };
  const submit = async () => {
    if (!professional_id || !slot_id) {
      setError('Pilih profesional dan jadwal yang tersedia sebelum melanjutkan.');
      return;
    }
    if (
      share &&
      (!assessment_id || !Number.isFinite(Date.parse(expiry)) || Date.parse(expiry) <= Date.now())
    ) {
      setError(
        'Untuk berbagi ringkasan, pilih penilaian dan masukkan masa berlaku izin di waktu mendatang.',
      );
      return;
    }
    setBusy(true);
    setError('');
    try {
      const booking = await ApiService.bookings.create(professional_id, slot_id);
      let consentError = '';
      if (share && assessment_id) {
        try {
          await ApiService.consents.grantAssessmentSharing({
            assessment_id,
            professional_id,
            booking_id: booking.id,
            grant: true,
            expires_at: new Date(expiry).toISOString(),
          });
        } catch (e) {
          consentError = `Pemesanan tersimpan, tetapi izin berbagi tidak diberikan: ${getError(e)}`;
        }
      }
      navigation.replace(ROUTES.MyBookings);
      if (consentError) Alert.alert('Pemesanan tersimpan', consentError);
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page
      navigation={navigation}
      route={route}
      title="PESAN KONSULTASI"
      subtitle="Tinjau jadwal dan izin berbagi informasi"
    >
      <Card>
        <TechnicalLabel>
          {isCalComSlot ? 'APPOINTMENT · CAL.COM EXTERNAL' : 'APPOINTMENT'}
        </TechnicalLabel>
        <Text style={styles.cardTitle}>
          {professional_name || 'Konfirmasi waktu konsultasi'}
        </Text>
        {professional_specialty ? (
          <Text style={styles.bodySmall}>
            Spesialisasi: {professional_specialty === 'dietitian' ? 'Ahli Gizi' : 'Dokter'}
          </Text>
        ) : null}
        {slotParts ? (
          <Text style={styles.body}>
            {slotParts.day}, {slotParts.date} · {slotParts.time}
          </Text>
        ) : (
          <Text style={styles.bodySmall}>
            Jadwal dipilih dari waktu yang dikembalikan layanan.
          </Text>
        )}
      </Card>
      <Card>
        <TechnicalLabel>CONSENT / OPTIONAL</TechnicalLabel>
        <Text style={styles.cardTitle}>Izin Berbagi Ringkasan</Text>
        <ConsentToggle value={share} onChange={handleToggleShare} />
        <Text style={styles.bodySmall}>
          Persetujuan berlaku hanya untuk penilaian, profesional, dan pemesanan ini. Dapat dicabut.
        </Text>
        {share && assessment_id ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[3, 7, 14].map((d) => (
                <SecondaryButton
                  key={d}
                  title={`+${d} hari`}
                  onPress={() => setExpiryDays(d)}
                />
              ))}
            </View>
            <TextField
              label="Berlaku hingga (ISO 8601)"
              value={expiry}
              onChangeText={setExpiry}
              placeholder="2026-12-01T12:00:00Z"
            />
          </View>
        ) : null}
      </Card>
      {!assessment_id && (
        <Text style={styles.bodySmall}>
          Tidak ada penilaian yang dipilih untuk dibagikan. Pemesanan dapat dilanjutkan tanpa
          berbagi ringkasan.
        </Text>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <PrimaryButton title="Selesaikan pemesanan" onPress={submit} loading={busy} />
    </Page>
  );
}

export default BookingScreen;
