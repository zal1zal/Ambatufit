import { tokens } from '../theme/tokens';

export function pickNum(...candidates) {
  for (const v of candidates) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string') {
      const cleaned = v.trim().replace(',', '.');
      if (cleaned !== '') {
        const parsed = Number(cleaned);
        if (Number.isFinite(parsed)) return parsed;
      }
    }
  }
  return null;
}

export function calcPercent(current, target) {
  if (current == null || target == null || target <= 0) return null;
  return Math.round((current / target) * 100);
}

export function clampBarWidth(percent) {
  if (percent == null || !Number.isFinite(percent)) return 0;
  return Math.max(0, Math.min(100, percent));
}

function unwrapObj(val) {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
  if (val.data && typeof val.data === 'object' && !Array.isArray(val.data)) return val.data;
  return val;
}

export function computeDailyAdequacy(dailySummary, dailyTargets, planTargets = {}, preference = null) {
  const summaryObj = unwrapObj(dailySummary);
  const targetsObj = unwrapObj(dailyTargets);
  const nestedTargetsObj = unwrapObj(targetsObj?.targets);
  const planObj = unwrapObj(planTargets);
  const prefObj = unwrapObj(preference);

  const totals = unwrapObj(summaryObj?.totals || summaryObj?.consumed || summaryObj);
  const summaryTargets = unwrapObj(summaryObj?.targets);

  const prefSugar = pickNum(prefObj?.sugarLimitG, prefObj?.sugar_limit_g);
  const prefSodium = pickNum(prefObj?.sodiumLimitMg, prefObj?.sodium_limit_mg);

  const targets = {
    energy: pickNum(
      targetsObj?.caloriesKcal,
      targetsObj?.daily_calories_kcal,
      targetsObj?.calories_kcal,
      targetsObj?.energyKcal,
      targetsObj?.energy_kcal,
      targetsObj?.calories,
      nestedTargetsObj?.caloriesKcal,
      nestedTargetsObj?.daily_calories_kcal,
      nestedTargetsObj?.calories_kcal,
      summaryTargets?.caloriesKcal,
      summaryTargets?.daily_calories_kcal,
      summaryTargets?.calories_kcal,
      summaryTargets?.energyKcal,
      summaryTargets?.calories,
      planObj?.caloriesKcal,
      planObj?.daily_calories_kcal,
      planObj?.calories_kcal,
      planObj?.energyKcal,
      planObj?.calories,
    ),
    protein: pickNum(
      targetsObj?.proteinG,
      targetsObj?.protein_g,
      targetsObj?.protein,
      nestedTargetsObj?.proteinG,
      nestedTargetsObj?.protein_g,
      summaryTargets?.proteinG,
      summaryTargets?.protein_g,
      planObj?.proteinG,
      planObj?.protein_g,
      planObj?.protein,
    ),
    carbs: pickNum(
      targetsObj?.carbsG,
      targetsObj?.carbs_g,
      targetsObj?.carbohydratesG,
      targetsObj?.carbohydrates_g,
      targetsObj?.carbs,
      nestedTargetsObj?.carbsG,
      nestedTargetsObj?.carbs_g,
      summaryTargets?.carbsG,
      summaryTargets?.carbs_g,
      planObj?.carbsG,
      planObj?.carbs_g,
      planObj?.carbohydratesG,
      planObj?.carbs,
    ),
    fat: pickNum(
      targetsObj?.fatG,
      targetsObj?.fat_g,
      targetsObj?.fat,
      nestedTargetsObj?.fatG,
      nestedTargetsObj?.fat_g,
      summaryTargets?.fatG,
      summaryTargets?.fat_g,
      planObj?.fatG,
      planObj?.fat_g,
      planObj?.fat,
    ),
    sugar: pickNum(
      targetsObj?.sugarLimitG,
      targetsObj?.sugar_limit_g,
      targetsObj?.max_sugar_g,
      targetsObj?.sugarG,
      targetsObj?.sugar_g,
      summaryTargets?.sugarLimitG,
      summaryTargets?.sugar_limit_g,
      planObj?.sugarLimitG,
      planObj?.sugar_limit_g,
      planObj?.max_sugar_g,
      prefSugar != null ? prefSugar * 3 : null,
      50,
    ),
    sodium: pickNum(
      targetsObj?.sodiumLimitMg,
      targetsObj?.sodium_limit_mg,
      targetsObj?.max_sodium_mg,
      targetsObj?.sodiumMg,
      targetsObj?.sodium_mg,
      summaryTargets?.sodiumLimitMg,
      summaryTargets?.sodium_limit_mg,
      planObj?.sodiumLimitMg,
      planObj?.sodium_limit_mg,
      planObj?.max_sodium_mg,
      prefSodium != null ? prefSodium * 4 : null,
      2000,
    ),
  };

  const consumed = {
    energy: pickNum(totals?.caloriesKcal, totals?.calories_kcal, totals?.energyKcal, totals?.energy_kcal, totals?.calories),
    protein: pickNum(totals?.proteinG, totals?.protein_g, totals?.protein),
    carbs: pickNum(totals?.carbsG, totals?.carbs_g, totals?.carbohydratesG, totals?.carbohydrates_g, totals?.carbs),
    fat: pickNum(totals?.fatG, totals?.fat_g, totals?.fat),
    sugar: pickNum(totals?.sugarG, totals?.sugar_g, totals?.sugar),
    sodium: pickNum(totals?.sodiumMg, totals?.sodium_mg, totals?.sodium),
  };

  const percents = {
    energy: calcPercent(consumed.energy, targets.energy),
    protein: calcPercent(consumed.protein, targets.protein),
    carbs: calcPercent(consumed.carbs, targets.carbs),
    fat: calcPercent(consumed.fat, targets.fat),
    sugar: calcPercent(consumed.sugar, targets.sugar),
    sodium: calcPercent(consumed.sodium, targets.sodium),
  };

  const incompleteCount = pickNum(summaryObj?.incompleteCount, summaryObj?.incomplete_count) ?? 0;
  const hasNullNutrient = Object.values(consumed).some((v) => v == null);
  const hasIncompleteData = incompleteCount > 0 || (Boolean(dailySummary) && hasNullNutrient);

  return {
    consumed,
    targets,
    percents,
    incompleteCount,
    hasNullNutrient,
    hasIncompleteData,
  };
}

