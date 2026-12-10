import { haversineKm } from '../components/GymMapCard';
import { formatEquipmentLabel, formatFacilityName, formatGymAddress } from '../screens/screenHelpers';

const CASE_RULES = [
  {
    id: 'knee_joint',
    keywords: ['lutut', 'knee', 'sendi', 'engkel', 'ankle', 'keseleo', 'kaki', 'meniscus', 'acl', 'betis', 'tumit'],
    titlePrefix: 'Pemulihan & Latihan Ramah Sendi',
    summary:
      'Utamakan fasilitas low-impact untuk menjaga kebugaran tanpa membebani sendi yang sedang nyeri atau cedera.',
    recommendedFacilities: ['Sepeda statis / elliptical', 'Area peregangan & matras', 'Studio yoga / mobilitas', 'Kolam renang / hidroterapi'],
    avoidActivities: ['Squat atau leg press beban berat', 'Lari benturan tinggi di treadmill', 'Gerakan melompat (plyometrics)'],
    searchKeywords: ['yoga', 'stretching', 'pilates', 'cycling', 'bike', 'sepeda', 'elliptical', 'pool', 'renang', 'mat', 'rehab', 'mobility', 'functional'],
    directoryEquipmentHint: 'sepeda',
    workoutFocus: 'Peregangan',
  },
  {
    id: 'spine_back',
    keywords: ['skoliosis', 'scoliosis', 'punggung', 'pinggang', 'tulang belakang', 'spine', 'hnp', 'saraf kejepit', 'bahu', 'leher', 'back pain'],
    titlePrefix: 'Stabilisasi Postur & Otot Inti',
    summary:
      'Pilih gym dengan area matras, pilates/yoga, atau mesin kabel terkontrol untuk memperkuat otot inti secara simetris.',
    recommendedFacilities: ['Studio yoga / pilates', 'Area matras & core stability', 'Mesin kabel / resistance band', 'Pelatih pendamping (PT)'],
    avoidActivities: ['Deadlift / squat beban aksial berat', 'Beban asimetris satu sisi berat', 'Gerakan memutar tulang belakang mendadak'],
    searchKeywords: ['yoga', 'pilates', 'stretching', 'mat', 'cable', 'functional', 'trainer', 'pt', 'core', 'mobility', 'pool', 'renang'],
    directoryEquipmentHint: 'yoga',
    workoutFocus: 'Peregangan',
  },
  {
    id: 'gastric',
    keywords: ['maag', 'gerd', 'lambung', 'asam lambung', 'gastritis', 'perut', 'mual', 'dispepsia'],
    titlePrefix: 'Aktivitas Ringan Ramah Lambung',
    summary:
      'Latihan intensitas ringan hingga sedang membantu metabolisme dan mengurangi stres pemicu asam lambung; beri jeda minimal 2 jam setelah makan.',
    recommendedFacilities: ['Treadmill jalan santai', 'Sepeda statis', 'Studio yoga / relaksasi', 'Ruang ber-AC nyaman'],
    avoidActivities: ['Latihan perut intens (crunch/sit-up berat) setelah makan', 'HIIT intensitas tinggi saat perut kosong/penuh', 'Posisi tubuh terbalik/membungkuk lama'],
    searchKeywords: ['treadmill', 'cardio', 'cycling', 'bike', 'yoga', 'stretching', 'ac', 'locker'],
    directoryEquipmentHint: 'treadmill',
    workoutFocus: 'Kardio',
  },
  {
    id: 'respiratory',
    keywords: ['asma', 'asthma', 'sesak', 'batuk', 'flu', 'ispa', 'napas', 'pernapasan', 'pilek', 'bronkitis'],
    titlePrefix: 'Latihan Bertahap Ventilasi Baik',
    summary:
      'Pilih fasilitas indoor dengan sirkulasi udara bersih & ber-AC, lakukan pemanasan bertahap, dan hentikan sesi jika napas terasa berat.',
    recommendedFacilities: ['Ruang indoor ber-AC & ventilasi baik', 'Treadmill / sepeda intensitas ringan', 'Area peregangan & pernapasan'],
    avoidActivities: ['Sprint atau kardio intensitas maksimal mendadak', 'Latihan di ruangan pengap atau berdebu'],
    searchKeywords: ['ac', 'treadmill', 'cardio', 'yoga', 'stretching', 'cycling', 'indoor'],
    directoryEquipmentHint: 'treadmill',
    workoutFocus: 'Kardio',
  },
  {
    id: 'cardio_bp',
    keywords: ['hipertensi', 'darah tinggi', 'tekanan darah', 'hypertension', 'kolesterol', 'jantung', 'pusing'],
    titlePrefix: 'Kardio Ritmis Terukur',
    summary:
      'Fokus pada latihan aerobik ritmis intensitas sedang untuk membantu kontrol tekanan darah; atur napas dan hindari menahan napas saat angkat beban.',
    recommendedFacilities: ['Treadmill & elliptical', 'Sepeda statis', 'Area peregangan & pendinginan', 'Mesin beban ringan terkontrol'],
    avoidActivities: ['Angkat beban maksimal sambil menahan napas (Valsalva)', 'Perubahan posisi berdiri-berbaring terlalu cepat'],
    searchKeywords: ['treadmill', 'elliptical', 'cardio', 'cycling', 'bike', 'yoga', 'stretching'],
    directoryEquipmentHint: 'treadmill',
    workoutFocus: 'Kardio',
  },
  {
    id: 'metabolic_weight',
    keywords: ['diabetes', 'gula darah', 'obesitas', 'berat badan', 'turun berat', 'fat loss', 'diet', 'lemak'],
    titlePrefix: 'Kombinasi Kardio & Kekuatan Otot',
    summary:
      'Gabungan latihan kardio terukur dan latihan beban moderat efektif meningkatkan sensitivitas insulin dan pembakaran kalori.',
    recommendedFacilities: ['Area kardio (treadmill/elliptical)', 'Dumbbell & mesin beban dasar', 'Kelas grup kebugaran'],
    avoidActivities: ['Latihan berat tanpa asupan cukup / hidrasi', 'Meningkatkan intensitas terlalu drastis di minggu pertama'],
    searchKeywords: ['treadmill', 'cardio', 'dumbbell', 'strength', 'class', 'kelas', 'functional', 'elliptical'],
    directoryEquipmentHint: 'treadmill',
    workoutFocus: 'Kardio',
  },
];

