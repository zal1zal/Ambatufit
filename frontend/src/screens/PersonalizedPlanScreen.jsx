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
  AccordionSection,
  Card,
  DarkHeroCard,
  NutritionCategoryVisual,
  PrimaryButton,
  SafetyNotice,
  SecondaryButton,
  SimpleTable,
  StatusBadge,
  SuccessNotice,
  TechnicalLabel,
  TextField,
  cleanWebCitations,
  extractImageUrl,
  uiStyles as styles,
} from '../components/UI';
import { useAuth } from '../state/AuthContext';
import {
  GOAL_LABEL_ID,
  PREF_LABEL_ID,
  PLAN_STATUS_LABEL_ID,
  BPOM_SCAN_PRESETS,
  cleanGuidanceDescription,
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
  const topUrgent = current?.safety_level === 'urgent';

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
    setNotice('');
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
      setNotice('Draf rencana personal berhasil dibuat.');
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
    setNotice('');
    try {
      const updated = await ApiService.plans.activate(current.id);
      setSelectedPlan(updated);
      setNotice('Rencana personal berhasil diaktifkan.');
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
    setNotice('');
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
      setNotice('Rencana personal berhasil diperbarui.');
      planList.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  const [notice, setNotice] = useState('');
  const [activeTab, setActiveTab] = useState('schedule');

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.PersonalizedPlan }}
      title="Rencana Personal"
    >
      <SuccessNotice message={notice} onDismiss={() => setNotice('')} />
      {topUrgent && (
        <SafetyNotice
          level="urgent"
          title="Pertolongan Segera"
          message={
            (current.safety_notes || []).length > 0
              ? `Tunda rencana ini. ${current.safety_notes.join(' ')}`
              : 'Tunda rencana ini. Jika mengalami gejala berat seperti sulit bernapas atau nyeri dada, segera hubungi layanan darurat.'
          }
        />
      )}
      <DataState
        loading={planList.loading && !current}
        error={planList.error && !current ? planList.error : ''}
        reload={planList.reload}
      />
      {error && current ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <AccordionSection
        key={current ? 'draft-collapsed' : 'draft-open'}
        title="Buat Draft Rencana Baru"
        summary="Sesuaikan dengan keluhan atau lokasi Anda"
        defaultOpen={!current}
      >
        <TextField
          label="Keluhan saat ini (opsional)"
          value={complaint}
          onChangeText={setComplaint}
          placeholder="Contoh: nyeri lutut atau maag"
        />
        <TextField
          label="Kota domisili (opsional)"
          value={city}
          onChangeText={setCity}
          placeholder="Contoh: Bandung"
        />
        <SecondaryButton
          title={locBusy ? 'Mendeteksi lokasi GPS...' : 'Gunakan Lokasi Saya (GPS)'}
          onPress={detectPlanLocation}
        />
        {locNote ? <Text style={styles.bodySmall}>{locNote}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton title="Buat Draft Rencana Personal" onPress={generateDraft} loading={busy} />
      </AccordionSection>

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
          ? customSchedule
              .filter((row) => Array.isArray(row) && row.length >= 2)
              .map((row) =>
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
        const isUrgent = current.safety_level === 'urgent';
        const isReview = current.safety_level === 'review_recommended' || current.status === 'needs_review';
        const heroBadge = isUrgent
          ? { label: 'Darurat', variant: 'urgent' }
          : isReview
            ? { label: 'Perlu Tinjauan', variant: 'review' }
            : current.status === 'active'
              ? { label: 'Aktif', variant: 'active' }
              : current.status === 'completed'
                ? { label: 'Selesai', variant: 'info' }
                : current.status === 'archived'
                  ? { label: 'Arsip', variant: 'suggested' }
                  : { label: 'Draft', variant: 'draft' };

        return (
          <>
            {!isUrgent && isReview && (current.safety_notes || []).length > 0 && (
              <SafetyNotice
                level="review_recommended"
                title="Catatan Keamanan"
                message={current.safety_notes.join(' ')}
              />
            )}
            <DarkHeroCard style={{ padding: 16, gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0 }]}>
                  v{current.version} · {goalLabel}
                </Text>
                <StatusBadge label={heroBadge.label} variant={heroBadge.variant} />
              </View>
              <Text style={[styles.body, { color: tokens.color.textOnDark, marginTop: 0 }]}>
                {current.goal_summary}
              </Text>
              {current.nutrition?.targets ? (() => {
                const nt = current.nutrition.targets;
                const kcal = nt.daily_calories_kcal ?? nt.caloriesKcal ?? nt.calories;
                const prot = nt.protein_g ?? nt.proteinG ?? nt.protein;
                const carb = nt.carbs_g ?? nt.carbsG ?? nt.carbs;
                const fat = nt.fat_g ?? nt.fatG ?? nt.fat;
                const cells = [
                  kcal != null ? { label: 'Energi', value: `${kcal} kkal` } : null,
                  prot != null ? { label: 'Protein', value: `${prot} g` } : null,
                  carb != null ? { label: 'Karbohidrat', value: `${carb} g` } : null,
                  fat != null ? { label: 'Lemak', value: `${fat} g` } : null,
                ].filter(Boolean);
                return cells.length ? (
                  <View style={{ gap: 6 }}>
                    <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0 }]}>
                      Target Gizi Harian
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {cells.map((cell) => (
                        <View
                          key={cell.label}
                          style={{
                            flexGrow: 1,
                            minWidth: '45%',
                            backgroundColor: tokens.color.surfaceDarkRaised,
                            borderRadius: tokens.radius.sm,
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            gap: 2,
                          }}
                        >
                          <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0, fontSize: 13 }]}>
                            {cell.label}
                          </Text>
                          <Text style={[styles.body, { color: tokens.color.primary, marginTop: 0, fontFamily: fontFamilies.bodySemiBold }]}>
                            {cell.value}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null;
              })() : null}
              {current.status === 'draft' && !isUrgent && (
                <PrimaryButton title="Konfirmasi & Aktifkan Rencana" onPress={activate} loading={busy} />
              )}
            </DarkHeroCard>

            {recoveryFocus ? (
              <Card compact style={{ borderLeftWidth: 4, borderLeftColor: tokens.color.warning, backgroundColor: tokens.color.warningBackground }}>
                <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 15, color: tokens.color.text }}>
                  {recoveryTitle || 'Fokus Pemulihan Khusus'}
                </Text>
                <Text style={[styles.bodySmall, { marginTop: 0 }]}>{recoveryFocus}</Text>
              </Card>
            ) : null}

            {(current.clarification_questions || []).length > 0 ? (
              <Card compact>
                {(current.clarification_questions || []).map((q, idx) => (
                  <Text key={idx} style={styles.error}>
                    • {q}
                  </Text>
                ))}
              </Card>
            ) : null}

            {/* Segmented Tabs: Jadwal | Gizi & Kebiasaan | Referensi */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                { key: 'schedule', label: 'Jadwal' },
                { key: 'nutrition', label: 'Gizi & Kebiasaan' },
                { key: 'refs', label: 'Referensi' },
              ].map((tabItem) => (
                <SecondaryButton
                  key={tabItem.key}
                  selected={activeTab === tabItem.key}
                  title={tabItem.label}
                  onPress={() => setActiveTab(tabItem.key)}
                  style={{ flex: 1, minHeight: 44, paddingHorizontal: 8 }}
                />
              ))}
            </View>

            {activeTab === 'schedule' && (
              <Card>
                <Text style={styles.cardTitle}>
                  {recoveryTitle ? `Jadwal Pemulihan: ${recoveryTitle}` : 'Jadwal Harian'}
                </Text>
                <View style={{ gap: 10 }}>
                  {scheduleRows.map((row, idx) => (
                    <View
                      key={idx}
                      style={{
                        borderWidth: 1,
                        borderColor: tokens.color.border,
                        borderRadius: tokens.radius.sm,
                        padding: 12,
                        gap: 4,
                        backgroundColor: tokens.color.background,
                      }}
                    >
                      <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 15, color: tokens.color.accent }}>
                        {row[0]}
                      </Text>
                      <Text style={styles.body}>{row[1]}</Text>
                      {row[2] ? <Text style={styles.bodySmall}>{row[2]}</Text> : null}
                    </View>
                  ))}
                </View>
              </Card>
            )}

            {activeTab === 'nutrition' && (
              <>
                <Card>
                  <Text style={styles.cardTitle}>Info & Target Gizi Penyesuai</Text>
                  {current.nutrition?.targets ? (() => {
                    const nt = current.nutrition.targets;
                    const kcal = nt.daily_calories_kcal ?? nt.caloriesKcal ?? nt.calories;
                    const prot = nt.protein_g ?? nt.proteinG ?? nt.protein;
                    const carb = nt.carbs_g ?? nt.carbsG ?? nt.carbs;
                    const fat = nt.fat_g ?? nt.fatG ?? nt.fat;
                    return (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {[
                          ['Energi', kcal != null ? `${kcal} kkal` : 'Belum ada data'],
                          ['Protein', prot != null ? `${prot} g` : 'Belum ada data'],
                          ['Karbohidrat', carb != null ? `${carb} g` : 'Belum ada data'],
                          ['Lemak', fat != null ? `${fat} g` : 'Belum ada data'],
                        ].map(([lbl, val]) => (
                          <View
                            key={lbl}
                            style={{
                              flexGrow: 1,
                              minWidth: '45%',
                              backgroundColor: tokens.color.background,
                              borderRadius: tokens.radius.sm,
                              padding: 10,
                            }}
                          >
                            <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 14, lineHeight: 20 }]}>{lbl}</Text>
                            <Text style={[styles.cardTitle, { marginTop: 0 }]}>{val}</Text>
                          </View>
                        ))}
                      </View>
                    );
                  })() : null}
                  {(current.nutrition?.guidance_notes || []).map((n, i) => (
                    <Text key={`n${i}`} style={styles.bodySmall}>
                      • {n}
                    </Text>
                  ))}
                  <PrimaryButton
                    title="Buka Info & Target Gizi"
                    onPress={() => navigation.navigate(ROUTES.Nutrition)}
                  />
                </Card>

                {(current.habits || []).length > 0 && (
                  <Card>
                    <Text style={styles.cardTitle}>Kebiasaan Harian</Text>
                    <View style={{ gap: 10 }}>
                      {(current.habits || []).map((h, i) => {
                        const cleanDesc = cleanGuidanceDescription(h.description);
                        return (
                          <View
                            key={i}
                            style={{
                              paddingBottom: i < (current.habits || []).length - 1 ? 10 : 0,
                              borderBottomWidth: i < (current.habits || []).length - 1 ? 1 : 0,
                              borderBottomColor: tokens.color.grid,
                              gap: 4,
                            }}
                          >
                            <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 16, lineHeight: 22, color: tokens.color.text }}>
                              • {h.title}
                            </Text>
                            {cleanDesc ? <Text style={[styles.bodySmall, { marginTop: 0 }]}>{cleanDesc}</Text> : null}
                          </View>
                        );
                      })}
                    </View>
                  </Card>
                )}

                {!topUrgent && !current.activity?.restricted_by_safety && (
                  <Card style={{ gap: 12 }}>
                    <View style={{ gap: 2 }}>
                      <TechnicalLabel>AKTIVITAS & MITRA GYM</TechnicalLabel>
                      <Text style={[styles.cardTitle, { marginTop: 0 }]}>Aktivitas & Gym</Text>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      <View
                        style={{
                          flexGrow: 1,
                          minWidth: '45%',
                          backgroundColor: tokens.color.background,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                          gap: 2,
                        }}
                      >
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>
                          Preferensi aktivitas
                        </Text>
                        <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 15 }]}>
                          {actLabel}
                        </Text>
                      </View>
                      <View
                        style={{
                          flexGrow: 1,
                          minWidth: '45%',
                          backgroundColor: tokens.color.background,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                          gap: 2,
                        }}
                      >
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>
                          Fokus tujuan
                        </Text>
                        <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 15 }]}>
                          {goalLabel}
                        </Text>
                      </View>
                    </View>
                    {(current.activity?.guidance_notes || []).length > 0 ? (
                      <View style={{ gap: 8 }}>
                        {(current.activity?.guidance_notes || []).map((n, i) => (
                          <View
                            key={`a${i}`}
                            style={{
                              backgroundColor: tokens.color.background,
                              borderLeftWidth: 3,
                              borderLeftColor: tokens.color.accent,
                              borderRadius: tokens.radius.sm,
                              paddingVertical: 8,
                              paddingHorizontal: 10,
                            }}
                          >
                            <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                              {n}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {(current.activity?.gyms || []).length > 0 ? (
                      <GymMapCard gyms={current.activity.gyms} userLocation={userLocation} />
                    ) : null}
                    <PrimaryButton
                      title="Cari Gym untuk Rencana Ini"
                      onPress={() => navigation.navigate(ROUTES.Gyms)}
                    />
                  </Card>
                )}
              </>
            )}

            {activeTab === 'refs' && (
              <>
                {supplementSuggestions.length > 0 && (
                  <Card>
                    <Text style={styles.cardTitle}>Suplemen & Obat Pendukung</Text>
                    <View style={{ gap: 10 }}>
                      {supplementSuggestions.map((s, si) => (
                        <View
                          key={si}
                          style={{
                            borderWidth: 1,
                            borderColor: tokens.color.border,
                            borderRadius: tokens.radius.sm,
                            backgroundColor: tokens.color.background,
                            padding: 12,
                            gap: 6,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <NutritionCategoryVisual
                              name={s?.name || 'Suplemen'}
                              category={s?.category || 'suplemen'}
                              imageUrl={extractImageUrl(s)}
                              size={46}
                            />
                            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                              <Text style={[styles.body, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold }]}>
                                {s?.name || 'Suplemen'}
                              </Text>
                              {Array.isArray(s?.example_brands) && s.example_brands.length > 0 ? (
                                <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                                  Contoh merek: {s.example_brands.join(', ')}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          {s?.purpose ? (
                            <Text style={[styles.bodySmall, { marginTop: 0 }]}>{s.purpose}</Text>
                          ) : null}
                          {s?.safety_note ? (
                            <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.warning }]}>
                              Catatan: {s.safety_note}
                            </Text>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  </Card>
                )}

                {webRefs.length > 0 && (
                  <Card>
                    <Text style={styles.cardTitle}>Sumber Referensi</Text>
                    {webRefs.map((c, i) => (
                      <Text key={i} style={styles.bodySmall}>
                        • {c.title}
                      </Text>
                    ))}
                  </Card>
                )}

                <AccordionSection
                  title="Revisi Rencana"
                  summary="Perbarui rencana bila kondisi atau target berubah"
                >
                  {(current.monitoring_guidance || []).map((m, i) => (
                    <Text key={i} style={styles.bodySmall}>
                      • {m}
                    </Text>
                  ))}
                  <TextField
                    label="Alasan revisi"
                    value={revReason}
                    onChangeText={setRevReason}
                    placeholder="Contoh: Tambah protein atau keluhan sudah membaik"
                  />
                  <SecondaryButton title="Buat Revisi Rencana" onPress={revise} disabled={busy} />
                </AccordionSection>
              </>
            )}
          </>
        );
      })()}
    </Page>
  );
}

export default PersonalizedPlanScreen;
