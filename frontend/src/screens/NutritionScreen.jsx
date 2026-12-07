import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  Card,
  DarkHeroCard,
  PrimaryButton,
  ProviderAttribution,
  SafetyNotice,
  SecondaryButton,
  ServiceStatusNotice,
  StatusBadge,
  TextField,
  TechnicalLabel,
  formatIndonesianDate,
  uiStyles as styles,
} from '../components/UI';
import { DataState, Page, getError } from './screenHelpers';

function todayJakartaISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function pickNum(...candidates) {
  for (const v of candidates) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

function pct(current, target) {
  if (!target || target <= 0 || current == null) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

export function NutritionScreen({ navigation, route }) {
  const configured = ApiService.nourish?.isConfigured?.() ?? false;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [linked, setLinked] = useState(null);
  const [plan, setPlan] = useState(null);
  const [dailyTargets, setDailyTargets] = useState(null);
  const [dailySummary, setDailySummary] = useState(null);
  const [preference, setPreference] = useState(null);
  const [bookingOffer, setBookingOffer] = useState(null);

  const [editingPref, setEditingPref] = useState(false);
  const [sugarInput, setSugarInput] = useState('');
  const [sodiumInput, setSodiumInput] = useState('');
  const [avoidedInput, setAvoidedInput] = useState('');
  const [prefBusy, setPrefBusy] = useState(false);
  const [prefError, setPrefError] = useState('');
  const [prefNotice, setPrefNotice] = useState('');

  const [nourishEmail, setNourishEmail] = useState('');
  const [nourishPassword, setNourishPassword] = useState('');
  const [nourishAuthBusy, setNourishAuthBusy] = useState(false);
  const [nourishAuthError, setNourishAuthError] = useState('');

  const handleNourishLogin = async () => {
    if (!nourishEmail.trim() || !nourishPassword) {
      setNourishAuthError('Masukkan email dan kata sandi akun AmbatuNourish.');
      return;
    }
    setNourishAuthBusy(true);
    setNourishAuthError('');
    try {
      await ApiService.nourish.login(nourishEmail.trim(), nourishPassword);
      setNourishPassword('');
      await loadAll();
    } catch (e) {
      setNourishAuthError(getError(e));
    } finally {
      setNourishAuthBusy(false);
    }
  };

  const loadAll = async () => {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const today = todayJakartaISO();
      const [linkRes, planRes, targetsRes, summaryRes, prefRes, offerRes] = await Promise.allSettled([
        ApiService.nourish.linkStatus(),
        ApiService.nourish.nutritionPlan(),
        ApiService.nourish.dailyTargets(),
        ApiService.nourish.dailySummary(today, 'Asia/Jakarta'),
        ApiService.nourish.preferences(),
        ApiService.nourish.bookingOffer(),
      ]);

      const allRejected = [linkRes, planRes, targetsRes, summaryRes, prefRes, offerRes].every(
        (r) => r.status === 'rejected',
      );
      if (allRejected) {
        const primaryReason = linkRes.reason || planRes.reason;
        if (primaryReason?.status === 401) {
          setLinked(false);
          setPlan(null);
          setDailyTargets(null);
          setDailySummary(null);
          setPreference(null);
          setBookingOffer(null);
          return;
        }
        setError(getError(primaryReason));
        return;
      }

      if (linkRes.status === 'fulfilled') setLinked(Boolean(linkRes.value?.linked));
      if (planRes.status === 'fulfilled') setPlan(planRes.value || null);
      if (targetsRes.status === 'fulfilled') setDailyTargets(targetsRes.value || null);
      if (summaryRes.status === 'fulfilled') setDailySummary(summaryRes.value || null);
      if (prefRes.status === 'fulfilled') {
        const rawPref = Array.isArray(prefRes.value) ? prefRes.value[0] || null : prefRes.value;
        setPreference(rawPref);
        if (rawPref) {
          setSugarInput(rawPref.sugarLimitG != null ? String(rawPref.sugarLimitG) : '');
          setSodiumInput(rawPref.sodiumLimitMg != null ? String(rawPref.sodiumLimitMg) : '');
          setAvoidedInput(
            Array.isArray(rawPref.avoidedIngredients) ? rawPref.avoidedIngredients.join(', ') : '',
          );
        }
      }
      if (offerRes.status === 'fulfilled') setBookingOffer(offerRes.value || null);
    } catch (e) {
      setError(getError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [configured]);

  const savePreferences = async () => {
    if (!preference?.id) {
      setPrefError('ID preferensi gizi belum tersedia dari server.');
      return;
    }
    setPrefBusy(true);
    setPrefError('');
    setPrefNotice('');
    try {
      const payload = {
        sugarLimitG: sugarInput.trim() ? Number(sugarInput) : null,
        sodiumLimitMg: sodiumInput.trim() ? Number(sodiumInput) : null,
        avoidedIngredients: avoidedInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const updated = await ApiService.nourish.updatePreference(preference.id, payload);
      setPreference(updated);
      setEditingPref(false);
      setPrefNotice('Preferensi gizi berhasil diperbarui.');
    } catch (e) {
      setPrefError(getError(e));
    } finally {
      setPrefBusy(false);
    }
  };

  const planTargets = plan?.targets || {};
  const tEnergy = pickNum(
    dailyTargets?.caloriesKcal,
    dailyTargets?.energyKcal,
    dailyTargets?.calories,
    planTargets?.caloriesKcal,
    planTargets?.daily_calories_kcal,
    planTargets?.calories,
  );
  const tProtein = pickNum(
    dailyTargets?.proteinG,
    dailyTargets?.protein,
    planTargets?.proteinG,
    planTargets?.protein_g,
  );
  const tCarbs = pickNum(
    dailyTargets?.carbsG,
    dailyTargets?.carbohydratesG,
    dailyTargets?.carbs,
    planTargets?.carbsG,
    planTargets?.carbs_g,
  );
  const tFat = pickNum(dailyTargets?.fatG, dailyTargets?.fat, planTargets?.fatG, planTargets?.fat_g);

  const totals = dailySummary?.totals || dailySummary?.consumed || dailySummary || {};
  const cEnergy = pickNum(totals?.caloriesKcal, totals?.energyKcal, totals?.calories, 0);
  const cProtein = pickNum(totals?.proteinG, totals?.protein, 0);
  const cCarbs = pickNum(totals?.carbsG, totals?.carbohydratesG, totals?.carbs, 0);
  const cFat = pickNum(totals?.fatG, totals?.fat, 0);
  const cSugar = pickNum(totals?.sugarG, totals?.sugar);
  const cSodium = pickNum(totals?.sodiumMg, totals?.sodium);
  const incompleteCount = dailySummary?.incompleteCount ?? 0;

  const safetyLevel = String(bookingOffer?.safetyLevel || '').toLowerCase();
  const safetyNotesText = Array.isArray(bookingOffer?.safetyNotes)
    ? bookingOffer.safetyNotes.join(' ')
    : bookingOffer?.safetyNotes || '';
  const showBookingOffer =
    Boolean(bookingOffer?.recommended) ||
    safetyLevel === 'urgent' ||
    safetyLevel === 'review_recommended';

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.Nutrition }}
      eyebrow="AMBATUFIT / NUTRISI / AMBATUNOURISH"
      title="RENCANA GIZI"
      subtitle={
        linked === false
          ? 'Akun AmbatuFit belum tertaut.'
          : 'Progres konsumsi harian, target makronutrien, dan preferensi gizi.'
      }
    >
      {!configured ? (
        <>
          <ServiceStatusNotice provider="AMBATUNOURISH" status="not_configured" />
          <Card compact>
            <TechnicalLabel>KONFIGURASI LAYANAN</TechnicalLabel>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>AmbatuNourish belum terhubung</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Atur EXPO_PUBLIC_NOURISH_API_BASE_URL untuk menghubungkan rencana gizi, progres
              makronutrien harian, dan preferensi gizi dari AmbatuNourish.
            </Text>
          </Card>
        </>
      ) : (
        <>
          <DataState loading={loading} error={error} reload={loadAll} />

          {!loading && !error && (
            <>
              {plan && (
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <StatusBadge label={plan.sourceName || 'Dari AmbatuFit'} variant="info" />
                  <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                    {[
                      plan.version != null ? `v${plan.version}` : null,
                      plan.updatedAt ? formatIndonesianDate(plan.updatedAt) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              )}

              {linked === false && (
                <View
                  style={{
                    backgroundColor: tokens.color.accentBackground,
                    borderWidth: 1,
                    borderColor: tokens.color.accent,
                    borderRadius: tokens.radius.md,
                    padding: 16,
                    gap: 10,
                  }}
                >
                  <Text style={[styles.cardTitle, { marginTop: 0 }]}>Hubungkan akun AmbatuNourish</Text>
                  <Text style={[styles.bodySmall, { color: tokens.color.text, marginTop: 0 }]}>
                    Target dari rencana gizi akan muncul otomatis setelah Anda masuk dengan akun
                    AmbatuNourish (stb.stei.fun).
                  </Text>
                  <TextField
                    label="Email AmbatuNourish"
                    value={nourishEmail}
                    onChangeText={setNourishEmail}
                    placeholder="email@ambatunourish.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <TextField
                    label="Kata sandi AmbatuNourish"
                    value={nourishPassword}
                    onChangeText={setNourishPassword}
                    placeholder="Masukkan kata sandi"
                    secureTextEntry
                  />
                  {nourishAuthError ? <Text style={styles.error}>{nourishAuthError}</Text> : null}
                  <PrimaryButton
                    title="Masuk & Hubungkan Akun"
                    onPress={handleNourishLogin}
                    loading={nourishAuthBusy}
                  />
                  <SecondaryButton title="Muat Ulang Status Tautan" onPress={loadAll} />
                </View>
              )}

              {showBookingOffer && (
                <Card compact style={{ gap: 10 }}>
                  <SafetyNotice
                    level={safetyLevel === 'urgent' ? 'urgent' : 'review_recommended'}
                    title={
                      safetyLevel === 'urgent'
                        ? 'PERHATIAN GIZI / URGENT'
                        : 'PERLU PENINJAUAN AHLI GIZI'
                    }
                    message={
                      safetyNotesText ||
                      'Kondisi gizi Anda disarankan ditinjau bersama dokter atau ahli gizi.'
                    }
                  />
                  {Array.isArray(bookingOffer?.professionals) &&
                    bookingOffer.professionals.length > 0 && (
                      <View style={{ gap: 8 }}>
                        <TechnicalLabel>SARAN TENAGA PROFESIONAL</TechnicalLabel>
                        {bookingOffer.professionals.map((pro, idx) => (
                          <Pressable
                            key={pro.id || idx}
                            accessibilityRole="button"
                            onPress={() =>
                              pro.id
                                ? navigation.navigate(ROUTES.ProfessionalDetail, {
                                    professional_id: pro.id,
                                  })
                                : navigation.navigate(ROUTES.Professionals, {
                                    specialty: 'dietitian',
                                  })
                            }
                            style={{
                              padding: 12,
                              borderRadius: tokens.radius.sm,
                              borderWidth: 1,
                              borderColor: tokens.color.border,
                              backgroundColor: tokens.color.surface,
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16 }]}>
                                {pro.display_name || pro.name || 'Ahli Gizi'}
                              </Text>
                              <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                                {pro.specialty || 'Konsultasi Gizi'}
                              </Text>
                            </View>
                            <Text style={{ fontSize: 18, color: tokens.color.accent }}>›</Text>
                          </Pressable>
                        ))}
                      </View>
                    )}
                </Card>
              )}

              <View
                style={{
                  borderRadius: tokens.radius.md,
                  borderWidth: 1,
                  borderColor: tokens.color.border,
                  backgroundColor: tokens.color.surface,
                  overflow: 'hidden',
                }}
              >
                <DarkHeroCard style={{ borderRadius: 0 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.sectionTitle, { color: tokens.color.textOnDark }]}>
                      Ringkasan hari ini
                    </Text>
                    <StatusBadge
                      label={linked === false ? 'TARGET PRIBADI' : 'RENCANA GIZI'}
                      variant="draft"
                    />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                      <Text
                        style={{
                          fontFamily: fontFamilies.display,
                          fontSize: 38,
                          lineHeight: 40,
                          color: tokens.color.textOnDark,
                        }}
                      >
                        {cEnergy ?? 0}
                      </Text>
                      <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0 }]}>
                        / {tEnergy != null ? `${tEnergy} kkal` : '— kkal'}
                      </Text>
                    </View>
                    <TechnicalLabel dark>Energi</TechnicalLabel>
                  </View>
                  <View
                    style={{
                      height: 6,
                      borderRadius: tokens.radius.pill,
                      backgroundColor: tokens.color.surfaceDarkRaised,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        width: `${pct(cEnergy, tEnergy)}%`,
                        height: '100%',
                        backgroundColor: tokens.color.primary,
                      }}
                    />
                  </View>
                </DarkHeroCard>

                <View style={{ padding: 12, gap: 10 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[
                      { label: 'Protein', cur: cProtein, tgt: tProtein, unit: 'g' },
                      { label: 'Karbohidrat', cur: cCarbs, tgt: tCarbs, unit: 'g' },
                      { label: 'Lemak', cur: cFat, tgt: tFat, unit: 'g' },
                    ].map((m) => (
                      <View
                        key={m.label}
                        style={{
                          flex: 1,
                          backgroundColor: tokens.color.background,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                          gap: 4,
                        }}
                      >
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                          {m.label}
                        </Text>
                        <Text style={[styles.cardTitle, { marginTop: 0 }]}>{m.cur ?? 0}</Text>
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                          / {m.tgt != null ? `${m.tgt} ${m.unit}` : `— ${m.unit}`}
                        </Text>
                        <View
                          style={{
                            height: 4,
                            borderRadius: tokens.radius.pill,
                            backgroundColor: tokens.color.grid,
                            overflow: 'hidden',
                            marginTop: 2,
                          }}
                        >
                          <View
                            style={{
                              width: `${pct(m.cur, m.tgt)}%`,
                              height: '100%',
                              backgroundColor: tokens.color.accent,
                            }}
                          />
                        </View>
                      </View>
                    ))}
                  </View>

                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingTop: 8,
                      borderTopWidth: 1,
                      borderTopColor: tokens.color.grid,
                    }}
                  >
                    <View>
                      <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>Total Gula</Text>
                      <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                        {cSugar != null ? `${cSugar} g` : '—'}
                      </Text>
                    </View>
                    <View>
                      <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>Total Natrium</Text>
                      <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                        {cSodium != null ? `${cSodium} mg` : '—'}
                      </Text>
                    </View>
                  </View>

                  {incompleteCount > 0 && (
                    <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                      {incompleteCount} catatan konsumsi belum lengkap.
                    </Text>
                  )}
                </View>
              </View>

              {plan?.targets ? (
                <Card compact>
                  <Text style={styles.sectionTitle}>Target rencana aktif</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[
                      { label: 'Energi', value: tEnergy != null ? `${tEnergy} kkal` : '—' },
                      { label: 'Protein', value: tProtein != null ? `${tProtein} g` : '—' },
                      { label: 'Karbohidrat', value: tCarbs != null ? `${tCarbs} g` : '—' },
                      { label: 'Lemak', value: tFat != null ? `${tFat} g` : '—' },
                    ].map((cell) => (
                      <View
                        key={cell.label}
                        style={{
                          flexGrow: 1,
                          minWidth: '45%',
                          backgroundColor: tokens.color.background,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                          gap: 2,
                        }}
                      >
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                          {cell.label}
                        </Text>
                        <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16 }]}>
                          {cell.value}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Card>
              ) : (
                <Card compact>
                  <TechnicalLabel>TARGET RENCANA AKTIF</TechnicalLabel>
                  <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                    Belum ada target rencana gizi aktif dari AmbatuNourish.
                  </Text>
                </Card>
              )}

              <Card compact style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.sectionTitle}>Preferensi gizi</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setEditingPref((v) => !v);
                      setPrefError('');
                      setPrefNotice('');
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fontFamilies.bodySemiBold,
                        fontSize: 15,
                        color: tokens.color.accent,
                      }}
                    >
                      {editingPref ? 'Batal' : 'Ubah'}
                    </Text>
                  </Pressable>
                </View>

                {!editingPref ? (
                  <>
                    <TechnicalLabel>BATAS PER PORSI</TechnicalLabel>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: tokens.color.background,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                        }}
                      >
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>Maks. gula</Text>
                        <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                          {preference?.sugarLimitG != null ? `${preference.sugarLimitG} g` : 'Belum diatur'}
                        </Text>
                      </View>
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: tokens.color.background,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                        }}
                      >
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>Maks. natrium</Text>
                        <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                          {preference?.sodiumLimitMg != null ? `${preference.sodiumLimitMg} mg` : 'Belum diatur'}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.bodySmall, { marginTop: 0 }]}>Bahan yang dihindari</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {Array.isArray(preference?.avoidedIngredients) &&
                      preference.avoidedIngredients.length > 0 ? (
                        preference.avoidedIngredients.map((item, idx) => (
                          <StatusBadge key={`av-${idx}`} label={item} variant="info" />
                        ))
                      ) : (
                        <Text style={[styles.bodySmall, { marginTop: 0 }]}>Belum ada bahan dihindari.</Text>
                      )}
                    </View>
                    {prefNotice ? <StatusBadge label={prefNotice} variant="active" /> : null}
                  </>
                ) : (
                  <View style={{ gap: 10 }}>
                    <TextField
                      label="Batas gula per porsi (gram)"
                      value={sugarInput}
                      onChangeText={setSugarInput}
                      keyboardType="numeric"
                      placeholder="Contoh: 10"
                    />
                    <TextField
                      label="Batas natrium per porsi (mg)"
                      value={sodiumInput}
                      onChangeText={setSodiumInput}
                      keyboardType="numeric"
                      placeholder="Contoh: 400"
                    />
                    <TextField
                      label="Bahan yang dihindari (pisahkan dengan koma)"
                      value={avoidedInput}
                      onChangeText={setAvoidedInput}
                      placeholder="Contoh: Kacang, Susu, MSG"
                    />
                    {prefError ? <Text style={styles.error}>{prefError}</Text> : null}
                    <PrimaryButton
                      title="Simpan Preferensi Gizi"
                      onPress={savePreferences}
                      loading={prefBusy}
                    />
                  </View>
                )}
              </Card>

              <ProviderAttribution>Sumber: AmbatuNourish API</ProviderAttribution>
            </>
          )}
        </>
      )}
    </Page>
  );
}

export default NutritionScreen;