function normalizeText(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildPlanGymProfile(plan, liveComplaint = '') {
  const basis = plan?.personalization_basis || {};
  const reportedComplaint = String(basis.reported_complaint || liveComplaint || '').trim();
  const recoveryTitle = String(basis.recovery_focus_title || '').trim();
  const recoveryFocus = String(basis.recovery_focus || '').trim();
  const knownConditions = Array.isArray(basis.known_conditions) ? basis.known_conditions : [];
  const activityPrefs = Array.isArray(basis.activity_preferences) ? basis.activity_preferences : [];
  const goal = String(basis.health_goal || plan?.goal || 'general_wellbeing');
  const safetyLevel = String(plan?.safety_level || 'none');
  const restricted = Boolean(plan?.activity?.restricted_by_safety);

  const safetyMode =
    safetyLevel === 'urgent'
      ? 'blocked'
      : safetyLevel === 'review_recommended' || restricted
        ? 'caution'
        : 'ready';

  const combinedText = normalizeText(
    [reportedComplaint, recoveryTitle, recoveryFocus, ...knownConditions].filter(Boolean).join(' '),
  );

  let matchedRule = null;
  if (combinedText) {
    matchedRule = CASE_RULES.find((rule) =>
      rule.keywords.some((kw) => combinedText.includes(kw)),
    );
  }

  if (matchedRule) {
    const caseSubject = reportedComplaint || recoveryTitle || knownConditions[0] || matchedRule.titlePrefix;
    return {
      caseId: matchedRule.id,
      hasSpecificCase: true,
      caseSubject,
      caseTitle: `${matchedRule.titlePrefix}`,
      caseSummary: matchedRule.summary,
      safetyMode,
      recommendedFacilities: matchedRule.recommendedFacilities,
      avoidActivities: matchedRule.avoidActivities,
      searchKeywords: matchedRule.searchKeywords,
      directoryEquipmentHint: matchedRule.directoryEquipmentHint,
      workoutFocus: matchedRule.workoutFocus,
    };
  }

  if (reportedComplaint) {
    return {
      caseId: 'custom_complaint',
      hasSpecificCase: true,
      caseSubject: reportedComplaint,
      caseTitle: `Penyesuaian Gym untuk Keluhan: ${reportedComplaint}`,
      caseSummary: `Sesuaikan pilihan fasilitas gym agar mendukung pemulihan "${reportedComplaint}" dengan intensitas bertahap dan hentikan latihan bila keluhan meningkat.`,
      recommendedFacilities: [
        'Area peregangan & mobilitas',
        'Kardio intensitas ringan (treadmill/sepeda)',
        'Fasilitas ber-AC & pelatih pendamping',
      ],
      avoidActivities: [
        `Gerakan yang memicu nyeri atau memperberat ${reportedComplaint.toLowerCase()}`,
        'Latihan intensitas maksimal tanpa pemanasan bertahap',
      ],
      searchKeywords: ['stretching', 'yoga', 'cardio', 'treadmill', 'cycling', 'trainer', 'ac'],
      directoryEquipmentHint: '',
      workoutFocus: 'Peregangan',
      safetyMode,
    };
  }

  if (goal === 'muscle_gain' || activityPrefs.includes('strength')) {
    return {
      caseId: 'muscle_gain',
      hasSpecificCase: false,
      caseSubject: 'Peningkatan Massa Otot',
      caseTitle: 'Rekomendasi Gym untuk Massa Otot',
      caseSummary:
        'Prioritaskan gym dengan peralatan latihan beban lengkap (free weights, squat rack, mesin kabel) agar progres beban lebih terukur.',
      recommendedFacilities: ['Free weights (dumbbell & barbell)', 'Squat rack & bench press', 'Mesin kabel & latihan kekuatan'],
      avoidActivities: ['Latihan beban beruntun tanpa hari pemulihan otot', 'Teknik angkatan tanpa pemanasan sendi'],
      searchKeywords: ['dumbbell', 'barbell', 'squat', 'rack', 'bench', 'strength', 'weight', 'cable', 'free weight'],
      directoryEquipmentHint: 'dumbbell',
      workoutFocus: 'Latihan Beban',
      safetyMode,
    };
  }

  if (goal === 'active_lifestyle' || activityPrefs.includes('running') || activityPrefs.includes('cycling')) {
    return {
      caseId: 'active_cardio',
      hasSpecificCase: false,
      caseSubject: 'Gaya Hidup Aktif',
      caseTitle: 'Rekomendasi Gym untuk Gaya Hidup Aktif',
      caseSummary:
        'Pilih gym dengan area kardio lengkap atau kelas grup agar rutinitas gerak harian tetap variatif dan konsisten.',
      recommendedFacilities: ['Area kardio (treadmill, sepeda, elliptical)', 'Kelas grup kebugaran', 'Area functional training'],
      avoidActivities: ['Melewatkan pendinginan & peregangan setelah sesi kardio'],
      searchKeywords: ['cardio', 'treadmill', 'cycling', 'elliptical', 'class', 'kelas', 'functional', 'yoga'],
      directoryEquipmentHint: 'treadmill',
      workoutFocus: 'Kardio',
      safetyMode,
    };
  }

  return {
    caseId: 'general_fitness',
    hasSpecificCase: false,
    caseSubject: 'Kebugaran & Kesehatan Umum',
    caseTitle: 'Rekomendasi Gym Pendukung Rencana',
    caseSummary:
      'Fasilitas gym dengan kombinasi area kardio, beban dasar, dan ruang peregangan cocok untuk menjaga kebugaran rutin.',
    recommendedFacilities: ['Area kardio dasar', 'Area peregangan / yoga', 'Peralatan beban pemula', 'Loker & kamar mandi bersih'],
    avoidActivities: ['Memaksakan intensitas berat di awal program'],
    searchKeywords: ['cardio', 'treadmill', 'yoga', 'stretching', 'dumbbell', 'locker', 'shower', 'ac'],
    directoryEquipmentHint: '',
    workoutFocus: 'Kardio',
    safetyMode,
  };
}

export function normalizePlanGym(gym) {
  if (!gym || typeof gym !== 'object') return null;
  const lat = gym.latitude ?? gym.location?.latitude ?? null;
  const lng = gym.longitude ?? gym.location?.longitude ?? null;
  const validLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : null;
  const validLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : null;
  const facList = Array.isArray(gym.facilities)
    ? gym.facilities.map(formatFacilityName).filter(Boolean)
    : [];
  const eqList = Array.isArray(gym.equipment)
    ? gym.equipment.map(formatEquipmentLabel).filter(Boolean)
    : [];
  const classList = Array.isArray(gym.class_schedule)
    ? gym.class_schedule.map((c) => String(c || '').trim()).filter(Boolean)
    : [];

  return {
    ...gym,
    id: String(gym.id || gym.name || Math.random()),
    name: gym.name || 'Fasilitas Gym Mitra',
    addressText: formatGymAddress(gym),
    latitude: validLat,
    longitude: validLng,
    facilityLabels: facList,
    equipmentLabels: eqList,
    classLabels: classList,
  };
}

export function rankGymsForCase(rawGyms = [], profile, userLocation = null) {
  const keywords = Array.isArray(profile?.searchKeywords) ? profile.searchKeywords : [];
  const uniqueMap = new Map();

  for (const raw of rawGyms) {
    const g = normalizePlanGym(raw);
    if (!g) continue;
    const key = String(g.id || g.name).toLowerCase();
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, g);
    } else {
      // Merge richer metadata if duplicate id/name appears from both plan and direct Move API
      const prev = uniqueMap.get(key);
      uniqueMap.set(key, {
        ...prev,
        ...g,
        facilityLabels: Array.from(new Set([...prev.facilityLabels, ...g.facilityLabels])),
        equipmentLabels: Array.from(new Set([...prev.equipmentLabels, ...g.equipmentLabels])),
        classLabels: Array.from(new Set([...prev.classLabels, ...g.classLabels])),
      });
    }
  }

  const ranked = Array.from(uniqueMap.values()).map((g) => {
    const allTags = [...g.facilityLabels, ...g.equipmentLabels, ...g.classLabels];
    const matchedTags = [];
    for (const tag of allTags) {
      const low = normalizeText(tag);
      if (keywords.some((kw) => low.includes(kw))) {
        if (!matchedTags.includes(tag)) matchedTags.push(tag);
      }
    }

    const nameLow = normalizeText(g.name);
    const nameMatch = keywords.some((kw) => nameLow.includes(kw));

    const distKm =
      typeof g.distance_km === 'number' && Number.isFinite(g.distance_km)
        ? Math.round(g.distance_km * 10) / 10
        : userLocation && g.latitude != null && g.longitude != null
          ? haversineKm(userLocation.latitude, userLocation.longitude, g.latitude, g.longitude)
          : null;

    let score = matchedTags.length * 10 + (nameMatch ? 4 : 0);
    if (g.verification_status === 'verified') score += 3;
    if (distKm != null) {
      score += Math.max(0, 10 - Math.min(10, distKm));
    }

    let matchReason = '';
    if (matchedTags.length > 0) {
      const topTags = matchedTags.slice(0, 3).join(', ');
      matchReason = profile?.hasSpecificCase
        ? `Cocok untuk ${profile.caseSubject}: tersedia ${topTags}.`
        : `Mendukung target ${profile?.caseSubject || 'rencana'}: tersedia ${topTags}.`;
    } else if (distKm != null) {
      matchReason = `Berjarak ${distKm} km dari lokasi Anda; pastikan memilih area latihan sesuai panduan kasus di atas.`;
    } else if (allTags.length > 0) {
      matchReason = `Fasilitas tersedia: ${allTags.slice(0, 3).join(', ')}.`;
    } else {
      matchReason = profile?.hasSpecificCase
        ? `Dapat dipertimbangkan untuk sesi ringan; konfirmasi ketersediaan alat yang ramah untuk ${profile.caseSubject}.`
        : 'Lokasi gym mitra AmbatuMove yang dapat digunakan untuk rutinitas rencana Anda.';
    }

    return {
      ...g,
      distanceKm: distKm,
      matchScore: score,
      matchedTags,
      matchReason,
    };
  });

  ranked.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
    return a.name.localeCompare(b.name);
  });

  return ranked;
}