function localDayKey(dt) {
  if (!dt || !Number.isFinite(dt.getTime())) return '';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function summarizeTodayMonitoringMeals(entries, now = new Date()) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const todayKey = localDayKey(now);
  if (!todayKey) return null;

  let mealCount = 0;
  let incompleteCount = 0;
  let kcalSum = 0;
  let hasKcal = false;
  let proteinSum = 0;
  let hasProtein = false;
  let carbsSum = 0;
  let hasCarbs = false;
  let fatSum = 0;
  let hasFat = false;

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry.recorded_at ? new Date(entry.recorded_at) : null;
    if (!rec || localDayKey(rec) !== todayKey) continue;
    const meals = Array.isArray(entry.meal_logs) ? entry.meal_logs : [];
    for (const meal of meals) {
      if (!meal) continue;
      mealCount += 1;
      if (typeof meal === 'string') {
        incompleteCount += 1;
        continue;
      }
      if (typeof meal !== 'object') continue;
      const kcal = pickNum(meal.calories_kcal, meal.caloriesKcal, meal.calories);
      const prot = pickNum(meal.protein_g, meal.proteinG, meal.protein);
      const carb = pickNum(meal.carbs_g, meal.carbsG, meal.carbs);
      const fat = pickNum(meal.fat_g, meal.fatG, meal.fat);
      if (kcal != null) {
        kcalSum += kcal;
        hasKcal = true;
      } else {
        incompleteCount += 1;
      }
      if (prot != null) {
        proteinSum += prot;
        hasProtein = true;
      }
      if (carb != null) {
        carbsSum += carb;
        hasCarbs = true;
      }
      if (fat != null) {
        fatSum += fat;
        hasFat = true;
      }
    }
  }

  if (mealCount === 0) return null;
  return {
    date: todayKey,
    mealCount,
    incompleteCount,
    totals: {
      caloriesKcal: hasKcal ? Math.round(kcalSum) : null,
      proteinG: hasProtein ? Math.round(proteinSum * 10) / 10 : null,
      carbsG: hasCarbs ? Math.round(carbsSum * 10) / 10 : null,
      fatG: hasFat ? Math.round(fatSum * 10) / 10 : null,
    },
  };
}

export function mapTargetSourceLabel(rawSource, linked) {
  const normalized = String(rawSource || '').trim().toUpperCase();
  if (normalized === 'NUTRITION_PLAN' || normalized === 'AMBATUFIT' || normalized === 'PLAN') {
    return 'Rencana Gizi';
  }
  if (normalized === 'USER' || normalized === 'PERSONAL' || normalized === 'MANUAL') {
    return 'Target Pribadi';
  }
  return linked === false ? 'Target Pribadi' : 'Rencana Gizi';
}

