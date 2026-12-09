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
import IconProgress from '../../assets/icon-progress.svg';
import IconAssessment from '../../assets/icon-assessment.svg';
import IconGuidance from '../../assets/icon-guidance.svg';
import {
  Card,
  DarkHeroCard,
  FormattedText,
  PrimaryButton,
  SafetyNotice,
  SecondaryButton,
  SimpleTable,
  StatusBadge,
  TextField,
  TechnicalLabel,
  formatIndonesianDate,
  uiStyles as styles,
} from '../components/UI';
import { useAuth } from '../state/AuthContext';
import {
  GOAL_LABEL_ID,
  PREF_LABEL_ID,
  PLAN_STATUS_LABEL_ID,
  BPOM_SCAN_PRESETS,
  humanizeSymptomTag,
  toHumanPrefList,
  records,
  getError,
  findMatchedAllergies,
  useRemote,
  guidanceReadiness,
  DataState,
  Page,
} from './screenHelpers';

const TODAY_MODES = [
  {
    key: 'energetic',
    label: '⚡ Bugar & Luang',
    tag: 'mode_bugar_luang',
    advice:
      'Energi optimal — jalankan jadwal penuh dari rencana aktif Anda termasuk sesi olahraga/gym utama sesuai target.',
    fallbackTasks: [
      'Sarapan bergizi seimbang & hidrasi pagi',
      'Sesi olahraga / gym utama (30–45 menit)',
      'Makan siang tinggi protein & sayur',
      'Tidur cukup sesuai jam tidur target',
    ],
  },
  {
    key: 'busy',
    label: '📚 Sibuk Padat',
    tag: 'mode_sibuk_padat',
    advice:
      'Jadwal padat — ganti sesi panjang dengan micro-habit realistis: peregangan 3–5 menit tiap 1 jam duduk, makan siang teratur, dan jalan cepat/latihan ringan 10–15 menit di jam luang.',
    fallbackTasks: [
      'Sarapan praktis bernutrisi sebelum berangkat',
      'Peregangan duduk 3–5 menit di sela kesibukan',
      'Minum air putih minimal 2 liter sepanjang hari',
      'Micro-workout / jalan santai 10–15 menit setelah aktivitas',
    ],
  },
  {
    key: 'tired',
    label: '😴 Lelah / Kurang Tidur',
    tag: 'mode_lelah_pemulihan',
    advice:
      'Fokus pemulihan — tunda latihan intensitas tinggi, pilih peregangan lembut, hindari kafein sore, perbanyak cairan, dan jadwalkan tidur lebih awal malam ini.',
    fallbackTasks: [
      'Minum air hangat & sarapan ringan ramah lambung',
      'Peregangan lembut leher/punggung 5–10 menit',
      'Hindari kafein setelah jam 15.00',
      'Tidur lebih awal & kurangi layar 30 menit sebelum tidur',
    ],
  },
];

const SLEEP_OPTIONS = [
  { key: '<6 jam', label: '< 6 jam', tag: 'kurang_tidur' },
  { key: '6-7 jam', label: '6–7 jam', tag: 'tidur_cukup' },
  { key: '7-8 jam', label: '7–8 jam', tag: 'tidur_ideal' },
  { key: '>8 jam', label: '> 8 jam', tag: 'tidur_panjang' },
];

function computeConsistencyStats(entries) {
  const dayKeys = new Set();
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let last7Count = 0;

  (entries || []).forEach((it) => {
    const dt = new Date(it?.recorded_at);
    if (!Number.isFinite(dt.getTime())) return;
    const key = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
    dayKeys.add(key);
  });

  for (let i = 0; i < 7; i += 1) {
    if (dayKeys.has(todayUtc - i * 86400000)) last7Count += 1;
  }

  let streak = 0;
  let cursor = dayKeys.has(todayUtc) ? todayUtc : todayUtc - 86400000;
  while (dayKeys.has(cursor)) {
    streak += 1;
    cursor -= 86400000;
  }
  return { streak, last7Count, pct: Math.min(100, Math.round((last7Count / 7) * 100)) };
}

