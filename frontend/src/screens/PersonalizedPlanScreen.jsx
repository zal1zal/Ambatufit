import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  GymMapCard,
  getCurrentUserLocation,
  openGymInMaps,
} from '../components/GymMapCard';
import {
  AccordionSection,
  Card,
  DarkHeroCard,
  GymEditorialVisual,
  NutritionCategoryVisual,
  PrimaryButton,
  ProviderAttribution,
  SafetyNotice,
  SecondaryButton,
  StatusBadge,
  SuccessNotice,
  TextField,
  cleanWebCitations,
  extractImageUrl,
  uiStyles as styles,
} from '../components/UI';
import { buildPlanGymProfile, rankGymsForCase } from '../services/planGymMatcher';
import {
  GOAL_LABEL_ID,
  cleanGuidanceDescription,
  toHumanPrefList,
  records,
  getError,
  findMatchedAllergies,
  useRemote,
  DataState,
  Page,
} from './screenHelpers';

export function PersonalizedPlanScreen({ navigation, route }) {
  const initialComplaintParam = route?.params?.initialComplaint || '';
  const initialTabParam = route?.params?.initialTab || 'schedule';
  const assessmentSummaryParam = route?.params?.assessmentSummary || '';

  const planList = useRemote(() => ApiService.plans.list(), [], navigation);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [complaint, setComplaint] = useState(initialComplaintParam);
  const [city, setCity] = useState('');
  const [userLocation, setUserLocation] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locNote, setLocNote] = useState('');
  const [revReason, setRevReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activeTab, setActiveTab] = useState(initialTabParam);

  const [userAllergies, setUserAllergies] = useState([]);
  const [profileCity, setProfileCity] = useState('');
  const [profileWorkoutTime, setProfileWorkoutTime] = useState('');
  const [profileIntensity, setProfileIntensity] = useState('');
  const [liveGyms, setLiveGyms] = useState([]);
  const [gymsLoading, setGymsLoading] = useState(false);
  const [gymsError, setGymsError] = useState('');
  const [selectedGymId, setSelectedGymId] = useState(null);
  const [pinnedGymId, setPinnedGymId] = useState(null);

  useEffect(() => {
    if (route?.params?.initialComplaint) {
      setComplaint(route.params.initialComplaint);
    }
    if (route?.params?.initialTab) {
      setActiveTab(route.params.initialTab);
    }
  }, [route?.params?.initialComplaint, route?.params?.initialTab]);

  useEffect(() => {
    let alive = true;
    ApiService.profile
      ?.get?.()
      ?.then((prof) => {
        if (!alive || !prof) return;
        if (Array.isArray(prof.allergies)) setUserAllergies(prof.allergies);
        if (typeof prof.city === 'string' && prof.city.trim()) setProfileCity(prof.city.trim());
        if (typeof prof.preferred_workout_time === 'string') {
          setProfileWorkoutTime(prof.preferred_workout_time);
        }
        if (typeof prof.preferred_intensity === 'string') {
          setProfileIntensity(prof.preferred_intensity);
        }
      })
      ?.catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const plans = records(planList.data);
  const current = selectedPlan || plans[0] || null;
  const topUrgent = current?.safety_level === 'urgent';
  const effectiveCity = city.trim() || profileCity || '';

  const gymProfile = useMemo(
    () => (current ? buildPlanGymProfile(current, complaint) : null),
    [current, complaint],
  );

  // Enrich gym recommendations from AmbatuMove (with fallback to Integration API)
  useEffect(() => {
    if (!current || !gymProfile || gymProfile.safetyMode === 'blocked') {
      setLiveGyms([]);
      setGymsError('');
      setGymsLoading(false);
      return;
    }

    let alive = true;
    const fetchPartnerGyms = async () => {
      const planGyms = Array.isArray(current.activity?.gyms) ? current.activity.gyms : [];
      if (!ApiService.move?.gyms && !ApiService.integration?.fitnessGyms) {
        setLiveGyms([]);
        return;
      }
      setGymsLoading(true);
      setGymsError('');
      try {
        let fetched = [];
        if (ApiService.move?.gyms) {
          try {
            const res = await ApiService.move.gyms({
              q: effectiveCity || undefined,
              latitude: userLocation?.latitude,
              longitude: userLocation?.longitude,
              radius_km: userLocation ? 15 : undefined,
              limit: 8,
            });
            fetched = Array.isArray(res?.data) ? res.data : [];
            // If city filter yielded 0, retry broadly so user still sees partner gyms
            if (fetched.length === 0 && effectiveCity) {
              const broadRes = await ApiService.move.gyms({ limit: 8 });
              fetched = Array.isArray(broadRes?.data) ? broadRes.data : [];
            }
          } catch {
            if (ApiService.integration?.fitnessGyms) {
              const fallbackRes = await ApiService.integration.fitnessGyms(
                effectiveCity || undefined,
                userLocation
                  ? {
                      latitude: userLocation.latitude,
                      longitude: userLocation.longitude,
                      radius_km: 15,
                    }
                  : {},
              );
              fetched = Array.isArray(fallbackRes?.items) ? fallbackRes.items : [];
            } else {
              throw new Error('Layanan direktori gym AmbatuMove sedang tidak dapat dijangkau.');
            }
          }
        } else if (ApiService.integration?.fitnessGyms) {
          const fallbackRes = await ApiService.integration.fitnessGyms(
            effectiveCity || undefined,
            userLocation
              ? {
                  latitude: userLocation.latitude,
                  longitude: userLocation.longitude,
                  radius_km: 15,
                }
              : {},
          );
          fetched = Array.isArray(fallbackRes?.items) ? fallbackRes.items : [];
        }
        if (alive) setLiveGyms(fetched);
      } catch (e) {
        if (alive) {
          setLiveGyms([]);
          if (planGyms.length === 0) {
            setGymsError(getError(e));
          }
        }
      } finally {
        if (alive) setGymsLoading(false);
      }
    };

    fetchPartnerGyms();
    return () => {
      alive = false;
    };
  }, [current?.id, current?.version, gymProfile?.safetyMode, effectiveCity, userLocation?.latitude, userLocation?.longitude]);

  const rankedGyms = useMemo(() => {
    if (!current || !gymProfile || gymProfile.safetyMode === 'blocked') return [];
    const fromPlan = Array.isArray(current.activity?.gyms) ? current.activity.gyms : [];
    const combined = [...fromPlan, ...liveGyms];
    return rankGymsForCase(combined, gymProfile, userLocation);
  }, [current, gymProfile, liveGyms, userLocation]);

  const activePlanGym = useMemo(() => {
    if (!rankedGyms.length) return null;
    if (pinnedGymId) {
      const found = rankedGyms.find((g) => g.id === pinnedGymId);
      if (found) return found;
    }
    return rankedGyms[0];
  }, [rankedGyms, pinnedGymId]);

  const workoutTimeLabel = useMemo(() => {
    const raw =
      current?.personalization_basis?.preferred_workout_time || profileWorkoutTime || '';
    return (
      {
        morning: 'Pagi (05.30–07.30)',
        afternoon: 'Sore (16.30–18.30)',
        evening: 'Malam (19.00–21.00)',
        weekend_focus: 'Akhir Pekan',
      }[raw] || 'Fleksibel sesuai jadwal harian'
    );
  }, [current?.personalization_basis?.preferred_workout_time, profileWorkoutTime]);

  const intensityLabel = useMemo(() => {
    if (gymProfile?.safetyMode === 'caution') return 'Ringan (pemulihan)';
    const raw =
      current?.personalization_basis?.preferred_intensity || profileIntensity || '';
    return (
      {
        low: 'Ringan',
        moderate: 'Sedang',
        vigorous: 'Tinggi',
      }[raw] || 'Sedang bertahap'
    );
  }, [current?.personalization_basis?.preferred_intensity, profileIntensity, gymProfile?.safetyMode]);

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

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.PersonalizedPlan }}
      title="Rencana Personal"
    >
      <SuccessNotice message={notice} onDismiss={() => setNotice('')} />
      {assessmentSummaryParam ? (
        <Card compact tone="accent" style={{ gap: 6 }}>
          <Text style={[styles.cardTitle, { marginTop: 0 }]}>
            Konteks dari Cek Gejala Terakhir
          </Text>
          <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
            {assessmentSummaryParam}
          </Text>
          <Text style={[styles.bodySmall, { marginTop: 0 }]}>
            Keluhan sudah diisikan di formulir di bawah agar jadwal, gizi, dan saran gym menyesuaikan kondisi Anda.
          </Text>
        </Card>
      ) : null}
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
        key={current && !initialComplaintParam ? 'draft-collapsed' : 'draft-open'}
        title="Buat Draft Rencana Baru"
        summary="Sesuaikan dengan keluhan atau lokasi Anda"
        defaultOpen={!current || Boolean(initialComplaintParam)}
      >
        <TextField
          label="Keluhan atau masalah saat ini (opsional)"
          value={complaint}
          onChangeText={setComplaint}
          placeholder="Contoh: nyeri lutut, skoliosis, atau maag"
        />
        <TextField
          label="Kota domisili (opsional)"
          value={city}
          onChangeText={setCity}
          placeholder={profileCity ? `Contoh: ${profileCity}` : 'Contoh: Bandung'}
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
        const planFoods = Array.isArray(current.nutrition?.foods)
          ? current.nutrition.foods
          : Array.isArray(current.nutrition?.items)
            ? current.nutrition.items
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
              <Card compact tone="warning" style={{ gap: 4 }}>
                <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 15, color: tokens.color.text }}>
                  {recoveryTitle || 'Fokus Pemulihan Khusus'}
                </Text>
                <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                  {recoveryFocus}
                </Text>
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

            {/* Segmented Tabs (2x2 Grid): Jadwal | Gizi & Kebiasaan | Aktivitas & Gym | Referensi */}
            <View style={{ gap: 8 }}>
              {[
                [
                  { key: 'schedule', label: 'Jadwal' },
                  { key: 'nutrition', label: 'Gizi & Kebiasaan' },
                ],
                [
                  { key: 'gym', label: 'Aktivitas & Gym' },
                  { key: 'refs', label: 'Referensi' },
                ],
              ].map((pair, rowIdx) => (
                <View key={`tab-row-${rowIdx}`} style={{ flexDirection: 'row', gap: 8 }}>
                  {pair.map((tabItem) => (
                    <SecondaryButton
                      key={tabItem.key}
                      selected={activeTab === tabItem.key}
                      title={tabItem.label}
                      onPress={() => setActiveTab(tabItem.key)}
                      style={{ flex: 1, width: undefined, minHeight: 44, paddingHorizontal: 8 }}
                    />
                  ))}
                </View>
              ))}
            </View>

            {activeTab === 'schedule' && (
              <>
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

                {gymProfile ? (
                  <Card
                    compact
                    tone={
                      gymProfile.safetyMode === 'blocked'
                        ? 'danger'
                        : gymProfile.safetyMode === 'caution'
                          ? 'warning'
                          : 'accent'
                    }
                    style={{ gap: 10 }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 8,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16 }]}>
                          {gymProfile.safetyMode === 'blocked'
                            ? 'Aktivitas Gym Ditunda'
                            : gymProfile.caseTitle}
                        </Text>
                        {gymProfile.safetyMode !== 'blocked' ? (
                          <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                            {gymProfile.workoutFocus} · {intensityLabel} · {workoutTimeLabel}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ flexShrink: 0 }}>
                        <StatusBadge
                          label={
                            gymProfile.safetyMode === 'blocked'
                              ? 'Ditunda'
                              : gymProfile.safetyMode === 'caution'
                                ? 'Perlu Pengawasan'
                                : activePlanGym
                                  ? 'Terhubung'
                                  : 'Siap'
                          }
                          variant={
                            gymProfile.safetyMode === 'blocked'
                              ? 'urgent'
                              : gymProfile.safetyMode === 'caution'
                                ? 'review'
                                : 'active'
                          }
                        />
                      </View>
                    </View>
                    {gymProfile.safetyMode === 'blocked' ? (
                      <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                        Karena ada indikasi darurat, tunda seluruh aktivitas gym dan segera konsultasikan kondisi Anda ke dokter.
                      </Text>
                    ) : activePlanGym ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                          backgroundColor: tokens.color.surface,
                          borderWidth: 1,
                          borderColor: tokens.color.border,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                        }}
                      >
                        <View style={{ flexShrink: 0 }}>
                          <GymEditorialVisual
                            imageUrl={extractImageUrl(activePlanGym)}
                            variant="thumb"
                            width={44}
                            height={44}
                          />
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              fontFamily: fontFamilies.bodySemiBold,
                              fontSize: 14,
                              color: tokens.color.text,
                            }}
                          >
                            {activePlanGym.name}
                          </Text>
                          <Text numberOfLines={1} style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>
                            {activePlanGym.distanceKm != null
                              ? `${activePlanGym.distanceKm} km · ${activePlanGym.addressText}`
                              : activePlanGym.addressText}
                          </Text>
                        </View>
                      </View>
                    ) : (
                      <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                        {gymProfile.caseSummary}
                      </Text>
                    )}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {gymProfile.safetyMode !== 'blocked' && activePlanGym ? (
                        <SecondaryButton
                          title="Catat Sesi"
                          onPress={() =>
                            navigation.navigate(ROUTES.GymDetail, {
                              gym_id: activePlanGym.id,
                              gym: activePlanGym,
                              recommendedFocus: gymProfile.workoutFocus,
                              planCaseTitle: gymProfile.caseTitle,
                            })
                          }
                          style={{ flex: 1, width: undefined, minHeight: 44, paddingHorizontal: 10 }}
                        />
                      ) : null}
                      <SecondaryButton
                        title={
                          activePlanGym && gymProfile.safetyMode !== 'blocked'
                            ? 'Atur Gym'
                            : 'Lihat Panduan & Gym'
                        }
                        onPress={() => setActiveTab('gym')}
                        style={{ flex: 1, width: undefined, minHeight: 44, paddingHorizontal: 10 }}
                      />
                    </View>
                  </Card>
                ) : null}
              </>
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
                  {planFoods.length > 0 ? (
                    <View style={{ gap: 8, marginTop: 4 }}>
                      <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 15, color: tokens.color.text }}>
                        Saran Produk & Makanan Mitra
                      </Text>
                      {planFoods.slice(0, 4).map((food, idx) => {
                        const foodName = food?.name || 'Produk Gizi';
                        const matchedAllergies = findMatchedAllergies(foodName, userAllergies);
                        const kcal = food?.calories_kcal ?? food?.caloriesKcal;
                        const prot = food?.protein_g ?? food?.proteinG;
                        return (
                          <View
                            key={food?.id || `pf-${idx}`}
                            style={{
                              borderWidth: 1,
                              borderColor: matchedAllergies.length ? tokens.color.danger : tokens.color.border,
                              borderRadius: tokens.radius.sm,
                              backgroundColor: tokens.color.background,
                              padding: 10,
                              gap: 6,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                              <NutritionCategoryVisual
                                name={foodName}
                                category={food?.category || ''}
                                imageUrl={extractImageUrl(food)}
                                size={42}
                              />
                              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                <Text style={[styles.body, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold }]}>
                                  {foodName}
                                </Text>
                                <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                                  {[
                                    kcal != null ? `${kcal} kkal` : null,
                                    prot != null ? `Protein ${prot} g` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || 'Info gizi per 100 g'}
                                </Text>
                              </View>
                            </View>
                            {matchedAllergies.length > 0 ? (
                              <Text style={[styles.error, { marginTop: 0 }]}>
                                Peringatan alergi profil: mengandung {matchedAllergies.join(', ')}.
                              </Text>
                            ) : null}
                          </View>
                        );
                      })}
                      <ProviderAttribution>Sumber: AmbatuNourish</ProviderAttribution>
                    </View>
                  ) : null}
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
              </>
            )}

            {activeTab === 'gym' && gymProfile && (
              <>
                {gymProfile.safetyMode === 'blocked' ? (
                  <Card tone="danger" style={{ gap: 12 }}>
                    <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                      Aktivitas Gym Ditunda Sementara
                    </Text>
                    <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                      Rencana Anda memiliki status darurat. Jangan melakukan latihan di gym sebelum mendapatkan evaluasi medis dari dokter.
                    </Text>
                    <PrimaryButton
                      title="Konsultasi Dokter Sekarang"
                      onPress={() => navigation.navigate(ROUTES.Professionals, { specialty: 'doctor' })}
                    />
                  </Card>
                ) : (
                  <>
                    {gymProfile.safetyMode === 'caution' ? (
                      <SafetyNotice
                        level="review_recommended"
                        title="Penyesuaian Gym untuk Kondisi Anda"
                        message={`Latihan beban berat dan benturan tinggi ditunda sementara untuk kasus "${gymProfile.caseSubject}". Gunakan daftar fasilitas ramah pemulihan di bawah sebagai referensi dan konsultasikan ke dokter sebelum memulai sesi.`}
                      />
                    ) : null}

                    <Card style={{ gap: 12 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 8,
                        }}
                      >
                        <Text style={[styles.cardTitle, { marginTop: 0, flex: 1, minWidth: 0 }]}>
                          {gymProfile.caseTitle}
                        </Text>
                        <View style={{ flexShrink: 0 }}>
                          <StatusBadge
                            label={gymProfile.hasSpecificCase ? 'Sesuai Kasus' : 'Sesuai Rencana'}
                            variant={gymProfile.safetyMode === 'caution' ? 'review' : 'active'}
                          />
                        </View>
                      </View>
                      <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                        {gymProfile.caseSummary}
                      </Text>

                      {/* Target Latihan Rencana — 2 kolom proporsional */}
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View
                          style={{
                            flex: 1,
                            minWidth: 0,
                            backgroundColor: tokens.color.background,
                            borderWidth: 1,
                            borderColor: tokens.color.border,
                            borderRadius: tokens.radius.sm,
                            padding: 10,
                            gap: 2,
                          }}
                        >
                          <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12, lineHeight: 16 }]}>
                            Fokus & intensitas
                          </Text>
                          <Text
                            style={{
                              fontFamily: fontFamilies.bodySemiBold,
                              fontSize: 14,
                              lineHeight: 20,
                              color: tokens.color.text,
                            }}
                          >
                            {gymProfile.workoutFocus} · {intensityLabel}
                          </Text>
                        </View>
                        <View
                          style={{
                            flex: 1,
                            minWidth: 0,
                            backgroundColor: tokens.color.background,
                            borderWidth: 1,
                            borderColor: tokens.color.border,
                            borderRadius: tokens.radius.sm,
                            padding: 10,
                            gap: 2,
                          }}
                        >
                          <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12, lineHeight: 16 }]}>
                            Waktu latihan
                          </Text>
                          <Text
                            style={{
                              fontFamily: fontFamilies.bodySemiBold,
                              fontSize: 14,
                              lineHeight: 20,
                              color: tokens.color.text,
                            }}
                          >
                            {workoutTimeLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View
                          style={{
                            flex: 1,
                            minWidth: 0,
                            backgroundColor: tokens.color.background,
                            borderWidth: 1,
                            borderColor: tokens.color.border,
                            borderRadius: tokens.radius.sm,
                            padding: 10,
                            gap: 2,
                          }}
                        >
                          <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12, lineHeight: 16 }]}>
                            Preferensi aktivitas
                          </Text>
                          <Text
                            style={{
                              fontFamily: fontFamilies.bodySemiBold,
                              fontSize: 14,
                              lineHeight: 20,
                              color: tokens.color.text,
                            }}
                          >
                            {actLabel}
                          </Text>
                        </View>
                        <View
                          style={{
                            flex: 1,
                            minWidth: 0,
                            backgroundColor: tokens.color.background,
                            borderWidth: 1,
                            borderColor: tokens.color.border,
                            borderRadius: tokens.radius.sm,
                            padding: 10,
                            gap: 2,
                          }}
                        >
                          <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12, lineHeight: 16 }]}>
                            {gymProfile.hasSpecificCase ? 'Kasus / keluhan' : 'Fokus tujuan'}
                          </Text>
                          <Text
                            style={{
                              fontFamily: fontFamilies.bodySemiBold,
                              fontSize: 14,
                              lineHeight: 20,
                              color: tokens.color.text,
                            }}
                          >
                            {gymProfile.hasSpecificCase ? gymProfile.caseSubject : goalLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={{ gap: 6 }}>
                        <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 14, color: tokens.color.text }}>
                          Fasilitas & latihan yang dianjurkan
                        </Text>
                        <View style={{ gap: 4 }}>
                          {gymProfile.recommendedFacilities.map((fac) => (
                            <Text
                              key={fac}
                              style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}
                            >
                              • {fac}
                            </Text>
                          ))}
                        </View>
                      </View>

                      {gymProfile.avoidActivities.length > 0 ? (
                        <View
                          style={{
                            backgroundColor: tokens.color.warningBackground,
                            borderWidth: 1,
                            borderColor: tokens.color.warning,
                            borderRadius: tokens.radius.sm,
                            padding: 10,
                            gap: 4,
                          }}
                        >
                          <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 14, color: tokens.color.text }}>
                            Hindari untuk kondisi ini
                          </Text>
                          {gymProfile.avoidActivities.map((item, idx) => (
                            <Text key={`av-${idx}`} style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                              • {item}
                            </Text>
                          ))}
                        </View>
                      ) : null}

                      {(current.activity?.guidance_notes || []).length > 0 ? (
                        <View style={{ gap: 4 }}>
                          {(current.activity?.guidance_notes || []).map((n, i) => (
                            <Text key={`a${i}`} style={[styles.bodySmall, { marginTop: 0 }]}>
                              • {n}
                            </Text>
                          ))}
                        </View>
                      ) : null}

                      {gymProfile.safetyMode === 'caution' ? (
                        <SecondaryButton
                          title="Konsultasi Dokter Sebelum Latihan"
                          onPress={() => navigation.navigate(ROUTES.Professionals, { specialty: 'doctor' })}
                        />
                      ) : null}
                    </Card>

                    <Card style={{ gap: 12 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 8,
                        }}
                      >
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                            Gym Pendukung Rencana
                          </Text>
                          <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                            Diurutkan untuk fokus {gymProfile.workoutFocus.toLowerCase()}
                            {userLocation ? ' & jarak terdekat' : ''}.
                          </Text>
                        </View>
                        {effectiveCity ? (
                          <View style={{ flexShrink: 0 }}>
                            <StatusBadge label={effectiveCity} variant="info" />
                          </View>
                        ) : null}
                      </View>

                      {gymsLoading && rankedGyms.length === 0 ? (
                        <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                          Mencari gym mitra AmbatuMove yang paling sesuai dengan rencana Anda...
                        </Text>
                      ) : null}

                      {gymsError && rankedGyms.length === 0 ? (
                        <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.warning }]}>
                          {gymsError} Anda tetap dapat mengikuti panduan latihan aman di atas atau membuka Direktori Gym nanti.
                        </Text>
                      ) : null}

                      {rankedGyms.length > 0 ? (
                        <>
                          <GymMapCard
                            embedded
                            compact
                            gyms={rankedGyms.map((g) => ({
                              ...g,
                              address: g.addressText,
                            }))}
                            selectedId={selectedGymId || activePlanGym?.id}
                            userLocation={userLocation}
                            onSelect={(id) => setSelectedGymId(id)}
                          />
                          <View style={{ gap: 10 }}>
                            {rankedGyms.slice(0, 5).map((g) => {
                              const isPinned = activePlanGym?.id === g.id;
                              const isPicked = selectedGymId === g.id;
                              return (
                                <View
                                  key={g.id}
                                  style={{
                                    borderWidth: isPinned || isPicked ? 2 : 1,
                                    borderColor: isPinned
                                      ? tokens.color.primary
                                      : isPicked
                                        ? tokens.color.accent
                                        : tokens.color.border,
                                    borderRadius: tokens.radius.sm,
                                    backgroundColor: tokens.color.background,
                                    padding: 12,
                                    gap: 10,
                                  }}
                                >
                                  <Pressable
                                    accessibilityRole="button"
                                    onPress={() =>
                                      navigation.navigate(ROUTES.GymDetail, {
                                        gym_id: g.id,
                                        gym: g,
                                        recommendedFocus: gymProfile.workoutFocus,
                                        planCaseTitle: gymProfile.caseTitle,
                                      })
                                    }
                                    style={{ gap: 8 }}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                                      <View style={{ flexShrink: 0 }}>
                                        <GymEditorialVisual
                                          imageUrl={extractImageUrl(g)}
                                          variant="thumb"
                                          width={48}
                                          height={48}
                                        />
                                      </View>
                                      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                                        <View
                                          style={{
                                            flexDirection: 'row',
                                            alignItems: 'flex-start',
                                            justifyContent: 'space-between',
                                            gap: 6,
                                          }}
                                        >
                                          <Text
                                            style={[
                                              styles.cardTitle,
                                              { marginTop: 0, fontSize: 15, lineHeight: 20, flex: 1, minWidth: 0 },
                                            ]}
                                          >
                                            {g.name}
                                          </Text>
                                          {isPinned ? (
                                            <View style={{ flexShrink: 0 }}>
                                              <StatusBadge label="Pilihan Rencana" variant="active" />
                                            </View>
                                          ) : null}
                                        </View>
                                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13, lineHeight: 18 }]}>
                                          {g.addressText}
                                        </Text>
                                        {g.distanceKm != null ? (
                                          <Text
                                            style={{
                                              fontFamily: fontFamilies.bodySemiBold,
                                              fontSize: 13,
                                              color: tokens.color.accent,
                                            }}
                                          >
                                            {g.distanceKm} km dari lokasi Anda
                                          </Text>
                                        ) : null}
                                      </View>
                                    </View>
                                    <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                                      {g.matchReason}
                                    </Text>
                                    {g.matchedTags.length > 0 ? (
                                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                        {g.matchedTags.slice(0, 4).map((tag) => (
                                          <StatusBadge key={`${g.id}-${tag}`} label={tag} variant="info" />
                                        ))}
                                      </View>
                                    ) : null}
                                  </Pressable>
                                  <View style={{ flexDirection: 'row', gap: 8 }}>
                                    <SecondaryButton
                                      title={isPinned ? 'Dipilih' : 'Pilih'}
                                      selected={isPinned}
                                      onPress={() => {
                                        setPinnedGymId(g.id);
                                        setSelectedGymId(g.id);
                                        setNotice(`${g.name} dipasang sebagai gym pilihan rencana Anda.`);
                                      }}
                                      style={{
                                        flex: 1,
                                        width: undefined,
                                        minHeight: 44,
                                        paddingHorizontal: 8,
                                      }}
                                    />
                                    <SecondaryButton
                                      title="Catat Sesi"
                                      onPress={() =>
                                        navigation.navigate(ROUTES.GymDetail, {
                                          gym_id: g.id,
                                          gym: g,
                                          recommendedFocus: gymProfile.workoutFocus,
                                          planCaseTitle: gymProfile.caseTitle,
                                        })
                                      }
                                      style={{
                                        flex: 1.2,
                                        width: undefined,
                                        minHeight: 44,
                                        paddingHorizontal: 8,
                                      }}
                                    />
                                    <SecondaryButton
                                      title="Maps"
                                      onPress={() =>
                                        openGymInMaps({
                                          ...g,
                                          address: g.addressText,
                                        })
                                      }
                                      style={{
                                        width: undefined,
                                        minHeight: 44,
                                        paddingHorizontal: 12,
                                      }}
                                    />
                                  </View>
                                </View>
                              );
                            })}
                          </View>
                          <ProviderAttribution>Sumber: AmbatuMove</ProviderAttribution>
                        </>
                      ) : !gymsLoading && !gymsError ? (
                        <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                          Belum ada daftar gym otomatis untuk lokasi ini. Buka Direktori Gym untuk mencari berdasarkan kota, radius GPS, atau peralatan.
                        </Text>
                      ) : null}

                      <PrimaryButton
                        title="Cari Gym untuk Rencana Ini"
                        onPress={() =>
                          navigation.navigate(ROUTES.Gyms, {
                            initialQuery: effectiveCity || undefined,
                            initialEquipment: gymProfile.directoryEquipmentHint || undefined,
                            recommendedReason: `${gymProfile.caseTitle}${gymProfile.hasSpecificCase ? ` (${gymProfile.caseSubject})` : ''}`,
                            userLocation: userLocation || undefined,
                          })
                        }
                      />
                    </Card>
                  </>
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
