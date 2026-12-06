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

export function ProfileScreen({ navigation }) {
  const r = useRemote(() => ApiService.profile.get(), [], navigation);
  const auth = useAuth();
  const p = r.data || {};
  const [currentPassword, setCurrentPassword] = useState(''),
    [newPassword, setNewPassword] = useState(''),
    [pwdOpen, setPwdOpen] = useState(false),
    [pwdBusy, setPwdBusy] = useState(false),
    [pwdError, setPwdError] = useState(''),
    [pwdNotice, setPwdNotice] = useState('');
  const handlePasswordChange = async () => {
    setPwdError('');
    setPwdNotice('');
    if (!currentPassword || currentPassword.length < 6) {
      setPwdError('Masukkan kata sandi saat ini (minimal 6 karakter).');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPwdError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (currentPassword === newPassword) {
      setPwdError('Kata sandi baru harus berbeda dari kata sandi saat ini.');
      return;
    }
    setPwdBusy(true);
    try {
      const res = await ApiService.auth.changePassword(currentPassword, newPassword);
      setPwdNotice(res?.message || 'Kata sandi berhasil diperbarui.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (e) {
      setPwdError(getError(e));
    } finally {
      setPwdBusy(false);
    }
  };
  return (
    <Page
      navigation={navigation}
      route={{ name: 'Profile' }}
      title="PROFIL"
      subtitle="Identitas akun dan preferensi kesehatan"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {r.data && (
        <>
          <Card>
            <TechnicalLabel>IDENTITY & DATA PERSONAL</TechnicalLabel>
            {(() => {
              const rawName = p.display_name || auth.user?.display_name || p.name || '';
              const emailPrefix = String(auth.user?.email || '').split('@')[0] || '';
              const handleBase = (rawName || emailPrefix || 'pengguna')
                .toLowerCase()
                .replace(/[^a-z0-9._-]+/g, '.')
                .replace(/^\.+|\.+$/g, '') || 'pengguna';
              const username = `@${handleBase}`;
              return (
                <>
                  <Text style={styles.cardTitle}>{rawName || 'Pengguna AmbatuFit'}</Text>
                  <Text style={[styles.bodySmall, { fontFamily: fontFamilies.mono }]}>
                    {username}
                  </Text>
                </>
              );
            })()}
            <Text style={styles.bodySmall}>
              {GOAL_LABEL_ID[p.health_goal] || p.health_goal || 'Tujuan kesehatan belum diatur'}
            </Text>
            <SimpleTable
              headers={['Data Personal', 'Isi Saat Ini']}
              rows={[
                [
                  'Usia & Jenis Kelamin',
                  `${p.age_years != null ? `${p.age_years} tahun` : 'Belum diisi'} · ${
                    p.sex_for_model === 'M'
                      ? 'Laki-laki'
                      : p.sex_for_model === 'F'
                        ? 'Perempuan'
                        : 'Tidak disebutkan'
                  }`,
                ],
                [
                  'Tinggi & Berat Badan',
                  p.height_cm && p.weight_kg
                    ? `${p.height_cm} cm · ${p.weight_kg} kg (IMT ${(
                        p.weight_kg /
                        ((p.height_cm / 100) ** 2)
                      ).toFixed(1)})`
                    : p.height_cm
                      ? `${p.height_cm} cm`
                      : p.weight_kg
                        ? `${p.weight_kg} kg`
                        : 'Belum diisi',
                ],
                ['Kota Domisili', p.city || 'Belum diisi'],
                [
                  'Tingkat Aktivitas Harian',
                  {
                    sedentary: 'Banyak duduk / depan layar',
                    lightly_active: 'Aktif ringan (jalan sesekali)',
                    moderately_active: 'Cukup aktif bergerak',
                    very_active: 'Sangat aktif / fisik',
                  }[p.daily_activity_level] || 'Belum diisi',
                ],
                [
                  'Intensitas Olahraga Pilihan',
                  {
                    low: 'Ringan / santai',
                    moderate: 'Sedang / terukur',
                    vigorous: 'Tinggi / intensif',
                  }[p.preferred_intensity] || 'Belum diisi',
                ],
                ['Jam Sibuk (Kuliah/Kerja)', p.busy_hours || 'Belum diisi'],
                [
                  'Waktu Luang Olahraga',
                  {
                    morning: 'Pagi (05.30 – 07.30)',
                    afternoon: 'Sore (16.30 – 18.30)',
                    evening: 'Malam (19.00 – 21.00)',
                    weekend_focus: 'Fokus Akhir Pekan',
                  }[p.preferred_workout_time] || 'Belum diisi',
                ],
                ['Jam Tidur Biasa', p.sleep_window || 'Belum diisi'],
                ['Preferensi Makan', toHumanPrefList(p.dietary_preferences)],
                ['Preferensi Olahraga', toHumanPrefList(p.activity_preferences)],
                [
                  'Riwayat Kondisi',
                  Array.isArray(p.known_conditions) && p.known_conditions.length
                    ? toHumanPrefList(p.known_conditions)
                    : 'Tidak ada',
                ],
                [
                  'Alergi Obat / Makanan',
                  Array.isArray(p.allergies) && p.allergies.length
                    ? p.allergies.join(', ')
                    : 'Tidak ada tercatat',
                ],
              ]}
            />
            {p.personal_notes ? (
              <View style={{ marginTop: 6, gap: 2 }}>
                <TechnicalLabel>CATATAN DATA PERSONAL SAYA</TechnicalLabel>
                <Text style={styles.bodySmall}>{p.personal_notes}</Text>
              </View>
            ) : (
              <Text style={styles.bodySmall}>
                Catatan data personal belum diisi — tambahkan rutinitas, jam tidur, atau pantangan pribadi agar rekomendasi AI lebih akurat.
              </Text>
            )}
          </Card>
          <PrimaryButton
            title="Ubah profil kesehatan"
            onPress={() => navigation.navigate(ROUTES.HealthProfileEdit)}
          />
          <SecondaryButton
            title={pwdOpen ? 'Tutup Ubah Kata Sandi' : 'Ubah kata sandi akun'}
            onPress={() => {
              setPwdOpen((v) => !v);
              setPwdError('');
              setPwdNotice('');
            }}
          />
          {pwdOpen && (
            <Card>
              <TechnicalLabel>SECURITY / PASSWORD</TechnicalLabel>
              <Text style={styles.cardTitle}>Perbarui Kata Sandi</Text>
              <TextField
                label="Kata sandi saat ini"
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
              />
              <TextField
                label="Kata sandi baru (minimal 6 karakter)"
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
              />
              {pwdError ? <Text style={styles.error}>{pwdError}</Text> : null}
              {pwdNotice ? <Text style={styles.bodySmall}>{pwdNotice}</Text> : null}
              <PrimaryButton
                title="Simpan Kata Sandi Baru"
                onPress={handlePasswordChange}
                loading={pwdBusy}
              />
            </Card>
          )}
          <SecondaryButton
            title="Riwayat penilaian"
            onPress={() => navigation.navigate(ROUTES.AssessmentHistory)}
          />
          <SecondaryButton
            title="Pemesanan konsultasi"
            onPress={() => navigation.navigate(ROUTES.MyBookings)}
          />
          <SecondaryButton
            title="Keluar"
            onPress={() =>
              Alert.alert('Keluar dari akun', 'Anda akan keluar dari sesi ini.', [
                { text: 'Batal' },
                { text: 'Keluar', onPress: auth.logout },
              ])
            }
          />
        </>
      )}
    </Page>
  );
}


export default ProfileScreen;