export function mapSuitabilityBadge(rawStatus) {
  const normalized = String(rawStatus || '').trim().toUpperCase();
  if (normalized === 'COCOK' || normalized === 'SUITABLE') {
    return {
      key: 'suitable',
      label: 'Cocok',
      bg: tokens.color.successBackground,
      fg: tokens.color.success,
      border: null,
    };
  }
  if (normalized === 'KURANG_COCOK' || normalized === 'LESS_SUITABLE' || normalized === 'CAUTION') {
    return {
      key: 'caution',
      label: 'Kurang Cocok',
      bg: tokens.color.warningBackground,
      fg: tokens.color.warning,
      border: null,
    };
  }
  return {
    key: 'unknown',
    label: 'Belum Dapat Dinilai',
    bg: tokens.color.background,
    fg: tokens.color.textMuted,
    border: tokens.color.border,
  };
}

export function formatServingLabel(product) {
  if (!product) return '1 porsi';
  if (product.serving && typeof product.serving === 'string') return product.serving;
  if (product.servingSize != null && String(product.servingSize).trim() !== '') {
    const unit = product.servingUnit ? ` ${product.servingUnit}` : '';
    return `${String(product.servingSize).trim()}${unit} / porsi`;
  }
  return '1 porsi';
}

export function computeProductContribution(product, targets = {}) {
  const facts = product?.nutrients || product?.nutritionFacts || {};
  const protein = pickNum(facts?.proteinG, facts?.protein);
  const carbs = pickNum(facts?.carbsG, facts?.carbohydratesG, facts?.carbs);
  const energy = pickNum(facts?.caloriesKcal, facts?.energyKcal, facts?.calories);

  if (protein != null && protein > 0) {
    const p = calcPercent(protein, targets.protein);
    return p != null
      ? `+${protein} g protein · ${p}% target harian`
      : `+${protein} g protein per porsi`;
  }
  if (carbs != null && carbs > 0) {
    const p = calcPercent(carbs, targets.carbs);
    return p != null
      ? `+${carbs} g karbohidrat · ${p}% target harian`
      : `+${carbs} g karbohidrat per porsi`;
  }
  if (energy != null && energy > 0) {
    const p = calcPercent(energy, targets.energy);
    return p != null
      ? `+${energy} kkal energi · ${p}% target harian`
      : `+${energy} kkal energi per porsi`;
  }
  return 'Data belum lengkap — rincian gizi per porsi belum tersedia.';
}

export function extractEvidenceSummary(assessment) {
  if (!assessment) return 'Data belum lengkap — penilaian produk belum tersedia.';
  const rawList = Array.isArray(assessment.evidence)
    ? assessment.evidence
    : Array.isArray(assessment.reasons)
      ? assessment.reasons
      : typeof assessment.evidence === 'string'
        ? [assessment.evidence]
        : [];

  for (const entry of rawList) {
    const rawCandidate =
      typeof entry === 'string'
        ? entry
        : [entry?.message, entry?.reason, entry?.summary, entry?.description].find(
            (c) => typeof c === 'string' && c.trim(),
          ) || '';
    const text = typeof rawCandidate === 'string' ? rawCandidate.trim() : '';
    if (text) {
      return text
        .replace(/\bBELUM_DAPAT_DINILAI\b/g, 'belum dapat dinilai')
        .replace(/\bKURANG_COCOK\b/g, 'kurang cocok')
        .replace(/\bCOCOK\b/g, 'cocok')
        .replace(/\bOPEN_FOOD_FACTS\b/g, 'katalog produk')
        .replace(/\bNUTRITION_PLAN\b/g, 'rencana gizi');
    }
  }
  const badge = mapSuitabilityBadge(
    assessment.status || assessment.label || assessment.verdict || assessment.suitability,
  );
  if (badge.key === 'suitable') return 'Kandungan gizi sesuai batas gula & natrium per porsi Anda.';
  if (badge.key === 'caution') return 'Perlu perhatian terhadap batas gula, natrium, atau bahan pilihan Anda.';
  return 'Data belum lengkap — rincian gizi belum cukup untuk penilaian.';
}

export function extractProductList(response) {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  if (Array.isArray(response.items)) return response.items;
  if (Array.isArray(response.products)) return response.products;
  if (Array.isArray(response.data)) return response.data;
  return [];
}

export function extractComparisonColumns(response) {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  if (Array.isArray(response.columns)) return response.columns;
  if (Array.isArray(response.items)) return response.items;
  if (Array.isArray(response.products)) return response.products;
  return [];
}