export function ProgressScreen({ navigation, route }) {
  const r = useRemote(() => ApiService.monitoring.list(), [], navigation);
  const summaryRemote = useRemote(
    () => (ApiService.progress?.summary ? ApiService.progress.summary() : Promise.resolve(null)),
    [],
    navigation,
  );
  const items = records(r.data);
  const summaryData = summaryRemote.data;
  const consistency = computeConsistencyStats(items);
  const [todayMode, setTodayMode] = useState('energetic'),
    [activeSchedule, setActiveSchedule] = useState([]),
    [doneIndices, setDoneIndices] = useState([]),
    [waterGlasses, setWaterGlasses] = useState(0),
    [sleepChoice, setSleepChoice] = useState(''),
    [trendBusy, setTrendBusy] = useState(false),
    [trendResult, setTrendResult] = useState(null),
    [trendError, setTrendError] = useState(''),
    [note, setNote] = useState(''),
    [tags, setTags] = useState(''),
    [mealName, setMealName] = useState(''),
    [mealPortions, setMealPortions] = useState('1'),
    [mealCalories, setMealCalories] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');

  useEffect(() => {
    const prefill = route?.params?.prefillMeal;
    if (prefill?.name) {
      setMealName(String(prefill.name));
      if (!note.trim()) {
        setNote(`Mencatat konsumsi ${prefill.name}`);
      }
      navigation?.setParams?.({ prefillMeal: undefined });
    }
  }, [route?.params?.prefillMeal]);

  useEffect(() => {
    let alive = true;
    ApiService.plans
      ?.list?.()
      .then((res) => {
        if (!alive) return;
        const list = records(res);
        const preferred = list.find((p) => p.status === 'active') || list[0];
        const sched = preferred?.personalization_basis?.daily_schedule;
        if (Array.isArray(sched) && sched.length) {
          setActiveSchedule(sched);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const currentModeObj = TODAY_MODES.find((m) => m.key === todayMode) || TODAY_MODES[0];
  const todayTasks =
    todayMode === 'energetic' && activeSchedule.length
      ? activeSchedule
          .filter((row) => Array.isArray(row) && row.length >= 2)
          .map((row) => `${row[0]} · ${row[1]}`)
      : currentModeObj.fallbackTasks;

  const toggleTask = (idx) =>
    setDoneIndices((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]));

  const saveChecklistToProgress = async () => {
    const completed = todayTasks.filter((_, idx) => doneIndices.includes(idx));
    const autoNote = `Mode hari ini: ${currentModeObj.label.replace(/^[^\s]+\s/, '')}. Selesai ${completed.length}/${todayTasks.length} kegiatan${completed.length ? `: ${completed.join('; ')}` : ''}.`;
    const autoTags = [
      currentModeObj.tag,
      completed.length === todayTasks.length && todayTasks.length > 0
        ? 'target_harian_tercapai'
        : 'progres_harian',
    ];
    setBusy(true);
    setError('');
    try {
      await ApiService.monitoring.create({
        recorded_at: new Date().toISOString(),
        wellbeing_note: autoNote,
        symptom_tags: autoTags,
      });
      setDoneIndices([]);
      await r.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  const saveWaterAndSleep = async () => {
    if (waterGlasses <= 0 && !sleepChoice) {
      setError('Tambahkan minimal 1 gelas air minum atau pilih durasi tidur terlebih dahulu.');
      return;
    }
    const sleepObj = SLEEP_OPTIONS.find((s) => s.key === sleepChoice);
    const parts = [];
    const autoTags = [];
    if (waterGlasses > 0) {
      parts.push(`Hidrasi hari ini: ${waterGlasses}/8 gelas air putih`);
      autoTags.push(waterGlasses >= 8 ? 'hidrasi_terpenuhi' : 'hidrasi_harian');
    }
    if (sleepObj) {
      parts.push(`Durasi tidur: ${sleepObj.label}`);
      autoTags.push(sleepObj.tag);
    }
    setBusy(true);
    setError('');
    try {
      await ApiService.monitoring.create({
        recorded_at: new Date().toISOString(),
        wellbeing_note: parts.join(' · '),
        symptom_tags: autoTags,
      });
      setWaterGlasses(0);
      setSleepChoice('');
      await Promise.all([r.reload(), summaryRemote.reload()]);
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  const analyzeTrendWithAI = async () => {
    if (!ApiService.guidance?.ask) return;
    setTrendBusy(true);
    setTrendError('');
    try {
      const recentSnippet = items
        .slice(0, 7)
        .map((x) => `${formatIndonesianDate(x.recorded_at)}: ${x.wellbeing_note}`)
        .join(' | ');
      const prompt = recentSnippet
        ? `Analisis tren perkembangan kesehatan saya 7 hari terakhir berikut ini: ${recentSnippet}. Sebutkan apa yang membaik, pola keluhan/kebiasaan yang perlu diperhatikan, dan 2 saran konkret untuk minggu depan.`
        : 'Saya baru mulai mencatat perkembangan harian. Berikan 3 tips konsistensi singkat untuk melacak tidur, hidrasi, dan kebugaran mingguan saya.';
      const res = await ApiService.guidance.ask({ query: prompt });
      setTrendResult(res);
    } catch (e) {
      setTrendError(getError(e));
    } finally {
      setTrendBusy(false);
    }
  };

  const save = async () => {
    if (!note.trim()) {
      setError('Masukkan catatan singkat sebelum menyimpan.');
      return;
    }
    const parsedPortions = mealPortions.trim() ? Number(mealPortions) : 1;
    if (mealName.trim() && (!Number.isFinite(parsedPortions) || parsedPortions <= 0 || parsedPortions > 20)) {
      setError('Jumlah porsi makanan harus berupa angka antara 0.1 hingga 20.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const mealLogs = mealName.trim()
        ? [
            {
              name: mealName.trim(),
              portions: parsedPortions,
              portion_unit: 'porsi',
              ...(mealCalories.trim() && Number.isFinite(Number(mealCalories)) && Number(mealCalories) >= 0
                ? { calories_kcal: Number(mealCalories) }
                : {}),
              provider_id: 'ambatufit_manual',
            },
          ]
        : [];
      await ApiService.monitoring.create({
        recorded_at: new Date().toISOString(),
        wellbeing_note: note.trim(),
        symptom_tags: tags
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        ...(mealLogs.length ? { meal_logs: mealLogs } : {}),
      });
      setNote('');
      setTags('');
      setMealName('');
      setMealPortions('1');
      setMealCalories('');
      await r.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };
  const parsedTagList = tags
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const toggleSymptomTag = (preset) => {
    const exists = parsedTagList.some((x) => x.toLowerCase() === preset.toLowerCase());
    if (exists) {
      const next = parsedTagList.filter((x) => x.toLowerCase() !== preset.toLowerCase());
      setTags(next.join(', '));
    } else {
      setTags([...parsedTagList, preset].join(', '));
      setNote((prev) => (prev.trim() ? `${prev.trim()}, ${preset.toLowerCase()}` : preset));
    }
  };
  const latestSafety = summaryData?.latest_safety_level;
  const safetyBadgeProps =
    latestSafety === 'urgent'
      ? { label: 'Darurat', variant: 'urgent' }
      : latestSafety === 'review_recommended'
        ? { label: 'Perlu Tinjauan', variant: 'warning' }
        : latestSafety === 'none'
          ? { label: 'Aman', variant: 'active' }
          : { label: 'Belum tercatat', variant: 'suggested' };

  return (
    <Page
      navigation={navigation}
      route={{ name: 'Progress' }}
      title="Perkembangan"
    >
      {latestSafety === 'urgent' ? (
        <SafetyNotice
          level="urgent"
          message="Penilaian terakhir Anda menunjukkan indikator bahaya. Prioritaskan bantuan medis."
        />
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: tokens.color.surface,
          borderWidth: 1,
          borderColor: tokens.color.border,
          borderRadius: tokens.radius.md,
          paddingVertical: 10,
          paddingHorizontal: 14,
        }}
      >
        <Text style={[styles.bodySmall, { color: tokens.color.text, marginTop: 0 }]}>
          Status keamanan terakhir
        </Text>
        <StatusBadge label={safetyBadgeProps.label} variant={safetyBadgeProps.variant} />
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[
          {
            icon: IconProgress,
            value: summaryData?.monitoring_count ?? items.length,
            label: 'Catatan',
          },
          {
            icon: IconAssessment,
            value: summaryData?.assessments_count ?? 0,
            label: 'Penilaian',
          },
          {
            icon: IconGuidance,
            value: summaryData?.active_plan_version ? `v${summaryData.active_plan_version}` : '—',
            label: 'Rencana aktif',
          },
        ].map((metric) => {
          const MetricIcon = metric.icon;
          const canRenderMetricIcon = typeof MetricIcon === 'function' || typeof MetricIcon === 'string';
          return (
            <View
              key={metric.label}
              style={{
                flex: 1,
                minWidth: 0,
                backgroundColor: tokens.color.surface,
                borderWidth: 1,
                borderColor: tokens.color.border,
                borderRadius: tokens.radius.md,
                padding: 10,
                gap: 4,
              }}
            >
              {canRenderMetricIcon ? (
                <MetricIcon width={20} height={20} />
              ) : (
                <Text style={{ fontSize: 16, color: tokens.color.text }}>▤</Text>
              )}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{
                  fontFamily: fontFamilies.display,
                  fontSize: 32,
                  lineHeight: 36,
                  color: tokens.color.text,
                }}
              >
                {String(metric.value)}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.bodySmall, { marginTop: 0, fontSize: 13, lineHeight: 18 }]}
              >
                {metric.label}
              </Text>
            </View>
          );
        })}
      </View>

      <Card compact>
        <TechnicalLabel>STREAK & KONSISTENSI MINGGUAN</TechnicalLabel>
        <Text style={[styles.cardTitle, { marginTop: 0 }]}>
          {consistency.streak} hari beruntun · {consistency.last7Count}/7 hari aktif minggu ini
        </Text>
        <View
          style={{
            height: 8,
            borderRadius: tokens.radius.pill,
            backgroundColor: tokens.color.grid,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${consistency.pct}%`,
              height: '100%',
              backgroundColor: tokens.color.accent,
            }}
          />
        </View>
        <Text style={[styles.bodySmall, { marginTop: 0 }]}>
          Konsistensi minggu ini: {consistency.pct}%{' '}
          {consistency.last7Count >= 5
            ? '— luar biasa, pertahankan ritme sehat Anda!'
            : '— catat singkat setiap hari agar AI bisa memantau pola tubuh Anda.'}
        </Text>
      </Card>
      <Card compact>
        <TechnicalLabel>QUICK-TRACKER · HIDRASI & TIDUR HARI INI</TechnicalLabel>
        <Text style={[styles.cardTitle, { marginTop: 0 }]}>
          Air Minum: {waterGlasses} / 8 gelas ({Math.min(100, Math.round((waterGlasses / 8) * 100))}%)
        </Text>
        <View
          style={{
            height: 8,
            borderRadius: tokens.radius.pill,
            backgroundColor: tokens.color.grid,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${Math.min(100, Math.round((waterGlasses / 8) * 100))}%`,
              height: '100%',
              backgroundColor: tokens.color.accent,
            }}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <SecondaryButton
            title="− 1 Gelas"
            onPress={() => setWaterGlasses((g) => Math.max(0, g - 1))}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            title="+ 1 Gelas"
            onPress={() => setWaterGlasses((g) => Math.min(16, g + 1))}
            style={{ flex: 1 }}
          />
        </View>
        <Text style={styles.label}>Durasi tidur semalam</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {SLEEP_OPTIONS.map((opt) => (
            <StatusBadge
              key={opt.key}
              label={sleepChoice === opt.key ? `✓ ${opt.label}` : opt.label}
              variant={sleepChoice === opt.key ? 'tagSelected' : 'tagAvailable'}
              onPress={() => setSleepChoice((cur) => (cur === opt.key ? '' : opt.key))}
            />
          ))}
        </View>
        <SecondaryButton
          title="Simpan Hidrasi & Tidur Hari Ini"
          onPress={saveWaterAndSleep}
        />
      </Card>
      <Card>
        <TechnicalLabel>EVALUASI AI · TREN 7 HARI TERAKHIR</TechnicalLabel>
        <Text style={styles.cardTitle}>Analisis Tren Perkembangan oleh AI</Text>
        <Text style={styles.bodySmall}>
          Dapatkan ringkasan otomatis tentang hal yang membaik, pola keluhan/kebiasaan berulang,
          dan saran konkret untuk minggu depan berdasarkan riwayat catatan Anda.
        </Text>
        <PrimaryButton
          title={trendBusy ? 'Menganalisis tren...' : 'Analisis Tren Perkembangan oleh AI'}
          onPress={analyzeTrendWithAI}
          loading={trendBusy}
        />
        {trendError ? <Text style={styles.error}>{trendError}</Text> : null}
        {trendResult && (
          <View style={{ marginTop: 6, gap: 6 }}>
            <FormattedText text={trendResult.answer || ''} />
            {Array.isArray(trendResult.action_points) && trendResult.action_points.length > 0 && (
              <View style={{ gap: 4 }}>
                <TechnicalLabel>SARAN MINGGU DEPAN</TechnicalLabel>
                {trendResult.action_points.map((pt, i) => (
                  <Text key={i} style={styles.bodySmall}>
                    • {pt}
                  </Text>
                ))}
              </View>
            )}
          </View>
        )}
      </Card>
      <Card dark>
        <Text style={[styles.cardTitle, { color: tokens.color.textOnDark, marginTop: 0 }]}>
          Mode & Kegiatan Hari Ini
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TODAY_MODES.map((m) => {
            const active = todayMode === m.key;
            return (
              <Pressable
                key={m.key}
                onPress={() => {
                  setTodayMode(m.key);
                  setDoneIndices([]);
                }}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: active ? tokens.color.primary : 'rgba(255,255,255,0.25)',
                  backgroundColor: active ? tokens.color.primary : 'rgba(255,255,255,0.08)',
                }}
              >
                <Text
                  style={{
                    fontFamily: fontFamilies.bodySemiBold,
                    fontSize: 14,
                    color: active ? tokens.color.textOnPrimary : tokens.color.textOnDark,
                  }}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
          {currentModeObj.advice}
        </Text>
        <Text style={[styles.bodySmall, { color: tokens.color.primary, fontFamily: fontFamilies.bodySemiBold }]}>
          Daftar Kegiatan ({doneIndices.length}/{todayTasks.length} selesai)
        </Text>
        <View style={{ gap: 8 }}>
          {todayTasks.map((taskLabel, idx) => {
            const checked = doneIndices.includes(idx);
            return (
              <Pressable
                key={`${todayMode}-${idx}`}
                onPress={() => toggleTask(idx)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                style={{
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  borderRadius: tokens.radius.sm,
                  backgroundColor: checked
                    ? 'rgba(255,255,255,0.16)'
                    : 'rgba(255,255,255,0.06)',
                  borderWidth: 1,
                  borderColor: checked ? tokens.color.primary : 'rgba(255,255,255,0.15)',
                }}
              >
                <Text style={{ fontSize: 15, color: tokens.color.primary }}>
                  {checked ? '☑' : '☐'}
                </Text>
                <Text
                  style={[
                    styles.bodySmall,
                    {
                      flex: 1,
                      color: tokens.color.textOnDark,
                      textDecorationLine: checked ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {taskLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <PrimaryButton
          title={`Simpan Progres Hari Ini (${doneIndices.length}/${todayTasks.length})`}
          onPress={saveChecklistToProgress}
          loading={busy}
        />
      </Card>
      <Card>
        <Text style={styles.cardTitle}>Catat Kondisi Hari Ini</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>
          {['Kondisi membaik', 'Tidur nyenyak', 'Nafsu makan baik', 'Masih pusing', 'Masih batuk', 'Masih demam'].map((preset) => {
            const isSelected = parsedTagList.some((x) => x.toLowerCase() === preset.toLowerCase());
            return (
              <StatusBadge
                key={preset}
                label={isSelected ? `${preset} ×` : `+ ${preset}`}
                variant={isSelected ? 'tagSelected' : 'tagAvailable'}
                onPress={() => toggleSymptomTag(preset)}
              />
            );
          })}
        </View>
        <TextField
          label="Catatan kondisi harian"
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="Contoh: Demam sudah turun, tidur cukup, masih sedikit batuk."
        />
        <TextField
          label="Keluhan atau kata kunci (pisahkan dengan koma)"
          value={tags}
          onChangeText={setTags}
          placeholder="Contoh: membaik, batuk ringan"
        />
        <TextField
          label="Catatan konsumsi makanan · opsional"
          value={mealName}
          onChangeText={setMealName}
          placeholder="Contoh: Nasi merah, dada ayam panggang & sayur bayam"
        />
        {mealName.trim() ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <TextField
                label="Jumlah porsi"
                value={mealPortions}
                onChangeText={setMealPortions}
                keyboardType="numeric"
                placeholder="1"
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label="Estimasi kkal · opsional"
                value={mealCalories}
                onChangeText={setMealCalories}
                keyboardType="numeric"
                placeholder="450"
              />
            </View>
          </View>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton title="Simpan catatan" onPress={save} loading={busy} />
      </Card>
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={items.length ? '' : t('empty.monitoring')}
      />
      {!r.loading && !r.error && items.length >= 1 && (
        <Card>
          <Text style={styles.cardTitle}>Riwayat Perkembangan</Text>
          <View style={{ gap: 10 }}>
            {items.slice(0, 10).map((x, idx) => {
              const tagLabels = (x.symptom_tags || []).map(humanizeSymptomTag).filter(Boolean);
              const meals = Array.isArray(x.meal_logs) ? x.meal_logs : [];
              return (
                <View
                  key={x.id || idx}
                  style={{
                    borderWidth: 1,
                    borderColor: tokens.color.border,
                    borderRadius: tokens.radius.sm,
                    backgroundColor: tokens.color.background,
                    padding: 12,
                    gap: 6,
                  }}
                >
                  <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.accent, fontFamily: fontFamilies.bodySemiBold }]}>
                    {formatIndonesianDate(x.recorded_at)}
                  </Text>
                  <Text style={[styles.body, { marginTop: 0 }]}>
                    {x.wellbeing_note || '—'}
                  </Text>
                  {meals.length > 0 ? (
                    <View style={{ gap: 2 }}>
                      {meals.map((m, mi) => (
                        <Text key={mi} style={[styles.bodySmall, { marginTop: 0 }]}>
                          • {m?.name || 'Makanan'} ({m?.portions || 1} {m?.portion_unit || 'porsi'}
                          {m?.calories_kcal != null ? `, ${m.calories_kcal} kkal` : ''})
                        </Text>
                      ))}
                    </View>
                  ) : null}
                  {tagLabels.length > 0 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                      {tagLabels.map((lbl, ti) => (
                        <StatusBadge key={ti} label={lbl} variant="suggested" />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Card>
      )}
    </Page>
  );
}


export default ProgressScreen;
