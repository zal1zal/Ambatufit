import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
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
  Card,
  DarkHeroCard,
  PrimaryButton,
  SecondaryButton,
  SimpleTable,
  StatusBadge,
  TextField,
  TechnicalLabel,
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
    [confirmPassword, setConfirmPassword] = useState(''),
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
    if (confirmPassword !== newPassword) {
      setPwdError('Konfirmasi kata sandi baru tidak cocok.');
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
      setConfirmPassword('');
    } catch (e) {
      setPwdError(getError(e));
    } finally {
      setPwdBusy(false);
    }
  };
  const rawName = p.display_name || auth.user?.display_name || p.name || '';
  const emailPrefix = String(auth.user?.email || '').split('@')[0] || '';
  const handleBase =
    (rawName || emailPrefix || 'pengguna')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || 'pengguna';
  const username = `@${handleBase}`;
  const goalOptions = [
    { key: 'general_wellbeing', label: 'Kesejahteraan umum' },
    { key: 'balanced_nutrition', label: 'Nutrisi seimbang' },
    { key: 'active_lifestyle', label: 'Gaya hidup aktif' },
    { key: 'muscle_gain', label: 'Peningkatan massa otot' },
  ];
  return (
    <Page
      navigation={navigation}
      route={{ name: 'Profile' }}
      eyebrow="AMBATUFIT / PROFIL KESEHATAN"
      title="PROFIL KESEHATAN"
      subtitle="Kelola data dan preferensi Anda"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {r.data && (
        <>
          <DarkHeroCard style={{ padding: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <TechnicalLabel dark>PROFIL PENGGUNA</TechnicalLabel>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ubah Kata Sandi"
                onPress={() => navigation.navigate(ROUTES.ChangePassword)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: tokens.color.mutedOnDark,
                  backgroundColor: 'transparent',
                }}
              >
                <Text style={[styles.badgeText, { color: tokens.color.textOnDark }]}>
                  Ubah Kata Sandi
                </Text>
              </Pressable>
            </View>
            <Text style={[styles.cardTitle, { color: tokens.color.textOnDark, marginTop: 0 }]}>
              {rawName || 'Pengguna AmbatuFit'}
            </Text>
            <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0, fontFamily: fontFamilies.mono }]}>
              {username}
            </Text>
          </DarkHeroCard>

          {pwdOpen && (
            <Card compact style={{ gap: 10 }}>
              <TechnicalLabel>KEAMANAN AKUN / UBAH KATA SANDI</TechnicalLabel>
              <Text style={[styles.cardTitle, { marginTop: 0 }]}>Perbarui Kata Sandi Akun</Text>
              <TextField
                label="Kata sandi saat ini"
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Masukkan kata sandi saat ini"
                secureTextEntry
              />
              <TextField
                label="Kata sandi baru (minimal 6 karakter)"
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="Masukkan kata sandi baru"
                secureTextEntry
              />
              <TextField
                label="Konfirmasi kata sandi baru"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Ulangi kata sandi baru"
                secureTextEntry
              />
              {pwdError ? <Text accessibilityRole="alert" style={styles.error}>{pwdError}</Text> : null}
              {pwdNotice ? <StatusBadge label={pwdNotice} variant="active" /> : null}
              <PrimaryButton
                title="Simpan Kata Sandi Baru"
                onPress={handlePasswordChange}
                loading={pwdBusy}
              />
            </Card>
          )}

          <Card compact>
            <TechnicalLabel>TUJUAN KESEHATAN</TechnicalLabel>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>
              {GOAL_LABEL_ID[p.health_goal] || p.health_goal || 'Kesejahteraan umum'}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {goalOptions.map((g) => (
                <StatusBadge
                  key={g.key}
                  label={g.label}
                  variant={p.health_goal === g.key ? 'tagSelected' : 'suggested'}
                  onPress={() => navigation.navigate(ROUTES.HealthProfileEdit)}
                />
              ))}
            </View>
          </Card>

          <Card compact>
            <TechnicalLabel>PREFERENSI & DATA PERSONAL</TechnicalLabel>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>Makanan, Aktivitas & Profil</Text>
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
                <Text style={[styles.bodySmall, { marginTop: 0 }]}>{p.personal_notes}</Text>
              </View>
            ) : (
              <Text style={[styles.bodySmall, { marginTop: 4 }]}>
                Catatan data personal belum diisi — tambahkan rutinitas, jam tidur, atau pantangan pribadi agar rekomendasi AI lebih akurat.
              </Text>
            )}
            <PrimaryButton
              title="Edit Profil Kesehatan"
              accessibilityLabel="Ubah profil kesehatan"
              onPress={() => navigation.navigate(ROUTES.HealthProfileEdit)}
              style={{ marginTop: 6 }}
            />
          </Card>

          <Card compact>
            <TechnicalLabel>PRIVASI</TechnicalLabel>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>Persetujuan berbagi</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Informasi penilaian gejala hanya dibagikan atas persetujuan Anda.
            </Text>
          </Card>

          <Card compact>
            <TechnicalLabel>RIWAYAT & KONSULTASI</TechnicalLabel>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>Riwayat & Pemesanan Saya</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Lihat riwayat penilaian gejala dan jadwal konsultasi yang tersimpan.
            </Text>
            <View style={{ gap: 8, marginTop: 4 }}>
              <SecondaryButton
                title="Riwayat penilaian"
                onPress={() => navigation.navigate(ROUTES.AssessmentHistory)}
              />
              <SecondaryButton
                title="Pemesanan konsultasi"
                onPress={() => navigation.navigate(ROUTES.MyBookings)}
              />
              <SecondaryButton
                title="Status layanan & mitra"
                onPress={() => navigation.navigate(ROUTES.ServiceStatus)}
              />
            </View>
          </Card>

          <SecondaryButton
            title="Keluar"
            onPress={() => {
              if (Platform.OS === 'web') {
                if (typeof window === 'undefined' || !window.confirm || window.confirm('Anda akan keluar dari sesi ini.')) {
                  auth.logout();
                }
                return;
              }
              Alert.alert('Keluar dari akun', 'Anda akan keluar dari sesi ini.', [
                { text: 'Batal' },
                { text: 'Keluar', onPress: auth.logout },
              ]);
            }}
          />
        </>
      )}
    </Page>
  );
}


export default ProfileScreen;
