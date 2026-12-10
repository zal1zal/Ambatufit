import React, { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import {
  Card,
  ConsentToggle,
  PrimaryButton,
  SecondaryButton,
  formatIndonesianDate,
  formatSlotDateParts,
  uiStyles as styles,
} from '../components/UI';
import { getError, humanizeSpecialty, Page } from './screenHelpers';
import { setBookingSuccessNotice } from './MyBookingsScreen';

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
  const [share, setShare] = useState(false),
    [expiryDaysSelected, setExpiryDaysSelected] = useState(7),
    [expiry, setExpiry] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const handleToggleShare = (next) => {
    if (next && !assessment_id) {
      setError('Buka Pemesanan dari halaman Hasil/Riwayat Penilaian untuk melampirkan ringkasan gejala.');
      return;
    }
    setError('');
    setShare(next);
    if (next && !expiry.trim()) {
      setExpiry(new Date(Date.now() + 7 * 86400000).toISOString());
    }
  };
  const setExpiryDays = (days) => {
    setExpiryDaysSelected(days);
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
        'Untuk berbagi ringkasan, pilih penilaian dan masa berlaku izin di waktu mendatang.',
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
      setBookingSuccessNotice(
        consentError || 'Pemesanan konsultasi berhasil dikonfirmasi.',
      );
      navigation.replace(ROUTES.MyBookings);
      if (consentError && Platform.OS !== 'web') {
        Alert.alert('Pemesanan tersimpan', consentError);
      }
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
      title="Pesan Konsultasi"
    >
      <Card>
        <Text style={styles.cardTitle}>
          {professional_name || 'Konfirmasi waktu konsultasi'}
        </Text>
        {professional_specialty ? (
          <Text style={styles.bodySmall}>{humanizeSpecialty(professional_specialty)}</Text>
        ) : null}
        {slotParts ? (
          <Text style={styles.body}>
            {slotParts.day}, {slotParts.date} · {slotParts.time}
          </Text>
        ) : (
          <Text style={styles.bodySmall}>Jadwal sesuai pilihan Anda.</Text>
        )}
      </Card>
      <Card>
        <Text style={styles.cardTitle}>Izin Berbagi Ringkasan</Text>
        <Text style={styles.bodySmall}>
          • Penerima: {professional_name || 'Profesional pilihan Anda'}{'\n'}
          • Data: Ringkasan penilaian awal terpilih{'\n'}
          • Lingkup: Hanya untuk konsultasi ini (dapat dicabut)
        </Text>
        <ConsentToggle value={share} onChange={handleToggleShare} />
        {!assessment_id ? (
          <Text style={styles.bodySmall}>
            Tidak ada penilaian terpilih. Pemesanan tetap dapat dilanjutkan tanpa berbagi ringkasan.
          </Text>
        ) : share ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.bodySmall}>
              Berlaku hingga: {formatIndonesianDate(expiry) || '+7 hari'}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[3, 7, 14].map((d) => (
                <SecondaryButton
                  key={d}
                  selected={expiryDaysSelected === d}
                  style={{ width: undefined, minHeight: 44 }}
                  title={`+${d} hari`}
                  onPress={() => setExpiryDays(d)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </Card>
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
