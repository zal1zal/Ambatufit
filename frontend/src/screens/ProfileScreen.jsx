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
  AccordionSection,
  Card,
  DarkHeroCard,
  InfoList,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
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
      title="Profil Kesehatan"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {r.data && (
        <>
          <DarkHeroCard style={{ padding: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: tokens.color.textOnDark, marginTop: 0 }]}>
                  {rawName || 'Pengguna AmbatuFit'}
                </Text>
                <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0, fontFamily: fontFamilies.mono }]}>
                  {username}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ubah Kata Sandi"
                onPress={() => navigation.navigate(ROUTES.ChangePassword)}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: tokens.color.mutedOnDark,
                  backgroundColor: 'transparent',
                }}
              >
                <Text style={[styles.badgeText, { color: tokens.color.textOnDark }]}>
                  Ubah Sandi
                </Text>
              </Pressable>
            </View>
          </DarkHeroCard>

          <Card compact>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>Tujuan Kesehatan</Text>
            <Text style={styles.body}>
              {GOAL_LABEL_ID[p.health_goal] || 'Kesejahteraan umum'}
            </Text>
            <PrimaryButton
              title="Edit Profil Kesehatan"
              accessibilityLabel="Ubah profil kesehatan"
              onPress={() => navigation.navigate(ROUTES.HealthProfileEdit)}
              style={{ marginTop: 6 }}
            />
          </Card>

          <AccordionSection
            title="Data Personal & Preferensi"
            summary={[
              p.age_years != null ? `${p.age_years} tahun` : null,
              p.city || null,
              Array.isArray(p.dietary_preferences) && p.dietary_preferences.length > 0
                ? toHumanPrefList(p.dietary_preferences)
                : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Lihat rincian data kesehatan Anda'}
          >
            <InfoList
              items={[
                {
                  label: 'Usia & Kelamin',
                  value: `${p.age_years != null ? `${p.age_years} tahun` : 'Belum diisi'} · ${
                    p.sex_for_model === 'M'
                      ? 'Laki-laki'
                      : p.sex_for_model === 'F'
                        ? 'Perempuan'
                        : 'Tidak disebutkan'
                  }`,
                },
                {
                  label: 'Tinggi & Berat',
                  value: (() => {
                    const h = Number(p.height_cm);
                    const w = Number(p.weight_kg);
                    const bmiVal = h > 0 && w > 0 ? w / (h / 100) ** 2 : NaN;
                    if (Number.isFinite(bmiVal)) {
                      const cat =
                        bmiVal < 18.5
                          ? 'Kurus'
                          : bmiVal < 25
                            ? 'Normal'
                            : bmiVal < 30
                              ? 'Berlebih'
                              : 'Obesitas';
                      return `${h} cm · ${w} kg (IMT ${bmiVal.toFixed(1)} · ${cat})`;
                    }
                    if (p.height_cm) return `${p.height_cm} cm`;
                    if (p.weight_kg) return `${p.weight_kg} kg`;
                    return 'Belum diisi';
                  })(),
                },
                { label: 'Kota', value: p.city || 'Belum diisi' },
                {
                  label: 'Aktivitas Harian',
                  value:
                    {
                      sedentary: 'Banyak duduk',
                      lightly_active: 'Aktif ringan',
                      moderately_active: 'Cukup aktif',
                      very_active: 'Sangat aktif',
                    }[p.daily_activity_level] || 'Belum diisi',
                },
                {
                  label: 'Intensitas Olahraga',
                  value:
                    {
                      low: 'Ringan',
                      moderate: 'Sedang',
                      vigorous: 'Tinggi',
                    }[p.preferred_intensity] || 'Belum diisi',
                },
                { label: 'Jam Sibuk', value: p.busy_hours || 'Belum diisi' },
                {
                  label: 'Waktu Olahraga',
                  value:
                    {
                      morning: 'Pagi (05.30–07.30)',
                      afternoon: 'Sore (16.30–18.30)',
                      evening: 'Malam (19.00–21.00)',
                      weekend_focus: 'Akhir Pekan',
                    }[p.preferred_workout_time] || 'Belum diisi',
                },
                { label: 'Jam Tidur', value: p.sleep_window || 'Belum diisi' },
                { label: 'Preferensi Makanan', value: toHumanPrefList(p.dietary_preferences) },
                { label: 'Preferensi Olahraga', value: toHumanPrefList(p.activity_preferences) },
                {
                  label: 'Riwayat Kondisi',
                  value:
                    Array.isArray(p.known_conditions) && p.known_conditions.length
                      ? toHumanPrefList(p.known_conditions)
                      : 'Tidak ada',
                },
                {
                  label: 'Alergi',
                  value:
                    Array.isArray(p.allergies) && p.allergies.length
                      ? p.allergies.join(', ')
                      : 'Tidak ada',
                },
              ]}
            />
            {p.personal_notes ? (
              <Text style={[styles.bodySmall, { marginTop: 4 }]}>{p.personal_notes}</Text>
            ) : null}
          </AccordionSection>

          <Card compact>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>Privasi & Izin</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Ringkasan penilaian gejala hanya dibagikan atas persetujuan Anda.
            </Text>
          </Card>

          <Card compact>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>Riwayat & Pemesanan</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Lihat riwayat penilaian dan jadwal konsultasi.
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
                if (!globalThis.confirm || globalThis.confirm('Anda akan keluar dari sesi ini.')) {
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
