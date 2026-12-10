import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  AccordionSection,
  Card,
  DarkHeroCard,
  NutritionCategoryVisual,
  PrimaryButton,
  ProviderAttribution,
  SecondaryButton,
  ServiceStatusNotice,
  StatusBadge,
  SuccessNotice,
  TextField,
  TechnicalLabel,
  extractImageUrl,
  formatIndonesianDate,
  uiStyles as styles,
} from '../components/UI';
import { DataState, Page, findMatchedAllergies, getError } from './screenHelpers';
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
  summarizeTodayMonitoringMeals,
} from '../services/nutritionHelpers';

const NUTRITION_RECOMMENDATION_PRESETS = [
  { label: 'Semua', query: '' },
  { label: 'Tinggi Protein', query: 'ayam' },
  { label: 'Sarapan & Oat', query: 'oat' },
  { label: 'Buah & Sayur', query: 'sayur' },
  { label: 'Camilan Ringan', query: 'bar' },
];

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
  const [usingIntegrationMode, setUsingIntegrationMode] = useState(false);
  const [userAllergies, setUserAllergies] = useState([]);

  // Rekomendasi Produk & Merek (AmbatuNourish)
  const [productQuery, setProductQuery] = useState('');
  const [activeRecPreset, setActiveRecPreset] = useState('Semua');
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

  const loadIntegrationProducts = async (query = '') => {
    if (!ApiService.integration?.nutritionFoods) return;
    setProductsLoading(true);
    setProductsError('');
    try {
      const res = await ApiService.integration.nutritionFoods(query.trim() || undefined);
      const list = Array.isArray(res?.items) ? res.items.slice(0, 8) : [];
      setRecommendations(
        list.map((item) => ({
          product: {
            id: item.id,
            name: item.name,
            serving: '100 g',
            nutrients: {
              caloriesKcal: item.calories_kcal ?? null,
              proteinG: item.protein_g ?? null,
              carbsG: item.carbs_g ?? null,
              fatG: item.fat_g ?? null,
            },
          },
          assessment: null,
        })),
      );
      if (list.length === 0 && res?.provider_status === 'unavailable') {
        setProductsError('Layanan katalog AmbatuNourish sedang tidak dapat dijangkau sementara.');
      }
    } catch (e) {
      setRecommendations([]);
      setProductsError(getError(e));
    } finally {
      setProductsLoading(false);
    }
  };

  const loadFromAmbatuFitFallback = async (query = '') => {
    setUsingIntegrationMode(true);
    setLinked(false);
    try {
      const [plansSettled, monSettled] = await Promise.allSettled([
        ApiService.plans?.list?.() || Promise.resolve(null),
        ApiService.monitoring?.list?.(30, 0) || Promise.resolve(null),
      ]);

      const plansRes = plansSettled.status === 'fulfilled' ? plansSettled.value : null;
      const plansList = Array.isArray(plansRes?.items) ? plansRes.items : [];
      const activePlan =
        plansList.find((p) => p?.status === 'active') || plansList[0] || null;
      const t = activePlan?.nutrition?.targets || null;
      if (activePlan) {
        const kcal = pickNum(t?.daily_calories_kcal, t?.calories_kcal, t?.caloriesKcal, t?.calories);
        const prot = pickNum(t?.protein_g, t?.proteinG, t?.protein);
        const carb = pickNum(t?.carbs_g, t?.carbsG, t?.carbohydrates_g, t?.carbohydratesG, t?.carbs);
        const fat = pickNum(t?.fat_g, t?.fatG, t?.fat);
        const sugarLim = pickNum(t?.sugar_limit_g, t?.max_sugar_g, t?.sugarLimitG);
        const sodiumLim = pickNum(t?.sodium_limit_mg, t?.max_sodium_mg, t?.sodiumLimitMg);
        setPlan({
          sourceName: 'Rencana Gizi AmbatuFit',
          version: activePlan.version || 1,
          updatedAt: activePlan.updated_at || null,
          targets: t
            ? {
                caloriesKcal: kcal,
                proteinG: prot,
                carbsG: carb,
                fatG: fat,
              }
            : {},
        });
        setDailyTargets({
          source: 'NUTRITION_PLAN',
          caloriesKcal: kcal ?? 2000,
          proteinG: prot ?? 60,
          carbsG: carb ?? 275,
          fatG: fat ?? 65,
          sugarLimitG: sugarLim ?? 50,
          sodiumLimitMg: sodiumLim ?? 2000,
        });
      } else {
        setDailyTargets({
          source: 'DEFAULT',
          caloriesKcal: 2000,
          proteinG: 60,
          carbsG: 275,
          fatG: 65,
          sugarLimitG: 50,
          sodiumLimitMg: 2000,
        });
      }

      const monRes = monSettled.status === 'fulfilled' ? monSettled.value : null;
      const monItems = Array.isArray(monRes?.items) ? monRes.items : Array.isArray(monRes) ? monRes : [];
      const localSummary = summarizeTodayMonitoringMeals(monItems);
      if (localSummary) {
        setDailySummary(localSummary);
      }
    } catch {
      // Keep graceful default targets if no plan exists yet
      setDailyTargets((prev) =>
        prev || {
          source: 'DEFAULT',
          caloriesKcal: 2000,
          proteinG: 60,
          carbsG: 275,
          fatG: 65,
          sugarLimitG: 50,
          sodiumLimitMg: 2000,
        },
      );
    }
    await loadIntegrationProducts(query);
  };

  const loadRecommendations = async (query = '') => {
    if (usingIntegrationMode || !ApiService.nourish?.products) {
      await loadIntegrationProducts(query);
      return;
    }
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
      if (e?.status === 401 && ApiService.integration?.nutritionFoods) {
        setUsingIntegrationMode(true);
        await loadIntegrationProducts(query);
        return;
      }
      setRecommendations([]);
      setProductsError(getError(e));
    } finally {
      setProductsLoading(false);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    setError('');
    setUsingIntegrationMode(false);
    const hasNourishUserToken =
      typeof ApiService.nourish?.hasToken === 'function' ? ApiService.nourish.hasToken() : true;
    if (!configured || (!hasNourishUserToken && Boolean(ApiService.integration?.nutritionFoods))) {
      try {
        await loadFromAmbatuFitFallback(productQuery);
      } finally {
        setLoading(false);
      }
      return;
    }
    let skipRecs = false;
    try {
      const today = todayJakartaISO();
      const [linkRes, planRes, targetsRes, summaryRes, prefRes] = await Promise.allSettled([
        ApiService.nourish.linkStatus(),
        ApiService.nourish.nutritionPlan(),
        ApiService.nourish.dailyTargets(),
        ApiService.nourish.dailySummary(today, 'Asia/Jakarta'),
        ApiService.nourish.preferences(),
      ]);

      const allRejected = [linkRes, planRes, targetsRes, summaryRes, prefRes].every(
        (r) => r.status === 'rejected',
      );
      if (allRejected) {
        const primaryReason = linkRes.reason || planRes.reason;
        if (primaryReason?.status === 401) {
          skipRecs = true;
          await loadFromAmbatuFitFallback(productQuery);
          return;
        }
        skipRecs = true;
        setError(getError(primaryReason));
        return;
      }

      if (linkRes.status === 'fulfilled') setLinked(Boolean(linkRes.value?.linked));
      const resolvedPlan = planRes.status === 'fulfilled' ? planRes.value || null : null;
      const resolvedTargets = targetsRes.status === 'fulfilled' ? targetsRes.value || null : null;
      const resolvedSummary = summaryRes.status === 'fulfilled' ? summaryRes.value || null : null;

      if (planRes.status === 'fulfilled') setPlan(resolvedPlan);
      if (targetsRes.status === 'fulfilled') setDailyTargets(resolvedTargets);
      if (summaryRes.status === 'fulfilled') setDailySummary(resolvedSummary);

      const hasAnyTarget =
        pickNum(
          resolvedTargets?.caloriesKcal,
          resolvedTargets?.daily_calories_kcal,
          resolvedTargets?.calories_kcal,
          resolvedTargets?.energyKcal,
          resolvedTargets?.calories,
          resolvedPlan?.targets?.caloriesKcal,
          resolvedPlan?.targets?.daily_calories_kcal,
        ) != null;

      if (!hasAnyTarget && ApiService.plans?.list) {
        try {
          const plansRes = await ApiService.plans.list();
          const plansList = Array.isArray(plansRes?.items) ? plansRes.items : [];
          const activePlan = plansList.find((p) => p?.status === 'active') || plansList[0] || null;
          const t = activePlan?.nutrition?.targets || null;
          if (t) {
            setDailyTargets({
              source: 'NUTRITION_PLAN',
              caloriesKcal: pickNum(t.daily_calories_kcal, t.calories_kcal, t.caloriesKcal, t.calories),
              proteinG: pickNum(t.protein_g, t.proteinG, t.protein),
              carbsG: pickNum(t.carbs_g, t.carbsG, t.carbohydrates_g, t.carbs),
              fatG: pickNum(t.fat_g, t.fatG, t.fat),
              sugarLimitG: pickNum(t.sugar_limit_g, t.max_sugar_g, t.sugarLimitG),
              sodiumLimitMg: pickNum(t.sodium_limit_mg, t.max_sodium_mg, t.sodiumLimitMg),
            });
          }
        } catch {
          // Ignore fallback errors
        }
      }

      if (!resolvedSummary && ApiService.monitoring?.list) {
        try {
          const monRes = await ApiService.monitoring.list(30, 0);
          const monItems = Array.isArray(monRes?.items) ? monRes.items : Array.isArray(monRes) ? monRes : [];
          const localSummary = summarizeTodayMonitoringMeals(monItems);
          if (localSummary) setDailySummary(localSummary);
        } catch {
          // Ignore fallback errors
        }
      }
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
    } catch (e) {
      skipRecs = true;
      setError(getError(e));
    } finally {
      setLoading(false);
    }

    if (!skipRecs) {
      await loadRecommendations(productQuery);
    }
  };

  useEffect(() => {
    let alive = true;
    ApiService.profile
      ?.get?.()
      ?.then((prof) => {
        if (alive && Array.isArray(prof?.allergies)) setUserAllergies(prof.allergies);
      })
      ?.catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    loadAll();
  }, [configured]);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsub = navigation.addListener('focus', () => {
      loadAll();
    });
    return unsub;
  }, [navigation, configured]);

  const savePreferences = async () => {
    if (!preference?.id) {
      setPrefError('ID preferensi gizi belum tersedia dari server.');
      return;
    }
    const parsedSugar = sugarInput.trim()
      ? Number(sugarInput.trim().replace(',', '.'))
      : null;
    const parsedSodium = sodiumInput.trim()
      ? Number(sodiumInput.trim().replace(',', '.'))
      : null;
    if (
      (parsedSugar !== null && (!Number.isFinite(parsedSugar) || parsedSugar < 0)) ||
      (parsedSodium !== null && (!Number.isFinite(parsedSodium) || parsedSodium < 0))
    ) {
      setPrefError('Masukkan angka yang valid untuk batas gula dan natrium.');
      return;
    }
    setPrefBusy(true);
    setPrefError('');
    setPrefNotice('');
    try {
      const payload = {
        sugarLimitG: parsedSugar,
        sodiumLimitMg: parsedSodium,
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

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.Nutrition }}
      title="Info & Target Gizi"
      subtitle={
        linked === false && !usingIntegrationMode
          ? 'Hubungkan akun untuk menyelaraskan target gizi.'
          : undefined
      }
    >
      {!configured && !usingIntegrationMode ? (
        <>
          <ServiceStatusNotice provider="AmbatuNourish" status="not_configured" />
          <Card compact>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>AmbatuNourish belum terhubung</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Layanan gizi mitra sedang belum aktif. Target harian dari Rencana Personal tetap bisa dilihat.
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
                  <StatusBadge label="Tersambung ke Rencana Personal" variant="info" />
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
                usingIntegrationMode ? (
                  <AccordionSection
                    title="Hubungkan akun AmbatuNourish"
                    summary="Masuk untuk penilaian kecocokan produk, preferensi, & perbandingan"
                  >
                    <Text style={[styles.bodySmall, { color: tokens.color.text, marginTop: 0 }]}>
                      Saat ini menampilkan target dari Rencana Personal & katalog integrasi. Masuk ke akun AmbatuNourish untuk sinkronisasi penuh.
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
                  </AccordionSection>
                ) : (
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
                )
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
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[
                      { label: 'Protein', cur: consumed.protein, tgt: targets.protein, pct: percents.protein, unit: 'g' },
                      { label: 'Karbohidrat', cur: consumed.carbs, tgt: targets.carbs, pct: percents.carbs, unit: 'g' },
                      { label: 'Lemak', cur: consumed.fat, tgt: targets.fat, pct: percents.fat, unit: 'g' },
                    ].map((m) => (
                      <View
                        key={m.label}
                        style={{
                          flexGrow: 1,
                          flexBasis: '30%',
                          minWidth: 100,
                          backgroundColor: tokens.color.background,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                          gap: 4,
                        }}
                      >
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13, lineHeight: 18 }]}>
                          {m.label}
                        </Text>
                        <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                          {m.cur != null ? m.cur : '—'}
                        </Text>
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13, lineHeight: 18 }]}>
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
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13, lineHeight: 18 }]}>
                          {lim.label}
                        </Text>
                        <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16 }]}>
                          {lim.cur != null
                            ? `${lim.cur} / ${lim.tgt ?? '—'} ${lim.unit}`
                            : usingIntegrationMode && lim.tgt != null
                              ? `Maks. ${lim.tgt} ${lim.unit} / hari`
                              : 'Data belum lengkap'}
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

              {(!usingIntegrationMode || preference) && (
              <Card compact style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.sectionTitle}>Preferensi gizi</Text>
                  {preference?.id ? (
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={8}
                      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}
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
                  ) : null}
                </View>

                {!editingPref ? (
                  <>
                    <TechnicalLabel>Batas per Porsi</TechnicalLabel>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: tokens.color.background,
                          borderRadius: tokens.radius.sm,
                          padding: 10,
                        }}
                      >
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>Maksimal gula</Text>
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
                        <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>Maksimal natrium</Text>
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
                    <SuccessNotice message={prefNotice} onDismiss={() => setPrefNotice('')} />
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
              )}

              {/* Rekomendasi Produk & Merek berbasis AmbatuNourish */}
              <View style={{ gap: 10, marginTop: 4 }} testID="brand-recommendations-section">
                <View style={{ gap: 4 }}>
                  <Text style={styles.sectionTitle}>Rekomendasi Produk & Merek</Text>
                  <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                    {usingIntegrationMode
                      ? 'Referensi produk pangan dari AmbatuNourish untuk rencana makan Anda.'
                      : 'Sesuai sisa target harian & batas gula/natrium Anda.'}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {NUTRITION_RECOMMENDATION_PRESETS.map((preset) => {
                    const selected = activeRecPreset === preset.label;
                    return (
                      <Pressable
                        key={preset.label}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          setActiveRecPreset(preset.label);
                          setProductQuery(preset.query);
                          loadRecommendations(preset.query);
                        }}
                        style={{
                          minHeight: 44,
                          justifyContent: 'center',
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderRadius: tokens.radius.pill,
                          borderWidth: 1,
                          borderColor: selected ? tokens.color.accent : tokens.color.border,
                          backgroundColor: selected
                            ? tokens.color.accentBackground
                            : tokens.color.surface,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: fontFamilies.bodySemiBold,
                            fontSize: 13,
                            color: selected ? tokens.color.accent : tokens.color.text,
                          }}
                        >
                          {selected ? `✓ ${preset.label}` : preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ gap: 8 }}>
                  <TextField
                    label="Cari produk atau merek"
                    value={productQuery}
                    onChangeText={(txt) => {
                      setActiveRecPreset('');
                      setProductQuery(txt);
                    }}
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

                    const facts = product?.nutrients || product?.nutritionFacts || {};
                    const macroCells = [
                      facts.caloriesKcal != null || facts.energyKcal != null || facts.calories != null
                        ? {
                            label: 'Energi',
                            value: `${pickNum(facts.caloriesKcal, facts.energyKcal, facts.calories)} kkal`,
                          }
                        : null,
                      facts.proteinG != null || facts.protein != null
                        ? { label: 'Protein', value: `${pickNum(facts.proteinG, facts.protein)} g` }
                        : null,
                      facts.carbsG != null || facts.carbohydratesG != null || facts.carbs != null
                        ? {
                            label: 'Karbohidrat',
                            value: `${pickNum(facts.carbsG, facts.carbohydratesG, facts.carbs)} g`,
                          }
                        : null,
                      facts.fatG != null || facts.fat != null
                        ? { label: 'Lemak', value: `${pickNum(facts.fatG, facts.fat)} g` }
                        : null,
                    ].filter(Boolean);

                    return (
                      <View
                        key={product.id}
                        style={{
                          backgroundColor: tokens.color.surface,
                          borderRadius: tokens.radius.md,
                          borderWidth: isSelected ? 1.5 : 1,
                          borderColor: isSelected ? tokens.color.accent : tokens.color.border,
                          padding: 14,
                          gap: 10,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                          <NutritionCategoryVisual
                            name={brandTitle}
                            category={product.category}
                            imageUrl={extractImageUrl(product)}
                            size={64}
                          />
                          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                            <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16, lineHeight: 22 }]}>
                              {brandTitle}
                            </Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                              <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13, lineHeight: 18 }]}>
                                {formatServingLabel(product)}
                              </Text>
                              {!usingIntegrationMode || assessment ? (
                                <View
                                  style={{
                                    paddingHorizontal: 10,
                                    paddingVertical: 3,
                                    borderRadius: tokens.radius.pill,
                                    backgroundColor: badge.bg,
                                    borderWidth: badge.border ? 1 : 0,
                                    borderColor: badge.border || 'transparent',
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontFamily: fontFamilies.bodySemiBold,
                                      fontSize: 12,
                                      lineHeight: 16,
                                      color: badge.fg,
                                    }}
                                  >
                                    {badge.label}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </View>
                        </View>

                        <View
                          style={{
                            backgroundColor: tokens.color.background,
                            borderLeftWidth: 3,
                            borderLeftColor: tokens.color.accent,
                            borderRadius: tokens.radius.sm,
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: fontFamilies.bodySemiBold,
                              fontSize: 14,
                              lineHeight: 20,
                              color: tokens.color.text,
                            }}
                          >
                            {contribution}
                          </Text>
                        </View>

                        {usingIntegrationMode && !assessment && macroCells.length > 0 ? (
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {macroCells.map((cell) => (
                              <View
                                key={cell.label}
                                style={{
                                  flexGrow: 1,
                                  minWidth: '45%',
                                  backgroundColor: tokens.color.background,
                                  borderRadius: tokens.radius.sm,
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 6,
                                }}
                              >
                                <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>
                                  {cell.label}
                                </Text>
                                <Text
                                  style={{
                                    fontFamily: fontFamilies.bodySemiBold,
                                    fontSize: 14,
                                    color: tokens.color.text,
                                  }}
                                >
                                  {cell.value}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}

                        {!usingIntegrationMode || assessment ? (
                          <Text style={[styles.bodySmall, { marginTop: 0, lineHeight: 20 }]}>
                            {evidence}
                          </Text>
                        ) : null}

                        {(() => {
                          const matchedAllergies = findMatchedAllergies(
                            `${brandTitle} ${product.ingredients || ''}`,
                            userAllergies,
                          );
                          return matchedAllergies.length > 0 ? (
                            <Text style={[styles.error, { marginTop: 0 }]}>
                              Peringatan alergi profil: mengandung {matchedAllergies.join(', ')}.
                            </Text>
                          ) : null;
                        })()}

                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8,
                            paddingTop: 10,
                            borderTopWidth: 1,
                            borderTopColor: tokens.color.grid,
                          }}
                        >
                          <Pressable
                            accessibilityRole="button"
                            onPress={() =>
                              navigation.navigate(ROUTES.MainTabs, {
                                screen: ROUTES.Progress,
                                params: {
                                  prefillMeal: {
                                    food_id: product.id,
                                    name: brandTitle,
                                    calories_kcal: pickNum(
                                      facts.caloriesKcal,
                                      facts.energyKcal,
                                      facts.calories,
                                    ),
                                    protein_g: pickNum(facts.proteinG, facts.protein_g, facts.protein),
                                    carbs_g: pickNum(facts.carbsG, facts.carbs_g, facts.carbs),
                                    fat_g: pickNum(facts.fatG, facts.fat_g, facts.fat),
                                  },
                                },
                              })
                            }
                            style={{
                              flexGrow: 1,
                              minHeight: 44,
                              justifyContent: 'center',
                              alignItems: 'center',
                              paddingHorizontal: 12,
                              paddingVertical: 8,
                              borderRadius: tokens.radius.sm,
                              backgroundColor: tokens.color.accentBackground,
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: fontFamilies.bodySemiBold,
                                fontSize: 14,
                                color: tokens.color.accent,
                              }}
                            >
                              + Catat Asupan Harian
                            </Text>
                          </Pressable>

                          {!usingIntegrationMode ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Bandingkan ${brandTitle}`}
                              onPress={() => toggleCompareProduct(product.id)}
                              style={{
                                minHeight: 44,
                                justifyContent: 'center',
                                paddingHorizontal: 14,
                                paddingVertical: 8,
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
                                  fontFamily: fontFamilies.bodySemiBold,
                                  fontSize: 13,
                                  color: isSelected ? tokens.color.accent : tokens.color.text,
                                }}
                              >
                                {isSelected ? '✓ Dipilih' : '+ Bandingkan'}
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    );
                  })
                )}

                {compareError ? <Text style={styles.error}>{compareError}</Text> : null}

                {/* Baris CTA Bandingkan Produk (Maks. 3) & Catat Rencana Makan */}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {!usingIntegrationMode ? (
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
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Catat Asupan di Perkembangan"
                    onPress={() =>
                      navigation.navigate(ROUTES.MainTabs, { screen: ROUTES.Progress })
                    }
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
                      Catat Asupan Harian
                    </Text>
                  </Pressable>
                </View>

                {/* Hasil Perbandingan Produk (ComparisonColumn) */}
                {comparisonColumns.length > 0 && (
                  <Card compact style={{ gap: 10 }} testID="product-comparison-result">
                    <TechnicalLabel>Perbandingan Produk ({comparisonColumns.length})</TechnicalLabel>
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
                                paddingHorizontal: 10,
                                paddingVertical: 4,
                                borderRadius: tokens.radius.pill,
                                backgroundColor: colBadge.bg,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: fontFamilies.bodySemiBold,
                                  fontSize: 13,
                                  color: colBadge.fg,
                                }}
                              >
                                {colBadge.label}
                              </Text>
                            </View>
                          </View>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                            {[
                              ['Energi', energyVal != null ? `${energyVal} kkal` : '—'],
                              ['Protein', proteinVal != null ? `${proteinVal} g` : '—'],
                              ['Gula', sugarVal != null ? `${sugarVal} g` : '—'],
                              ['Natrium', sodiumVal != null ? `${sodiumVal} mg` : '—'],
                            ].map(([lbl, val]) => (
                              <View
                                key={lbl}
                                style={{
                                  flexGrow: 1,
                                  minWidth: '45%',
                                  backgroundColor: tokens.color.surface,
                                  borderWidth: 1,
                                  borderColor: tokens.color.grid,
                                  borderRadius: tokens.radius.sm,
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                }}
                              >
                                <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>{lbl}</Text>
                                <Text style={[styles.body, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold }]}>
                                  {val}
                                </Text>
                              </View>
                            ))}
                          </View>
                          <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                            {extractEvidenceSummary(colAssessment)}
                          </Text>
                        </View>
                      );
                    })}
                  </Card>
                )}
              </View>

              <ProviderAttribution>Sumber: AmbatuNourish</ProviderAttribution>
            </>
          )}
        </>
      )}
    </Page>
  );
}

export default NutritionScreen;
