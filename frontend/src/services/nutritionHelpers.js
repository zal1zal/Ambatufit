import { tokens } from '../theme/tokens';

export function pickNum(...candidates) {
  for (const v of candidates) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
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

export function computeDailyAdequacy(dailySummary, dailyTargets, planTargets = {}, preference = null) {
  const totals = dailySummary?.totals || dailySummary?.consumed || dailySummary || {};
  const summaryTargets = dailySummary?.targets || {};

  const targets = {
    energy: pickNum(
      dailyTargets?.caloriesKcal,
      dailyTargets?.energyKcal,
      dailyTargets?.calories,
      summaryTargets?.caloriesKcal,
      summaryTargets?.energyKcal,
      planTargets?.caloriesKcal,
      planTargets?.daily_calories_kcal,
      planTargets?.calories,
    ),
    protein: pickNum(
      dailyTargets?.proteinG,
      dailyTargets?.protein,
      summaryTargets?.proteinG,
      planTargets?.proteinG,
      planTargets?.protein_g,
    ),
    carbs: pickNum(
      dailyTargets?.carbsG,
      dailyTargets?.carbohydratesG,
      dailyTargets?.carbs,
      summaryTargets?.carbsG,
      planTargets?.carbsG,
      planTargets?.carbs_g,
    ),
    fat: pickNum(
      dailyTargets?.fatG,
      dailyTargets?.fat,
      summaryTargets?.fatG,
      planTargets?.fatG,
      planTargets?.fat_g,
    ),
    sugar: pickNum(
      dailyTargets?.sugarLimitG,
      dailyTargets?.sugarG,
      summaryTargets?.sugarLimitG,
      planTargets?.sugarLimitG,
      planTargets?.sugar_limit_g,
      preference?.sugarLimitG != null ? preference.sugarLimitG * 3 : null,
      50,
    ),
    sodium: pickNum(
      dailyTargets?.sodiumLimitMg,
      dailyTargets?.sodiumMg,
      summaryTargets?.sodiumLimitMg,
      planTargets?.sodiumLimitMg,
      planTargets?.sodium_limit_mg,
      preference?.sodiumLimitMg != null ? preference.sodiumLimitMg * 4 : null,
      2000,
    ),
  };

  const consumed = {
    energy: pickNum(totals?.caloriesKcal, totals?.energyKcal, totals?.calories),
    protein: pickNum(totals?.proteinG, totals?.protein),
    carbs: pickNum(totals?.carbsG, totals?.carbohydratesG, totals?.carbs),
    fat: pickNum(totals?.fatG, totals?.fat),
    sugar: pickNum(totals?.sugarG, totals?.sugar),
    sodium: pickNum(totals?.sodiumMg, totals?.sodium),
  };

  const percents = {
    energy: calcPercent(consumed.energy, targets.energy),
    protein: calcPercent(consumed.protein, targets.protein),
    carbs: calcPercent(consumed.carbs, targets.carbs),
    fat: calcPercent(consumed.fat, targets.fat),
    sugar: calcPercent(consumed.sugar, targets.sugar),
    sodium: calcPercent(consumed.sodium, targets.sodium),
  };

  const incompleteCount = dailySummary?.incompleteCount ?? 0;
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
