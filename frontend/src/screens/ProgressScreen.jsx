import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { t } from '../theme/copy';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import IconProgress from '../../assets/icon-progress.svg';
import IconAssessment from '../../assets/icon-assessment.svg';
import IconGuidance from '../../assets/icon-guidance.svg';
import {
  AccordionSection,
  Card,
  EmptyStateIllustration,
  FormattedText,
  PrimaryButton,
  SafetyNotice,
  SecondaryButton,
  StatusBadge,
  SuccessNotice,
  TextField,
  TechnicalLabel,
  formatIndonesianDate,
  uiStyles as styles,
} from '../components/UI';
import {
  humanizeSymptomTag,
  records,
  getError,
  useRemote,
  DataState,
  Page,
} from './screenHelpers';
import { pickNum, summarizeTodayMonitoringMeals } from '../services/nutritionHelpers';

const TODAY_MODES = [
  {
    key: 'energetic',
    label: 'Bugar & Luang',
    tag: 'mode_bugar_luang',
    advice:
      'Energi optimal — jalankan jadwal penuh dari rencana aktif termasuk sesi olahraga utama.',
    fallbackTasks: [
      'Sarapan bergizi seimbang & hidrasi pagi',
      'Sesi olahraga / gym utama (30–45 menit)',
      'Makan siang tinggi protein & sayur',
      'Tidur cukup sesuai jam tidur target',
    ],
  },
  {
    key: 'busy',
    label: 'Sibuk Padat',
    tag: 'mode_sibuk_padat',
    advice:
      'Jadwal padat — ganti sesi panjang dengan kebiasaan singkat: peregangan 3–5 menit, makan teratur, dan jalan santai 10–15 menit.',
    fallbackTasks: [
      'Sarapan praktis bernutrisi sebelum berangkat',
      'Peregangan duduk 3–5 menit di sela kesibukan',
      'Minum air putih minimal 2 liter sepanjang hari',
      'Jalan santai 10–15 menit setelah aktivitas',
    ],
  },
  {
    key: 'tired',
    label: 'Lelah / Pemulihan',
    tag: 'mode_lelah_pemulihan',
    advice:
      'Fokus pemulihan — tunda latihan berat, pilih peregangan lembut, batasi kafein sore, dan tidur lebih awal.',
    fallbackTasks: [
      'Minum air hangat & sarapan ringan ramah lambung',
      'Peregangan lembut leher/punggung 5–10 menit',
      'Hindari kafein setelah jam 15.00',
      'Tidur lebih awal & kurangi layar sebelum tidur',
    ],
  },
];

const SLEEP_OPTIONS = [
  { key: '<6 jam', label: '< 6 jam', tag: 'kurang_tidur' },
  { key: '6-7 jam', label: '6–7 jam', tag: 'tidur_cukup' },
  { key: '7-8 jam', label: '7–8 jam', tag: 'tidur_ideal' },
  { key: '>8 jam', label: '> 8 jam', tag: 'tidur_panjang' },
];

const CONDITION_PRESETS = [
  'Kondisi membaik',
  'Tidur nyenyak',
  'Nafsu makan baik',
  'Masih pusing',
  'Masih batuk',
  'Masih demam',
];

function formatMealPortion(m) {
  const portions = m?.portions ?? 1;
  const unit = String(m?.portion_unit || 'porsi').trim();
  if (!unit || unit.toLowerCase() === 'porsi') {
    return `${portions} porsi`;
  }
  return portions === 1 ? unit : `${portions} × ${unit}`;
}

