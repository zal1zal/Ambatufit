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
import {
  clampBarWidth,
  computeDailyAdequacy,
  computeProductContribution,
  extractComparisonColumns,
  extractEvidenceSummary,
  extractProductList,
  formatServingLabel,
  mapSuitabilityBadge,
  mapTargetSourceLabel,
  pickNum,
} from '../services/nutritionHelpers';

function todayJakartaISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

  // Rekomendasi Produk & Merek (AmbatuNourish)
  const [productQuery, setProductQuery] = useState('');
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState('');
  const [recommendations, setRecommendations] = useState([]);

  // Perbandingan Produk (Maks. 3 produk)
  const [selectedCompareIds, setSelectedCompareIds] = useState([]);
  const [compareBusy, setCompareBusy] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [comparisonColumns, setComparisonColumns] = useState([]);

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

  const loadRecommendations = async (query = '') => {
    if (!ApiService.nourish?.products) return;
    setProductsLoading(true);
    setProductsError('');
    try {
      const productRes = await ApiService.nourish.products({
        q: query.trim() || undefined,
        page: 1,
      });
      const list = extractProductList(productRes).slice(0, 6);
      if (list.length === 0) {
        setRecommendations([]);
        return;
      }

      const assessed = await Promise.all(
        list.map(async (product) => {
          if (!ApiService.nourish?.assessProduct) {
            return { product, assessment: null };
          }
          try {
            const assessment = await ApiService.nourish.assessProduct({
              productId: product.id,
            });
            return { product, assessment };
          } catch {
            return { product, assessment: null };
          }
        }),
      );
      setRecommendations(assessed);
    } catch (e) {
      setRecommendations([]);
      setProductsError(getError(e));
    } finally {
      setProductsLoading(false);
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

    await loadRecommendations(productQuery);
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
      await loadRecommendations(productQuery);
    } catch (e) {
      setPrefError(getError(e));
    } finally {
      setPrefBusy(false);
    }
  };

  const toggleCompareProduct = (productId) => {
    setCompareError('');
    setSelectedCompareIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 3) {
        setCompareError('Maksimal 3 produk yang dapat dibandingkan sekaligus.');
        return prev;
      }
      return [...prev, productId];
    });
  };

  const handleCompareProducts = async () => {
    if (selectedCompareIds.length < 2) {
      setCompareError('Pilih minimal 2 produk (maksimal 3) untuk dibandingkan.');
      return;
    }
    if (!ApiService.nourish?.compareProducts) return;
    setCompareBusy(true);
    setCompareError('');
    try {
      const res = await ApiService.nourish.compareProducts({
        productIds: selectedCompareIds,
      });
      setComparisonColumns(extractComparisonColumns(res));
    } catch (e) {
      setCompareError(getError(e));
    } finally {
      setCompareBusy(false);
    }
  };

  const planTargets = plan?.targets || {};
  const adequacy = computeDailyAdequacy(dailySummary, dailyTargets, planTargets, preference);
  const { consumed, targets, percents, incompleteCount, hasIncompleteData } = adequacy;
  const targetSourceBadge = mapTargetSourceLabel(dailyTargets?.source, linked);

  const safetyLevel = String(bookingOffer?.safetyLevel || '').toLowerCase();
  const isUrgent = safetyLevel === 'urgent';
  const safetyNotesText = Array.isArray(bookingOffer?.safetyNotes)
    ? bookingOffer.safetyNotes.join(' ')
    : bookingOffer?.safetyNotes || '';
  const showBookingOffer =
    Boolean(bookingOffer?.recommended) || isUrgent || safetyLevel === 'review_recommended';

  const renderSafetyAndProfessionals = () =>
    showBookingOffer ? (
      <Card compact style={{ gap: 10 }}>
        <SafetyNotice
          level={isUrgent ? 'urgent' : 'review_recommended'}
          title={isUrgent ? 'PERINGATAN / MENDESAK' : 'PERINGATAN / PERLU PENINJAUAN'}
          message={
            safetyNotesText ||
            (isUrgent
              ? 'Segera cari bantuan medis di layanan kesehatan terdekat.'
              : 'Kondisi gizi Anda disarankan ditinjau bersama dokter atau ahli gizi.')
          }
        />
        {Array.isArray(bookingOffer?.professionals) && bookingOffer.professionals.length > 0 && (
          <View style={{ gap: 8 }}>
            <TechnicalLabel>
              {isUrgent ? 'KONSULTASI LANJUTAN' : 'AHLI GIZI YANG DIREKOMENDASIKAN'}
            </TechnicalLabel>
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
    ) : null;

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.Nutrition }}
      eyebrow="AMBATUFIT / NUTRISI / AMBATUNOURISH"
      title="RENCANA GIZI"
      subtitle={
        linked === false
          ? 'Akun AmbatuFit belum tertaut.'
          : 'Progres konsumsi harian, target makronutrien, dan rekomendasi produk.'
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
              makronutrien harian, dan rekomendasi produk dari AmbatuNourish.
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

              {/* Peringatan Urgent SELALU paling atas sebelum rekomendasi/CTA lainnya */}
              {isUrgent && renderSafetyAndProfessionals()}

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
                    AmbatuNourish.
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

              {/* Ringkasan Kecukupan Gizi Harian */}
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
                    <StatusBadge label={targetSourceBadge} variant="draft" />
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
                        {consumed.energy != null ? consumed.energy : '—'}
                      </Text>
                      <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0 }]}>
                        / {targets.energy != null ? `${targets.energy} kkal` : '— kkal'}
                        {percents.energy != null ? ` (${percents.energy}%)` : ''}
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
                        width: `${clampBarWidth(percents.energy)}%`,
                        height: '100%',
                        backgroundColor: tokens.color.primary,
                      }}
                    />
                  </View>
                </DarkHeroCard>

                <View style={{ padding: 12, gap: 10 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[
                      { label: 'Protein', cur: consumed.protein, tgt: targets.protein, pct: percents.protein, unit: 'g' },
                      { label: 'Karbohidrat', cur: consumed.carbs, tgt: targets.carbs, pct: percents.carbs, unit: 'g' },
                      { label: 'Lemak', cur: consumed.fat, tgt: targets.fat, pct: percents.fat, unit: 'g' },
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
                        <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                          {m.cur != null ? m.cur : '—'}
                        </Text>
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                          / {m.tgt != null ? `${m.tgt} ${m.unit}` : `— ${m.unit}`}
                          {m.pct != null ? ` · ${m.pct}%` : ''}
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
                              width: `${clampBarWidth(m.pct)}%`,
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
                      gap: 12,
                      paddingTop: 8,
                      borderTopWidth: 1,
                      borderTopColor: tokens.color.grid,
                    }}
                  >
                    {[
                      { label: 'Batas Gula Harian', cur: consumed.sugar, tgt: targets.sugar, pct: percents.sugar, unit: 'g' },
                      { label: 'Batas Natrium Harian', cur: consumed.sodium, tgt: targets.sodium, pct: percents.sodium, unit: 'mg' },
                    ].map((lim) => (
                      <View key={lim.label} style={{ flex: 1, gap: 4 }}>
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                          {lim.label}
                        </Text>
                        <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16 }]}>
                          {lim.cur != null ? `${lim.cur} / ${lim.tgt ?? '—'} ${lim.unit}` : 'Data belum lengkap'}
                        </Text>
                        <View
                          style={{
                            height: 4,
                            borderRadius: tokens.radius.pill,
                            backgroundColor: tokens.color.grid,
                            overflow: 'hidden',
                          }}
                        >
                          <View
                            style={{
                              width: `${clampBarWidth(lim.pct)}%`,
                              height: '100%',
                              backgroundColor:
                                (lim.pct ?? 0) > 100 ? tokens.color.warning : tokens.color.accent,
                            }}
                          />
                        </View>
                      </View>
                    ))}
                  </View>

                  {hasIncompleteData && (
                    <Text style={[styles.bodySmall, { marginTop: 0 }]} testID="incomplete-data-notice">
                      {incompleteCount > 0
                        ? `Data belum lengkap · ${incompleteCount} catatan tanpa detail gizi.`
                        : 'Data belum lengkap · sebagian nilai gizi hari ini belum tercatat.'}
                    </Text>
                  )}
                </View>
              </View>

              {/* Peringatan Review Recommended di bawah Ringkasan Harian */}
              {!isUrgent && renderSafetyAndProfessionals()}

              {plan?.targets ? (
                <Card compact>
                  <Text style={styles.sectionTitle}>Target rencana aktif</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[
                      { label: 'Energi', value: targets.energy != null ? `${targets.energy} kkal` : '—' },
                      { label: 'Protein', value: targets.protein != null ? `${targets.protein} g` : '—' },
                      { label: 'Karbohidrat', value: targets.carbs != null ? `${targets.carbs} g` : '—' },
                      { label: 'Lemak', value: targets.fat != null ? `${targets.fat} g` : '—' },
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

              {/* Rekomendasi Produk & Merek berbasis AmbatuNourish */}
              <View style={{ gap: 10, marginTop: 4 }} testID="brand-recommendations-section">
                <View style={{ gap: 4 }}>
                  <Text style={styles.sectionTitle}>Rekomendasi Produk & Merek</Text>
                  <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                    Sesuai sisa target harian & batas gula/natrium Anda.
                  </Text>
                </View>

                <View style={{ gap: 8 }}>
                  <TextField
                    label="Cari produk atau merek"
                    value={productQuery}
                    onChangeText={setProductQuery}
                    placeholder="Contoh: Dada ayam, oat, shirataki"
                  />
                  <SecondaryButton
                    title="Cari Rekomendasi Produk"
                    onPress={() => loadRecommendations(productQuery)}
                    loading={productsLoading}
                  />
                </View>

                {productsError ? (
                  <Card compact style={{ gap: 8 }}>
                    <Text style={styles.error}>{productsError}</Text>
                    <SecondaryButton
                      title="Coba Muat Ulang Produk"
                      onPress={() => loadRecommendations(productQuery)}
                    />
                  </Card>
                ) : productsLoading ? (
                  <Card compact>
                    <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                      Memuat rekomendasi produk dan penilaian kecocokan...
                    </Text>
                  </Card>
                ) : recommendations.length === 0 ? (
                  <Card compact>
                    <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16 }]}>
                      Belum ada rekomendasi produk
                    </Text>
                    <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                      Coba kata kunci merek atau bahan lain untuk melihat kecocokan gizi.
                    </Text>
                  </Card>
                ) : (
                  recommendations.map(({ product, assessment }) => {
                    const badge = mapSuitabilityBadge(
                      assessment?.status ||
                        assessment?.label ||
                        assessment?.verdict ||
                        assessment?.suitability,
                    );
                    const contribution = computeProductContribution(product, targets);
                    const evidence = extractEvidenceSummary(assessment);
                    const isSelected = selectedCompareIds.includes(product.id);
                    const brandTitle = product.brand
                      ? `${product.brand} · ${product.name}`
                      : product.name;

                    return (
                      <View
                        key={product.id}
                        style={{
                          backgroundColor: tokens.color.surface,
                          borderRadius: tokens.radius.md,
                          borderWidth: 1,
                          borderColor: isSelected ? tokens.color.accent : tokens.color.border,
                          padding: 14,
                          gap: 8,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 8,
                          }}
                        >
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16 }]}>
                              {brandTitle}
                            </Text>
                            <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                              {formatServingLabel(product)}
                            </Text>
                          </View>
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: tokens.radius.pill,
                              backgroundColor: badge.bg,
                              borderWidth: badge.border ? 1 : 0,
                              borderColor: badge.border || 'transparent',
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: fontFamilies.bodyMedium,
                                fontSize: 12,
                                lineHeight: 16,
                                color: badge.fg,
                              }}
                            >
                              {badge.label}
                            </Text>
                          </View>
                        </View>

                        <View
                          style={{
                            backgroundColor: tokens.color.background,
                            borderRadius: tokens.radius.sm,
                            paddingHorizontal: 8,
                            paddingVertical: 6,
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: fontFamilies.bodyMedium,
                              fontSize: 12,
                              lineHeight: 16,
                              color: tokens.color.text,
                            }}
                          >
                            {contribution}
                          </Text>
                        </View>

                        <Text style={[styles.bodySmall, { marginTop: 0 }]}>{evidence}</Text>

                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8,
                            paddingTop: 2,
                          }}
                        >
                          <Pressable
                            accessibilityRole="button"
                            onPress={() =>
                              navigation.navigate(ROUTES.Progress, {
                                prefillMeal: {
                                  food_id: product.id,
                                  name: brandTitle,
                                },
                              })
                            }
                            style={{ minHeight: 36, justifyContent: 'center' }}
                          >
                            <Text
                              style={{
                                fontFamily: fontFamilies.bodySemiBold,
                                fontSize: 13,
                                color: tokens.color.accent,
                              }}
                            >
                              + Tambah ke Rencana Makan
                            </Text>
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Bandingkan ${brandTitle}`}
                            onPress={() => toggleCompareProduct(product.id)}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: tokens.radius.sm,
                              borderWidth: 1,
                              borderColor: isSelected ? tokens.color.accent : tokens.color.border,
                              backgroundColor: isSelected
                                ? tokens.color.accentBackground
                                : tokens.color.surface,
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: fontFamilies.bodyMedium,
                                fontSize: 12,
                                color: isSelected ? tokens.color.accent : tokens.color.text,
                              }}
                            >
                              {isSelected ? '✓ Dipilih' : '+ Bandingkan'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })
                )}

                {compareError ? <Text style={styles.error}>{compareError}</Text> : null}

                {/* Baris CTA Bandingkan Produk (Maks. 3) & Catat Rencana Makan */}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Bandingkan Produk"
                    disabled={compareBusy}
                    onPress={handleCompareProducts}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: tokens.radius.sm,
                      borderWidth: 1,
                      borderColor: tokens.color.border,
                      backgroundColor: tokens.color.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: 10,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fontFamilies.bodySemiBold,
                        fontSize: 13,
                        color: tokens.color.text,
                        textAlign: 'center',
                      }}
                    >
                      {compareBusy
                        ? 'Membandingkan...'
                        : `Bandingkan (${selectedCompareIds.length}/3)`}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Catat Rencana Makan"
                    onPress={() => navigation.navigate(ROUTES.Progress)}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: tokens.radius.sm,
                      backgroundColor: tokens.color.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: 10,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fontFamilies.bodySemiBold,
                        fontSize: 13,
                        color: tokens.color.textOnPrimary,
                        textAlign: 'center',
                      }}
                    >
                      Catat Rencana Makan
                    </Text>
                  </Pressable>
                </View>

                {/* Hasil Perbandingan Produk (ComparisonColumn) */}
                {comparisonColumns.length > 0 && (
                  <Card compact style={{ gap: 10 }} testID="product-comparison-result">
                    <TechnicalLabel>PERBANDINGAN PRODUK ({comparisonColumns.length})</TechnicalLabel>
                    {comparisonColumns.map((col, idx) => {
                      const colProduct = col.product || {};
                      const colAssessment = col.assessment || col;
                      const colFacts =
                        col.nutrients ||
                        colProduct.nutrients ||
                        colProduct.nutritionFacts ||
                        {};
                      const colBadge = mapSuitabilityBadge(
                        colAssessment?.status ||
                          colAssessment?.label ||
                          colAssessment?.verdict ||
                          col.status,
                      );
                      const colName = colProduct.brand
                        ? `${colProduct.brand} · ${colProduct.name}`
                        : colProduct.name || `Produk ${idx + 1}`;
                      const energyVal = pickNum(
                        colFacts.caloriesKcal,
                        colFacts.energyKcal,
                        colFacts.calories,
                      );
                      const proteinVal = pickNum(colFacts.proteinG, colFacts.protein);
                      const sugarVal = pickNum(colFacts.sugarG, colFacts.sugar);
                      const sodiumVal = pickNum(colFacts.sodiumMg, colFacts.sodium);

                      return (
                        <View
                          key={col.productId || colProduct.id || idx}
                          style={{
                            backgroundColor: tokens.color.background,
                            borderRadius: tokens.radius.sm,
                            padding: 10,
                            gap: 4,
                          }}
                        >
                          <View
                            style={{
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 14, flex: 1 }]}>
                              {colName}
                            </Text>
                            <View
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 2,
                                borderRadius: tokens.radius.pill,
                                backgroundColor: colBadge.bg,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: fontFamilies.bodyMedium,
                                  fontSize: 11,
                                  color: colBadge.fg,
                                }}
                              >
                                {colBadge.label}
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                            {`Energi: ${energyVal != null ? `${energyVal} kkal` : '—'} · Protein: ${proteinVal != null ? `${proteinVal} g` : '—'} · Gula: ${sugarVal != null ? `${sugarVal} g` : '—'} · Natrium: ${sodiumVal != null ? `${sodiumVal} mg` : '—'}`}
                          </Text>
                          <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                            {extractEvidenceSummary(colAssessment)}
                          </Text>
                        </View>
                      );
                    })}
                  </Card>
                )}
              </View>

              <ProviderAttribution>Sumber: AmbatuNourish API</ProviderAttribution>
            </>
          )}
        </>
      )}
    </Page>
  );
}

export default NutritionScreen;
