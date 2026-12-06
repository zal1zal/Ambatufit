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

export function PersonalizedPlanScreen({ navigation, route }) {
  const planList = useRemote(() => ApiService.plans.list(), [], navigation);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [complaint, setComplaint] = useState('');
  const [city, setCity] = useState('');
  const [userLocation, setUserLocation] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locNote, setLocNote] = useState('');
  const [revReason, setRevReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const plans = records(planList.data);
  const current = selectedPlan || plans[0] || null;

  const detectPlanLocation = async () => {
    setLocBusy(true);
    setLocNote('');
    try {
      const coords = await getCurrentUserLocation();
      setUserLocation(coords);
      setLocNote(
        `Lokasi saat ini aktif (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}) — saran gym akan diurutkan dari yang terdekat.`,
      );
    } catch (e) {
      setLocNote(e?.message || 'Lokasi tidak dapat diakses.');
    } finally {
      setLocBusy(false);
    }
  };

  const generateDraft = async () => {
    setBusy(true);
    setError('');
    try {
      const p = await ApiService.plans.createDraft({
        ...(complaint.trim() ? { reported_complaint: complaint.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(userLocation
          ? {
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
              radius_km: 15,
            }
          : {}),
      });
      setSelectedPlan(p);
      planList.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  const activate = async () => {
    if (!current) return;
    setBusy(true);
    setError('');
    try {
      const updated = await ApiService.plans.activate(current.id);
      setSelectedPlan(updated);
      planList.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  const revise = async () => {
    if (!current) return;
    const reason = revReason.trim() || 'Penyesuaian tujuan/preferensi dan kondisi terbaru';
    setBusy(true);
    setError('');
    try {
      const rev = await ApiService.plans.revise(current.id, {
        revision_reason: reason,
        ...(complaint.trim() ? { reported_complaint: complaint.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(userLocation
          ? {
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
              radius_km: 15,
            }
          : {}),
      });
      setRevReason('');
      setSelectedPlan(rev);
      planList.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.PersonalizedPlan }}
      eyebrow="AMBATUFIT / RENCANA PERSONAL"
      title="RENCANA PERSONAL"
      subtitle="Rencana gaya hidup yang disesuaikan dengan profil dan kondisi Anda"
    >
      <Card dark>
        <TechnicalLabel dark>BUAT RENCANA HIDUP SEHAT</TechnicalLabel>
        <Text style={[styles.cardTitle, { color: tokens.color.textOnDark }]}>
          Susun Jadwal Makan & Aktivitas Pribadi
        </Text>
        <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
          Rencana ini akan disusun secara otomatis dalam bentuk tabel harian sesuai tujuan kesehatan di
          profil Anda. Kedua kolom di bawah bersifat opsional (boleh dikosongkan).
        </Text>
        <TextField
          dark
          label="Keluhan fisik yang sedang dirasakan (opsional)"
          value={complaint}
          onChangeText={setComplaint}
          placeholder="Contoh: nyeri lutut atau maag (kosongkan jika sehat)"
        />
        <TextField
          dark
          label="Nama kota tempat tinggal Anda (opsional)"
          value={city}
          onChangeText={setCity}
          placeholder="Contoh: Bandung (atau gunakan lokasi GPS di bawah)"
        />
        <SecondaryButton
          dark
          title={locBusy ? 'Mendeteksi lokasi GPS...' : 'Gunakan Lokasi Saya Saat Ini (GPS)'}
          onPress={detectPlanLocation}
        />
        {locNote ? (
          <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>{locNote}</Text>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton title="Buat Draft Rencana Personal" onPress={generateDraft} loading={busy} />
      </Card>

      {current && (() => {
        const goalLabel = GOAL_LABEL_ID[current.personalization_basis?.health_goal] || current.goal_summary;
        const dietLabel = toHumanPrefList(current.personalization_basis?.dietary_preferences);
        const actLabel = toHumanPrefList(current.personalization_basis?.activity_preferences);
        const statusLabel = PLAN_STATUS_LABEL_ID[current.status] || current.status;
        const customSchedule = Array.isArray(current.personalization_basis?.daily_schedule)
          ? current.personalization_basis.daily_schedule
          : null;
        const recoveryTitle = current.personalization_basis?.recovery_focus_title;
        const recoveryFocus = current.personalization_basis?.recovery_focus;
        const supplementSuggestions = Array.isArray(
          current.personalization_basis?.supplement_and_otc_suggestions,
        )
          ? current.personalization_basis.supplement_and_otc_suggestions
          : [];
        const scheduleRows = customSchedule
          ? customSchedule.map((row) =>
              row.length >= 4
                ? row.slice(0, 4)
                : [...row, 'Mendukung pencapaian target kesehatan harian Anda.'],
            )
          : [
              [
                'Pagi (06.00 – 09.00)',
                `Sarapan ${dietLabel.toLowerCase()} + 1 gelas air putih`,
                current.activity?.restricted_by_safety
                  ? 'Istirahat dulu; hindari olahraga berat sementara'
                  : `Aktivitas ringan: ${actLabel} (15–20 menit)`,
                'Mengisi energi awal hari & menjaga metabolisme tubuh tetap stabil',
              ],
              [
                'Siang (12.00 – 14.00)',
                'Makan siang porsi gizi seimbang (sayur, protein, karbohidrat)',
                'Peregangan ringan 5 menit di sela aktivitas',
                'Menjaga fokus kerja/kuliah dan mencegah kekakuan otot',
              ],
              [
                'Sore (16.00 – 18.00)',
                'Camilan sehat (buah potong) & penuhi minum air harian',
                current.activity?.restricted_by_safety
                  ? 'Lakukan aktivitas santai saja di rumah'
                  : 'Lanjutkan gerak aktif ringan sesuai kemampuan',
                'Mencegah dehidrasi & menjaga daya tahan tubuh',
              ],
              [
                'Malam (19.00 – 22.00)',
                'Makan malam secukupnya (jeda minimal 2 jam sebelum tidur)',
                'Catat kondisi hari ini di menu Perkembangan & tidur cukup',
                'Membantu pemulihan sel tubuh & kualitas tidur lebih nyenyak',
              ],
            ];
        const webRefs = cleanWebCitations(current.rag_citations);

        return (
          <>
            <SafetyNotice level={current.safety_level} message={current.disclaimer} />
            <Card>
              <TechnicalLabel>
                VERSI KE-{current.version} · STATUS: {statusLabel.toUpperCase()}
              </TechnicalLabel>
              <Text style={styles.cardTitle}>1. Tujuan & Profil Rencana Anda</Text>
              <Text style={styles.body}>{current.goal_summary}</Text>
              {recoveryFocus ? (
                <View
                  style={{
                    backgroundColor: tokens.color.warningBackground,
                    borderLeftWidth: 4,
                    borderColor: tokens.color.primaryStrong,
                    padding: 12,
                    borderRadius: tokens.radius.sm,
                    marginVertical: 4,
                    gap: 4,
                  }}
                >
                  <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 15, color: tokens.color.text }}>
                    {recoveryTitle || 'Fokus Pemulihan Khusus'}
                  </Text>
                  <Text style={styles.bodySmall}>{recoveryFocus}</Text>
                </View>
              ) : null}
              <SimpleTable
                headers={['Data Profil', 'Pengaturan Anda']}
                rows={[
                  ['Tujuan Utama', goalLabel],
                  ...(current.personalization_basis?.reported_complaint
                    ? [['Keluhan Dilaporkan', current.personalization_basis.reported_complaint]]
                    : []),
                  ['Pilihan Makanan', dietLabel],
                  ['Olahraga Disukai', actLabel],
                  ['Status Rencana', statusLabel],
                ]}
              />
              {(current.clarification_questions || []).map((q, idx) => (
                <Text key={idx} style={styles.error}>
                  • Mohon lengkapi profil Anda: {q}
                </Text>
              ))}
              {current.status === 'draft' && current.safety_level !== 'urgent' && (
                <PrimaryButton title="Konfirmasi & Aktifkan Rencana" onPress={activate} loading={busy} />
              )}
            </Card>

            <Card>
              <TechnicalLabel>2. TABEL JADWAL HARIAN YANG MUDAH DIIKUTI</TechnicalLabel>
              <Text style={styles.cardTitle}>
                {recoveryTitle ? `Jadwal Pemulihan Harian: ${recoveryTitle}` : 'Panduan Makan & Aktivitas Sehari-hari'}
              </Text>
              <SimpleTable
                headers={
                  customSchedule
                    ? ['Waktu', 'Fokus Sesi', 'Langkah Praktis', 'Manfaat']
                    : ['Waktu', 'Anjuran Makan', 'Anjuran Aktivitas', 'Manfaat']
                }
                rows={scheduleRows}
              />
            </Card>

            {supplementSuggestions.length > 0 && (
              <Card>
                <TechnicalLabel>OBAT BEBAS & SUPLEMEN PENDUKUNG (EDUKATIF)</TechnicalLabel>
                <Text style={styles.cardTitle}>
                  Referensi Jenis Suplemen / Obat OTC & Rekomendasi Merek
                </Text>
                <Text style={styles.bodySmall}>
                  Bersifat referensi edukatif umum (bukan resep dokter). Selalu periksa label BPOM,
                  aturan pakai, dan konsultasikan ke dokter atau apoteker bila memiliki kondisi khusus.
                </Text>
                <SimpleTable
                  headers={['Jenis & Golongan', 'Rekomendasi Merek', 'Manfaat & Catatan']}
                  rows={supplementSuggestions.map((s) => [
                    `${s.name} (${String(s.category || 'suplemen').replace(/_/g, ' ')})`,
                    Array.isArray(s.example_brands) && s.example_brands.length
                      ? s.example_brands.join(', ')
                      : 'Tanyakan merek terdaftar BPOM di apotek',
                    [s.purpose, s.safety_note].filter(Boolean).join(' · '),
                  ])}
                />
              </Card>
            )}

            <Card>
              <TechnicalLabel>3. PANDUAN KEBIASAAN SEHAT</TechnicalLabel>
              <SimpleTable
                headers={['Kebiasaan', 'Keterangan']}
                rows={(current.habits || []).map((h) => [h.title, h.description])}
              />
            </Card>

            <Card>
              <TechnicalLabel>4. CATATAN NUTRISI & OLAHRAGA</TechnicalLabel>
              {current.nutrition?.targets ? (
                <>
                  <Text style={styles.cardTitle}>Target Gizi & Porsi Harian (AmbatuFit)</Text>
                  <SimpleTable
                    headers={['Komponen Gizi Harian', 'Target Terstruktur']}
                    rows={[
                      ['Energi Harian', `${current.nutrition.targets.daily_calories_kcal} kkal`],
                      ['Protein', `${current.nutrition.targets.protein_g} g`],
                      ['Karbohidrat', `${current.nutrition.targets.carbs_g} g`],
                      ['Lemak', `${current.nutrition.targets.fat_g} g`],
                      ['Frekuensi Makan', `${current.nutrition.targets.meals_per_day} kali / hari`],
                    ]}
                  />
                  {(current.nutrition.targets.portion_guide || []).map((pg, idx) => (
                    <Text key={`pg-${idx}`} style={styles.bodySmall}>
                      • Panduan porsi: {pg}
                    </Text>
                  ))}
                </>
              ) : null}
              {(current.nutrition?.guidance_notes || []).map((n, i) => (
                <Text key={`n${i}`} style={styles.bodySmall}>
                  • {n}
                </Text>
              ))}
              {(current.nutrition?.items || []).map((f) => (
                <Text key={f.id} style={styles.body}>
                  • {f.name} ({f.calories_kcal ?? '—'} kkal, Protein {f.protein_g ?? '—'} g)
                </Text>
              ))}
              {(current.activity?.guidance_notes || []).map((n, i) => (
                <Text key={`a${i}`} style={styles.bodySmall}>
                  • {n}
                </Text>
              ))}
              {(current.activity?.gyms || []).map((g) => (
                <Text key={g.id} style={styles.body}>
                  • {g.name} ({g.address || 'Alamat belum tersedia'})
                </Text>
              ))}
            </Card>

            <Card>
              <TechnicalLabel>5. PERHATIAN KESELAMATAN</TechnicalLabel>
              {(current.safety_notes || []).length > 0 ? (
                <>
                  {current.safety_notes.map((n, i) => (
                    <Text key={i} style={styles.error}>
                      • {n}
                    </Text>
                  ))}
                  <SecondaryButton
                    title="Konsultasi Tenaga Profesional"
                    onPress={() => navigation.navigate(ROUTES.Professionals, { specialty: 'doctor' })}
                  />
                </>
              ) : (
                <Text style={styles.bodySmall}>
                  Tidak ditemukan keluhan berbahaya; jalankan panduan harian sesuai kemampuan tubuh Anda.
                </Text>
              )}
            </Card>

            {webRefs.length > 0 && (
              <Card>
                <TechnicalLabel>6. REFERENSI INTERNET</TechnicalLabel>
                {webRefs.map((c, i) => (
                  <Text key={i} style={styles.bodySmall}>
                    • Sumber Internet: {c.title} — {c.url}
                  </Text>
                ))}
              </Card>
            )}

            <Card>
              <TechnicalLabel>7. SESUAIKAN RENCANA</TechnicalLabel>
              {(current.monitoring_guidance || []).map((m, i) => (
                <Text key={i} style={styles.bodySmall}>
                  • {m}
                </Text>
              ))}
              <TextField
                label="Jika ingin mengubah rencana, tulis alasannya di sini"
                value={revReason}
                onChangeText={setRevReason}
                placeholder="Contoh: Menambah porsi protein atau keluhan lutut sudah membaik"
              />
              <SecondaryButton title="Buat Revisi Rencana (Versi Baru)" onPress={revise} />
            </Card>
          </>
        );
      })()}
    </Page>
  );
}

export default PersonalizedPlanScreen;