function parseProgressHistoryItem(entry) {
  const rawNote = String(entry?.wellbeing_note || '').trim();
  const meals = Array.isArray(entry?.meal_logs) ? entry.meal_logs : [];
  const rawTags = Array.isArray(entry?.symptom_tags) ? entry.symptom_tags : [];

  // 0. Sesi Latihan Gym (AmbatuMove)
  if (/^Sesi Latihan Gym\s*\|/i.test(rawNote)) {
    const parts = rawNote
      .split('|')
      .slice(1)
      .map((p) => p.trim())
      .filter(Boolean);
    const fields = {};
    parts.forEach((p) => {
      const idx = p.indexOf(':');
      if (idx !== -1) {
        fields[p.slice(0, idx).trim().toLowerCase()] = p.slice(idx + 1).trim();
      }
    });
    const metrics = [];
    if (fields.fokus) metrics.push({ label: 'Fokus Latihan', value: fields.fokus });
    if (fields.durasi) metrics.push({ label: 'Durasi', value: fields.durasi });
    const hiddenTags = new Set(['latihan_gym']);
    return {
      kind: 'workout',
      badgeLabel: 'Latihan Gym',
      badgeVariant: 'active',
      title: fields.lokasi || 'Sesi Latihan Gym',
      body: fields.catatan || '',
      taskList: [],
      metrics,
      meals,
      tags: rawTags
        .filter((tg) => !hiddenTags.has(String(tg || '').toLowerCase()))
        .map(humanizeSymptomTag)
        .filter(Boolean),
    };
  }

  // 1. Checklist / Mode kegiatan harian
  const checklistMatch = rawNote.match(
    /^Mode hari ini:\s*([^.]+)\.\s*Selesai\s*(\d+)\/(\d+)\s*kegiatan(?::\s*(.+?))?\.?$/i,
  );
  if (checklistMatch) {
    const modeLabel = checklistMatch[1].trim();
    const done = Number(checklistMatch[2]);
    const total = Number(checklistMatch[3]);
    const tasksRaw = checklistMatch[4] ? checklistMatch[4].trim() : '';
    const taskList = tasksRaw
      ? tasksRaw
          .split(';')
          .map((s) => s.trim().replace(/\.$/, ''))
          .filter(Boolean)
      : [];
    const badgeVariant = done >= total && total > 0 ? 'active' : done > 0 ? 'info' : 'suggested';
    const hiddenTags = new Set([
      'mode_bugar_luang',
      'mode_sibuk_padat',
      'mode_lelah_pemulihan',
      'progres_harian',
      'target_harian_tercapai',
    ]);
    return {
      kind: 'checklist',
      badgeLabel: `${done}/${total} selesai`,
      badgeVariant,
      title: `Mode ${modeLabel}`,
      body: done === 0 ? 'Belum ada kegiatan yang ditandai selesai.' : '',
      taskList,
      metrics: [],
      meals,
      tags: rawTags
        .filter((tg) => !hiddenTags.has(String(tg || '').toLowerCase()))
        .map(humanizeSymptomTag)
        .filter(Boolean),
    };
  }

  // 2. Hidrasi & Tidur
  if (/^Hidrasi hari ini:|^Durasi tidur:/i.test(rawNote)) {
    const metrics = rawNote
      .split('·')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const idx = part.indexOf(':');
        if (idx === -1) return { label: 'Catatan', value: part };
        return {
          label: part.slice(0, idx).replace(/ hari ini$/i, '').trim(),
          value: part.slice(idx + 1).trim(),
        };
      });
    const hiddenTags = new Set([
      'hidrasi_harian',
      'hidrasi_terpenuhi',
      'kurang_tidur',
      'tidur_cukup',
      'tidur_ideal',
      'tidur_panjang',
    ]);
    return {
      kind: 'wellness',
      badgeLabel: 'Hidrasi & Tidur',
      badgeVariant: 'info',
      title: '',
      body: '',
      taskList: [],
      metrics,
      meals,
      tags: rawTags
        .filter((tg) => !hiddenTags.has(String(tg || '').toLowerCase()))
        .map(humanizeSymptomTag)
        .filter(Boolean),
    };
  }

  // 3. Konsumsi Makanan
  if (meals.length > 0) {
    const isAutoMealNote = /^(Catatan konsumsi|Mencatat konsumsi)\b/i.test(rawNote);
    return {
      kind: 'meal',
      badgeLabel: 'Konsumsi Makanan',
      badgeVariant: 'info',
      title: '',
      body: isAutoMealNote ? '' : rawNote,
      taskList: [],
      metrics: [],
      meals,
      tags: rawTags.map(humanizeSymptomTag).filter(Boolean),
    };
  }

  // 4. Catatan Kondisi Harian umum
  return {
    kind: 'note',
    badgeLabel: 'Catatan Kondisi',
    badgeVariant: 'suggested',
    title: '',
    body: rawNote || '—',
    taskList: [],
    metrics: [],
    meals: [],
    tags: rawTags.map(humanizeSymptomTag).filter(Boolean),
  };
}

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
    [nutritionBrief, setNutritionBrief] = useState(null),
    [quickFoods, setQuickFoods] = useState([]),
    [quickGyms, setQuickGyms] = useState([]),
    [selectedWorkout, setSelectedWorkout] = useState(null),
    [doneIndices, setDoneIndices] = useState([]),
    [waterGlasses, setWaterGlasses] = useState(0),
    [sleepChoice, setSleepChoice] = useState(''),
    [trendBusy, setTrendBusy] = useState(false),
    [trendResult, setTrendResult] = useState(null),
    [trendError, setTrendError] = useState(''),
    [note, setNote] = useState(''),
    [selectedTags, setSelectedTags] = useState([]),
    [mealName, setMealName] = useState(''),
    [mealSource, setMealSource] = useState(''),
    [mealPortions, setMealPortions] = useState('1'),
    [mealCalories, setMealCalories] = useState(''),
    [mealMacros, setMealMacros] = useState({ protein_g: null, carbs_g: null, fat_g: null }),
    [showAllHistory, setShowAllHistory] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [error, setError] = useState('');

  useEffect(() => {
    const prefill = route?.params?.prefillMeal;
    if (prefill?.name) {
      setMealName(String(prefill.name));
      setMealSource('nourish');
      setMealPortions('1');
      if (prefill.calories_kcal != null && Number.isFinite(Number(prefill.calories_kcal))) {
        setMealCalories(String(prefill.calories_kcal));
      } else {
        setMealCalories('');
      }
      setMealMacros({
        protein_g: prefill.protein_g != null && Number.isFinite(Number(prefill.protein_g)) ? Number(prefill.protein_g) : null,
        carbs_g: prefill.carbs_g != null && Number.isFinite(Number(prefill.carbs_g)) ? Number(prefill.carbs_g) : null,
        fat_g: prefill.fat_g != null && Number.isFinite(Number(prefill.fat_g)) ? Number(prefill.fat_g) : null,
      });
      setNote((prev) => (prev.trim() ? prev : `Mencatat konsumsi ${prefill.name}`));
      navigation?.setParams?.({ prefillMeal: undefined });
    }
  }, [route?.params?.prefillMeal, navigation]);

  useEffect(() => {
    const prefill = route?.params?.prefillWorkout;
    if (prefill?.gymName) {
      setSelectedWorkout({
        gymName: String(prefill.gymName),
        durationMinutes: Number(prefill.durationMinutes) || 45,
        focus: String(prefill.focus || 'Latihan Beban'),
      });
      setNotice('Sesi latihan gym siap disimpan. Tekan Simpan catatan di bawah.');
      navigation?.setParams?.({ prefillWorkout: undefined });
    }
  }, [route?.params?.prefillWorkout, navigation]);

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
        const nt = preferred?.nutrition?.targets;
        if (nt) {
          setNutritionBrief((prev) => ({
            ...prev,
            targetKcal: pickNum(nt.daily_calories_kcal, nt.calories_kcal, nt.caloriesKcal, nt.calories),
            targetProtein: pickNum(nt.protein_g, nt.proteinG, nt.protein),
          }));
        }
      })
      .catch(() => {});

    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (ApiService.nourish?.hasToken?.() && ApiService.nourish?.dailySummary) {
      ApiService.nourish
        .dailySummary(todayIso, 'Asia/Jakarta')
        .then((sum) => {
          if (!alive || !sum) return;
          const totals = sum.totals || sum.consumed || sum;
          const kcal = pickNum(totals?.caloriesKcal, totals?.calories_kcal, totals?.energyKcal, totals?.calories);
          const prot = pickNum(totals?.proteinG, totals?.protein_g, totals?.protein);
          if (kcal != null || prot != null) {
            setNutritionBrief((prev) => ({
              ...prev,
              consumedKcal: kcal,
              consumedProtein: prot,
            }));
          }
        })
        .catch(() => {});
    }

    ApiService.integration
      ?.nutritionFoods?.()
      ?.then((res) => {
        if (!alive) return;
        const list = Array.isArray(res?.items) ? res.items.slice(0, 4) : [];
        setQuickFoods(list);
      })
      ?.catch(() => {});

    const loadQuickGyms = async () => {
      try {
        if (ApiService.move?.gyms) {
          const res = await ApiService.move.gyms({ limit: 4 });
          const list = Array.isArray(res?.data) ? res.data : records(res);
          if (alive && list.length > 0) {
            setQuickGyms(list.filter((g) => g?.name).slice(0, 4));
            return;
          }
        }
      } catch {
        // Fall back to integration endpoint below
      }
      try {
        if (ApiService.integration?.fitnessGyms) {
          const fallback = await ApiService.integration.fitnessGyms();
          const list = Array.isArray(fallback?.items) ? fallback.items : [];
          if (alive && list.length > 0) {
            setQuickGyms(list.filter((g) => g?.name).slice(0, 4));
          }
        }
      } catch {
        // Ignore when both partner endpoints are unavailable
      }
    };
    loadQuickGyms();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsub = navigation.addListener('focus', () => {
      r.reload();
      ApiService.plans
        ?.list?.()
        ?.then((res) => {
          const list = records(res);
          const preferred = list.find((p) => p.status === 'active') || list[0];
          const sched = preferred?.personalization_basis?.daily_schedule;
          if (Array.isArray(sched) && sched.length) setActiveSchedule(sched);
          const nt = preferred?.nutrition?.targets;
          if (nt) {
            setNutritionBrief((prev) => ({
              ...prev,
              targetKcal: pickNum(nt.daily_calories_kcal, nt.calories_kcal, nt.caloriesKcal, nt.calories),
              targetProtein: pickNum(nt.protein_g, nt.proteinG, nt.protein),
            }));
          }
        })
        ?.catch(() => {});
    });
    return unsub;
  }, [navigation]);

  const currentModeObj = TODAY_MODES.find((m) => m.key === todayMode) || TODAY_MODES[0];
  const todayTasks =
    todayMode === 'energetic' && activeSchedule.length
      ? activeSchedule
          .filter((row) => Array.isArray(row) && row.length >= 2)
          .map((row) => `${row[0]} · ${row[1]}`)
      : currentModeObj.fallbackTasks;

  const toggleTask = (idx) =>
    setDoneIndices((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]));

  const toggleSymptomTag = (preset) => {
    const exists = selectedTags.includes(preset);
    if (exists) {
      setSelectedTags((prev) => prev.filter((x) => x !== preset));
    } else {
      setSelectedTags((prev) => [...prev, preset]);
      setNote((prev) => (prev.trim() ? `${prev.trim()}, ${preset.toLowerCase()}` : preset));
    }
  };

  const saveChecklistToProgress = async () => {
    const completed = todayTasks.filter((_, idx) => doneIndices.includes(idx));
    const autoNote = `Mode hari ini: ${currentModeObj.label}. Selesai ${completed.length}/${todayTasks.length} kegiatan${completed.length ? `: ${completed.join('; ')}` : ''}.`;
    const autoTags = [
      currentModeObj.tag,
      completed.length === todayTasks.length && todayTasks.length > 0
        ? 'target_harian_tercapai'
        : 'progres_harian',
    ];
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await ApiService.monitoring.create({
        recorded_at: new Date().toISOString(),
        wellbeing_note: autoNote,
        symptom_tags: autoTags,
      });
      setDoneIndices([]);
      setNotice('Progres kegiatan hari ini berhasil disimpan.');
      await Promise.all([r.reload(), summaryRemote.reload()]);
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
    setNotice('');
    try {
      await ApiService.monitoring.create({
        recorded_at: new Date().toISOString(),
        wellbeing_note: parts.join(' · '),
        symptom_tags: autoTags,
      });
      setWaterGlasses(0);
      setSleepChoice('');
      setNotice('Hidrasi dan durasi tidur hari ini berhasil disimpan.');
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
    if (!note.trim() && !selectedWorkout && !mealName.trim()) {
      setError('Masukkan catatan singkat sebelum menyimpan.');
      return;
    }
    const parsedPortions = mealPortions.trim() ? Number(mealPortions) : 1;
    if (
      mealName.trim() &&
      (!Number.isFinite(parsedPortions) || parsedPortions <= 0 || parsedPortions > 20)
    ) {
      setError('Jumlah porsi makanan harus berupa angka antara 0.1 hingga 20.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const unitCalories =
        mealCalories.trim() && Number.isFinite(Number(mealCalories)) && Number(mealCalories) >= 0
          ? Number(mealCalories)
          : null;
      const computedCalories =
        unitCalories != null
          ? mealSource === 'nourish'
            ? Math.round(unitCalories * parsedPortions)
            : unitCalories
          : null;
      const scaleMacro = (v) =>
        v != null && Number.isFinite(Number(v))
          ? Math.round(Number(v) * parsedPortions * 10) / 10
          : null;
      const computedProtein = scaleMacro(mealMacros.protein_g);
      const computedCarbs = scaleMacro(mealMacros.carbs_g);
      const computedFat = scaleMacro(mealMacros.fat_g);
      const mealLogs = mealName.trim()
        ? [
            {
              name: mealName.trim(),
              portions: parsedPortions,
              portion_unit: 'porsi',
              ...(computedCalories != null ? { calories_kcal: computedCalories } : {}),
              ...(computedProtein != null ? { protein_g: computedProtein } : {}),
              ...(computedCarbs != null ? { carbs_g: computedCarbs } : {}),
              ...(computedFat != null ? { fat_g: computedFat } : {}),
              provider_id: mealSource === 'nourish' ? 'ambatunoutrish' : 'ambatufit_manual',
            },
          ]
        : [];
      const finalNote = selectedWorkout
        ? `Sesi Latihan Gym | Lokasi: ${selectedWorkout.gymName} | Fokus: ${selectedWorkout.focus} | Durasi: ${selectedWorkout.durationMinutes} menit${note.trim() ? ` | Catatan: ${note.trim()}` : ''}`
        : note.trim() || `Mencatat konsumsi ${mealName.trim()}`;
      const finalTags = selectedWorkout
        ? Array.from(new Set([...selectedTags, 'latihan_gym']))
        : selectedTags;
      await ApiService.monitoring.create({
        recorded_at: new Date().toISOString(),
        wellbeing_note: finalNote,
        symptom_tags: finalTags,
        ...(mealLogs.length ? { meal_logs: mealLogs } : {}),
      });
      setNote('');
      setSelectedTags([]);
      setSelectedWorkout(null);
      setMealName('');
      setMealSource('');
      setMealPortions('1');
      setMealCalories('');
      setMealMacros({ protein_g: null, carbs_g: null, fat_g: null });
      setNotice('Catatan perkembangan berhasil disimpan.');
      await Promise.all([r.reload(), summaryRemote.reload()]);
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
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

  const waterPct = Math.min(100, Math.round((waterGlasses / 8) * 100));
  const localTodayMeals = summarizeTodayMonitoringMeals(items);
  const effectiveConsumedKcal =
    nutritionBrief?.consumedKcal ?? localTodayMeals?.totals?.caloriesKcal ?? null;
  const effectiveTargetKcal = nutritionBrief?.targetKcal ?? null;
  const effectiveTargetProtein = nutritionBrief?.targetProtein ?? null;

  return (
    <Page navigation={navigation} route={{ name: 'Progress' }} title="Perkembangan">
      {latestSafety === 'urgent' ? (
        <SafetyNotice
          level="urgent"
          message="Penilaian terakhir Anda menunjukkan indikator bahaya. Prioritaskan bantuan medis."
        />
      ) : null}

      <SuccessNotice message={notice} onDismiss={() => setNotice('')} />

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
            onPress: null,
          },
          {
            icon: IconAssessment,
            value: summaryData?.assessments_count ?? 0,
            label: 'Penilaian ›',
            onPress: () => navigation.navigate(ROUTES.AssessmentHistory),
          },
          {
            icon: IconGuidance,
            value: summaryData?.active_plan_version ? `v${summaryData.active_plan_version}` : '—',
            label: 'Rencana ›',
            onPress: () => navigation.navigate(ROUTES.PersonalizedPlan),
          },
        ].map((metric) => {
          const MetricIcon = metric.icon;
          const canRenderMetricIcon =
            typeof MetricIcon === 'function' || typeof MetricIcon === 'string';
          const tileContent = (
            <View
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
                style={[
                  styles.bodySmall,
                  {
                    marginTop: 0,
                    fontSize: 13,
                    lineHeight: 18,
                    color: metric.onPress ? tokens.color.accent : tokens.color.textMuted,
                    fontFamily: metric.onPress ? fontFamilies.bodySemiBold : fontFamilies.body,
                  },
                ]}
              >
                {metric.label}
              </Text>
            </View>
          );
          if (metric.onPress) {
            return (
              <Pressable
                key={metric.label}
                accessibilityRole="button"
                accessibilityLabel={`Buka ${metric.label.replace(' ›', '')}`}
                onPress={metric.onPress}
                style={{ flex: 1, minWidth: 0 }}
              >
                {tileContent}
              </Pressable>
            );
          }
          return (
            <View key={metric.label} style={{ flex: 1, minWidth: 0 }}>
              {tileContent}
            </View>
          );
        })}
      </View>

      <Card compact>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <TechnicalLabel>Konsistensi Mingguan</TechnicalLabel>
          <Text
            style={{
              fontFamily: fontFamilies.bodySemiBold,
              fontSize: 13,
              color: tokens.color.accent,
            }}
          >
            {consistency.pct}%
          </Text>
        </View>
        <Text style={[styles.cardTitle, { marginTop: 0 }]}>
          {consistency.streak} hari beruntun · {consistency.last7Count}/7 hari aktif
        </Text>
        <View
          style={{
            height: 6,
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
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Catat Kondisi & Makanan Hari Ini</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {CONDITION_PRESETS.map((preset) => {
            const isSelected = selectedTags.includes(preset);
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
          placeholder="Contoh: Badan lebih bugar, tidur cukup, masih sedikit batuk."
        />

        <View
          style={{
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: tokens.color.grid,
            gap: 8,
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
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.label, { marginTop: 0 }]}>
                Konsumsi makanan (AmbatuNourish)
              </Text>
              {effectiveConsumedKcal != null || effectiveTargetKcal != null ? (
                <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>
                  {effectiveConsumedKcal != null
                    ? `Tercatat ${effectiveConsumedKcal} / ${effectiveTargetKcal ?? '—'} kkal`
                    : `Target harian ${effectiveTargetKcal} kkal${effectiveTargetProtein != null ? ` · Protein ${effectiveTargetProtein} g` : ''}`}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate(ROUTES.Nutrition)}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 10,
                borderRadius: tokens.radius.sm,
                backgroundColor: tokens.color.accentBackground,
              }}
            >
              <Text
                style={{
                  fontFamily: fontFamilies.bodySemiBold,
                  fontSize: 13,
                  color: tokens.color.accent,
                }}
              >
                Info Gizi ›
              </Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {quickFoods.map((food) => {
              const isPicked =
                mealSource === 'nourish' && mealName.trim() === String(food.name || '').trim();
              const kcalLabel =
                food.calories_kcal != null ? ` (${food.calories_kcal} kkal)` : '';
              return (
                <StatusBadge
                  key={food.id || food.name}
                  label={isPicked ? `✓ ${food.name}` : `+ ${food.name}${kcalLabel}`}
                  variant={isPicked ? 'tagSelected' : 'tagAvailable'}
                  onPress={() => {
                    if (isPicked) {
                      setMealName('');
                      setMealSource('');
                      setMealCalories('');
                      setMealPortions('1');
                      setMealMacros({ protein_g: null, carbs_g: null, fat_g: null });
                      return;
                    }
                    setMealName(String(food.name || ''));
                    setMealSource('nourish');
                    setMealPortions('1');
                    setMealCalories(
                      food.calories_kcal != null ? String(food.calories_kcal) : '',
                    );
                    setMealMacros({
                      protein_g: food.protein_g != null ? Number(food.protein_g) : null,
                      carbs_g: food.carbs_g != null ? Number(food.carbs_g) : null,
                      fat_g: food.fat_g != null ? Number(food.fat_g) : null,
                    });
                    setNote((prev) =>
                      prev.trim() ? prev : `Mencatat konsumsi ${food.name}`,
                    );
                  }}
                />
              );
            })}
            <StatusBadge
              label={mealSource === 'manual' ? '✓ Catat makanan sendiri' : '+ Catat makanan sendiri'}
              variant={mealSource === 'manual' ? 'tagSelected' : 'tagAvailable'}
              onPress={() => {
                if (mealSource === 'manual') {
                  setMealSource('');
                  setMealName('');
                  setMealCalories('');
                  setMealPortions('1');
                } else {
                  setMealSource('manual');
                  setMealName('');
                  setMealCalories('');
                  setMealPortions('1');
                }
              }}
            />
          </View>

          {mealSource === 'nourish' && mealName.trim() ? (
            <View
              style={{
                backgroundColor: tokens.color.background,
                borderRadius: tokens.radius.sm,
                borderWidth: 1,
                borderColor: tokens.color.border,
                padding: 12,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.body, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold }]}>
                    {mealName}
                  </Text>
                  <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                    Data gizi dari AmbatuNourish
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hapus makanan terpilih"
                  hitSlop={8}
                  onPress={() => {
                    setMealName('');
                    setMealSource('');
                    setMealPortions('1');
                    setMealCalories('');
                  }}
                  style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 8 }}
                >
                  <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 13, color: tokens.color.danger }}>
                    Hapus
                  </Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Jumlah porsi"
                    value={mealPortions}
                    onChangeText={setMealPortions}
                    keyboardType="numeric"
                    placeholder="1"
                  />
                </View>
                <View
                  style={{
                    flex: 1,
                    minHeight: 48,
                    justifyContent: 'center',
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: tokens.radius.sm,
                    borderWidth: 1,
                    borderColor: tokens.color.grid,
                    backgroundColor: tokens.color.surface,
                  }}
                >
                  <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                    Estimasi kalori
                  </Text>
                  <Text
                    style={{
                      fontFamily: fontFamilies.bodySemiBold,
                      fontSize: 15,
                      color: tokens.color.accent,
                    }}
                  >
                    {mealCalories.trim() && Number.isFinite(Number(mealCalories))
                      ? `${Math.round(Number(mealCalories) * (Number(mealPortions) > 0 ? Number(mealPortions) : 1))} kkal`
                      : 'Belum tersedia'}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          {mealSource === 'manual' ? (
            <View
              style={{
                backgroundColor: tokens.color.background,
                borderRadius: tokens.radius.sm,
                borderWidth: 1,
                borderColor: tokens.color.border,
                padding: 12,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.bodySmall, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold, color: tokens.color.text }]}>
                  Input makanan sendiri (opsional)
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Tutup input makanan sendiri"
                  hitSlop={8}
                  onPress={() => {
                    setMealSource('');
                    setMealName('');
                    setMealPortions('1');
                    setMealCalories('');
                  }}
                  style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 8 }}
                >
                  <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 13, color: tokens.color.danger }}>
                    Batal
                  </Text>
                </Pressable>
              </View>
              <TextField
                label="Nama makanan"
                value={mealName}
                onChangeText={setMealName}
                placeholder="Contoh: Nasi merah & dada ayam"
              />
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
            </View>
          ) : null}
        </View>

        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: tokens.color.grid,
            paddingTop: 12,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text style={[styles.label, { marginTop: 0 }]}>Aktivitas Gym (opsional)</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate(ROUTES.Gyms)}
              hitSlop={8}
              style={{ minHeight: 36, justifyContent: 'center' }}
            >
              <Text style={styles.link}>Direktori Gym ›</Text>
            </Pressable>
          </View>
          {quickGyms.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {quickGyms.map((g, gi) => {
                const isPicked = selectedWorkout?.gymName === g.name;
                return (
                  <StatusBadge
                    key={g.id || `qg-${gi}`}
                    label={isPicked ? `✓ ${g.name}` : g.name}
                    variant={isPicked ? 'tagSelected' : 'tagAvailable'}
                    onPress={() => {
                      if (isPicked) {
                        setSelectedWorkout(null);
                      } else {
                        setSelectedWorkout({
                          gymName: g.name,
                          durationMinutes: 45,
                          focus: 'Latihan Beban',
                        });
                      }
                    }}
                  />
                );
              })}
            </View>
          ) : null}

          {selectedWorkout ? (
            <View
              style={{
                backgroundColor: tokens.color.background,
                borderRadius: tokens.radius.sm,
                borderWidth: 1,
                borderColor: tokens.color.border,
                padding: 12,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.body, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold }]}>
                    {selectedWorkout.gymName}
                  </Text>
                  <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                    Sesi latihan dari mitra AmbatuMove
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hapus sesi latihan terpilih"
                  hitSlop={8}
                  onPress={() => setSelectedWorkout(null)}
                  style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 8 }}
                >
                  <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 13, color: tokens.color.danger }}>
                    Hapus
                  </Text>
                </Pressable>
              </View>
              <View style={{ gap: 6 }}>
                <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>Fokus latihan</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {['Kardio', 'Latihan Beban', 'Kelas Grup', 'Peregangan'].map((f) => {
                    const active = selectedWorkout.focus === f;
                    return (
                      <StatusBadge
                        key={f}
                        label={f}
                        variant={active ? 'tagSelected' : 'tagAvailable'}
                        onPress={() => setSelectedWorkout((cur) => (cur ? { ...cur, focus: f } : cur))}
                      />
                    );
                  })}
                </View>
              </View>
              <View style={{ gap: 6 }}>
                <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>Durasi sesi</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {[30, 45, 60, 90].map((m) => {
                    const active = selectedWorkout.durationMinutes === m;
                    return (
                      <StatusBadge
                        key={m}
                        label={`${m} menit`}
                        variant={active ? 'tagSelected' : 'tagAvailable'}
                        onPress={() =>
                          setSelectedWorkout((cur) => (cur ? { ...cur, durationMinutes: m } : cur))
                        }
                      />
                    );
                  })}
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton title="Simpan catatan" onPress={save} loading={busy} />
      </Card>

      <AccordionSection
        title="Hidrasi & Tidur Hari Ini"
        summary={`Air minum ${waterGlasses}/8 gelas${sleepChoice ? ` · Tidur ${sleepChoice}` : ''}`}
      >
        <Text style={[styles.cardTitle, { marginTop: 0, fontSize: 16 }]}>
          Air Minum: {waterGlasses} / 8 gelas ({waterPct}%)
        </Text>
        <View
          style={{
            height: 6,
            borderRadius: tokens.radius.pill,
            backgroundColor: tokens.color.grid,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${waterPct}%`,
              height: '100%',
              backgroundColor: tokens.color.accent,
            }}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <SecondaryButton
            title="− 1 Gelas"
            onPress={() => setWaterGlasses((g) => Math.max(0, g - 1))}
            style={{ flex: 1, width: undefined }}
          />
          <PrimaryButton
            title="+ 1 Gelas"
            onPress={() => setWaterGlasses((g) => Math.min(16, g + 1))}
            style={{ flex: 1, width: undefined }}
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
          title="Simpan Hidrasi & Tidur"
          onPress={saveWaterAndSleep}
          loading={busy}
        />
      </AccordionSection>

      <AccordionSection
        title="Mode & Kegiatan Hari Ini"
        summary={`${currentModeObj.label} · ${doneIndices.length}/${todayTasks.length} kegiatan selesai`}
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TODAY_MODES.map((m) => {
            const active = todayMode === m.key;
            return (
              <StatusBadge
                key={m.key}
                label={active ? `✓ ${m.label}` : m.label}
                variant={active ? 'tagSelected' : 'tagAvailable'}
                onPress={() => {
                  setTodayMode(m.key);
                  setDoneIndices([]);
                }}
              />
            );
          })}
        </View>
        <Text style={[styles.bodySmall, { marginTop: 0 }]}>{currentModeObj.advice}</Text>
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
                    ? tokens.color.accentBackground
                    : tokens.color.background,
                  borderWidth: 1,
                  borderColor: checked ? tokens.color.accent : tokens.color.border,
                }}
              >
                <Text
                  style={{
                    fontFamily: fontFamilies.bodySemiBold,
                    fontSize: 15,
                    color: checked ? tokens.color.accent : tokens.color.textMuted,
                  }}
                >
                  {checked ? '✓' : '○'}
                </Text>
                <Text
                  style={[
                    styles.bodySmall,
                    {
                      flex: 1,
                      marginTop: 0,
                      color: tokens.color.text,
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
          title={`Simpan Progres (${doneIndices.length}/${todayTasks.length})`}
          onPress={saveChecklistToProgress}
          loading={busy}
        />
      </AccordionSection>

      <Card compact>
        <TechnicalLabel>Evaluasi AI</TechnicalLabel>
        <Text style={[styles.cardTitle, { marginTop: 0 }]}>Ringkasan Tren 7 Hari</Text>
        <Text style={[styles.bodySmall, { marginTop: 0 }]}>
          Lihat pola keluhan, kebiasaan yang membaik, dan saran untuk minggu depan.
        </Text>
        <SecondaryButton
          title={trendBusy ? 'Menganalisis tren...' : 'Analisis Tren dengan AI'}
          onPress={analyzeTrendWithAI}
          loading={trendBusy}
        />
        {trendError ? <Text style={styles.error}>{trendError}</Text> : null}
        {trendResult ? (
          <View style={{ marginTop: 6, gap: 6 }}>
            <FormattedText text={trendResult.answer || ''} />
            {Array.isArray(trendResult.action_points) && trendResult.action_points.length > 0 ? (
              <View style={{ gap: 4 }}>
                <TechnicalLabel>Saran Minggu Depan</TechnicalLabel>
                {trendResult.action_points.map((pt, i) => (
                  <Text key={i} style={[styles.bodySmall, { marginTop: 0 }]}>
                    • {pt}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </Card>

      {!r.loading && !r.error && !items.length ? (
        <EmptyStateIllustration kind="history" size={116} />
      ) : null}
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={items.length ? '' : t('empty.monitoring')}
      />
      {!r.loading && !r.error && items.length >= 1 && (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>Riwayat Perkembangan</Text>
            <TechnicalLabel>{items.length} catatan</TechnicalLabel>
          </View>
          <View style={{ gap: 10 }}>
            {(showAllHistory ? items : items.slice(0, 10)).map((x, idx) => {
              const parsed = parseProgressHistoryItem(x);
              return (
                <View
                  key={x.id || idx}
                  style={{
                    borderWidth: 1,
                    borderColor: tokens.color.border,
                    borderLeftWidth: 3,
                    borderLeftColor:
                      parsed.badgeVariant === 'active'
                        ? tokens.color.success
                        : tokens.color.accent,
                    borderRadius: tokens.radius.sm,
                    backgroundColor: tokens.color.surface,
                    padding: 12,
                    gap: 8,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 6,
                    }}
                  >
                    <Text
                      style={[
                        styles.bodySmall,
                        {
                          marginTop: 0,
                          fontSize: 13,
                          color: tokens.color.textMuted,
                          fontFamily: fontFamilies.bodyMedium,
                        },
                      ]}
                    >
                      {formatIndonesianDate(x.recorded_at) || 'Baru saja'}
                    </Text>
                    <StatusBadge label={parsed.badgeLabel} variant={parsed.badgeVariant} />
                  </View>

                  {parsed.title ? (
                    <Text
                      style={[
                        styles.cardTitle,
                        { marginTop: 0, fontSize: 16, lineHeight: 22 },
                      ]}
                    >
                      {parsed.title}
                    </Text>
                  ) : null}

                  {parsed.body ? (
                    <Text style={[styles.body, { marginTop: 0, lineHeight: 22 }]}>
                      {parsed.body}
                    </Text>
                  ) : null}

                  {parsed.taskList.length > 0 ? (
                    <View
                      style={{
                        backgroundColor: tokens.color.background,
                        borderRadius: tokens.radius.sm,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        gap: 6,
                      }}
                    >
                      {parsed.taskList.map((taskText, ti) => (
                        <View
                          key={`t-${ti}`}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'flex-start',
                            gap: 8,
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: fontFamilies.bodySemiBold,
                              fontSize: 13,
                              lineHeight: 20,
                              color: tokens.color.success,
                            }}
                          >
                            ✓
                          </Text>
                          <Text
                            style={[
                              styles.bodySmall,
                              {
                                marginTop: 0,
                                flex: 1,
                                color: tokens.color.text,
                                lineHeight: 20,
                              },
                            ]}
                          >
                            {taskText}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {parsed.metrics.length > 0 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {parsed.metrics.map((met, mi) => (
                        <View
                          key={`met-${mi}`}
                          style={{
                            flexGrow: 1,
                            minWidth: '45%',
                            backgroundColor: tokens.color.background,
                            borderRadius: tokens.radius.sm,
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            gap: 2,
                          }}
                        >
                          <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>
                            {met.label}
                          </Text>
                          <Text
                            style={{
                              fontFamily: fontFamilies.bodySemiBold,
                              fontSize: 15,
                              color: tokens.color.text,
                            }}
                          >
                            {met.value}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {parsed.meals.length > 0 ? (
                    <View style={{ gap: 6 }}>
                      {parsed.meals.map((m, mi) => {
                        const macros = [
                          m?.protein_g != null ? { label: 'Protein', val: `${m.protein_g} g` } : null,
                          m?.carbs_g != null ? { label: 'Karbo', val: `${m.carbs_g} g` } : null,
                          m?.fat_g != null ? { label: 'Lemak', val: `${m.fat_g} g` } : null,
                        ].filter(Boolean);
                        return (
                          <View
                            key={`meal-${mi}`}
                            style={{
                              backgroundColor: tokens.color.background,
                              borderRadius: tokens.radius.sm,
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              gap: 6,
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
                              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                <Text
                                  style={[
                                    styles.cardTitle,
                                    { marginTop: 0, fontSize: 16, lineHeight: 22 },
                                  ]}
                                >
                                  {m?.name || 'Makanan'}
                                </Text>
                                <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 13 }]}>
                                  Porsi: {formatMealPortion(m)}
                                </Text>
                              </View>
                              {m?.calories_kcal != null ? (
                                <View
                                  style={{
                                    backgroundColor: tokens.color.accentBackground,
                                    paddingHorizontal: 10,
                                    paddingVertical: 4,
                                    borderRadius: tokens.radius.pill,
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontFamily: fontFamilies.bodySemiBold,
                                      fontSize: 13,
                                      color: tokens.color.accent,
                                    }}
                                  >
                                    {Math.round(Number(m.calories_kcal))} kkal
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            {macros.length > 0 ? (
                              <View
                                style={{
                                  flexDirection: 'row',
                                  flexWrap: 'wrap',
                                  gap: 6,
                                  paddingTop: 6,
                                  borderTopWidth: 1,
                                  borderTopColor: tokens.color.grid,
                                }}
                              >
                                {macros.map((mc) => (
                                  <View
                                    key={mc.label}
                                    style={{
                                      flexGrow: 1,
                                      minWidth: '28%',
                                      backgroundColor: tokens.color.surface,
                                      borderWidth: 1,
                                      borderColor: tokens.color.grid,
                                      borderRadius: tokens.radius.sm,
                                      paddingHorizontal: 8,
                                      paddingVertical: 5,
                                    }}
                                  >
                                    <Text style={[styles.bodySmall, { marginTop: 0, fontSize: 12 }]}>
                                      {mc.label}
                                    </Text>
                                    <Text
                                      style={{
                                        fontFamily: fontFamilies.bodySemiBold,
                                        fontSize: 13,
                                        color: tokens.color.text,
                                      }}
                                    >
                                      {mc.val}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  {parsed.tags.length > 0 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {parsed.tags.map((lbl, ti) => (
                        <StatusBadge key={ti} label={lbl} variant="suggested" />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
          {items.length > 10 ? (
            <SecondaryButton
              title={showAllHistory ? 'Tampilkan 10 terbaru' : `Lihat semua (${items.length} catatan)`}
              onPress={() => setShowAllHistory((v) => !v)}
            />
          ) : null}
        </Card>
      )}
    </Page>
  );
}

export default ProgressScreen;
