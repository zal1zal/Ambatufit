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
  CameraBarcodeScanner,
  Card,
  ConsentToggle,
  EvidenceInput,
  FormattedText,
  GuidanceCard,
  MedicationInformationCard,
  MedicationSafetyNotice,
  MedicationSourceAttribution,
  PageTitle,
  PrimaryButton,
  ProviderAttribution,
  ProfessionalCard,
  SafetyNotice,
  ScreenShell,
  ScreenState,
  SecondaryButton,
  ServiceStatusNotice,
  SimpleTable,
  TextField,
  TechnicalLabel,
  cleanWebCitations,
  formatIndonesianDate,
  formatSlotDateParts,
  uiStyles as styles,
} from '../components/UI';
import { useAuth } from '../state/AuthContext';
import {
  GOAL_LABEL_ID,
  PREF_LABEL_ID,
  PLAN_STATUS_LABEL_ID,
  BPOM_SCAN_PRESETS,
  toHumanPrefList,
  records,
  getError,
  findMatchedAllergies,
  useRemote,
  guidanceReadiness,
  DataState,
  Page,
} from './screenHelpers';

const QUICK_SYMPTOM_PRESETS = [
  { label: 'Demam', keywords: ['demam', 'fever', 'suhu'], fallbackCode: 'E_91' },
  { label: 'Batuk', keywords: ['batuk', 'cough'], fallbackCode: 'E_201' },
  { label: 'Pilek / Flu', keywords: ['pilek', 'hidung', 'rhinorrhea', 'nasal'] },
  { label: 'Sakit Tenggorokan', keywords: ['tenggorokan', 'sore throat'] },
  { label: 'Sakit Kepala', keywords: ['sakit kepala', 'headache', 'pusing'] },
  { label: 'Mual / Muntah', keywords: ['mual', 'muntah', 'nausea', 'vomit'] },
  { label: 'Sakit Perut / Maag', keywords: ['perut', 'lambung', 'abdominal'] },
  { label: 'Diare / BAB Cair', keywords: ['diare', 'diarrhea', 'bab'] },
  { label: 'Nyeri Otot / Sendi', keywords: ['nyeri', 'pegal', 'sendi', 'otot'], fallbackCode: 'E_53' },
  { label: 'Lemas / Kelelahan', keywords: ['lemas', 'lelah', 'fatigue'] },
  { label: 'Gatal / Ruam', keywords: ['gatal', 'ruam', 'rash', 'kulit'] },
  { label: 'Sesak Napas', keywords: ['sesak', 'napas', 'dyspnea'], fallbackCode: 'E_66' },
  { label: 'Nyeri Dada', keywords: ['nyeri dada', 'chest pain'], fallbackCode: 'E_14' },
];

export function SymptomAssessmentScreen({ navigation }) {
  const remote = useRemote(() => ApiService.assessments.evidences(), [], navigation);
  const evidences = records(remote.data?.items || remote.data);
  const [freeText, setFreeText] = useState(''),
    [aiPreview, setAiPreview] = useState(null),
    [analyzing, setAnalyzing] = useState(false),
    [answers, setAnswers] = useState({}),
    [selectedPresetLabels, setSelectedPresetLabels] = useState([]),
    [severity, setSeverity] = useState(''),
    [search, setSearch] = useState(''),
    [showCatalogSearch, setShowCatalogSearch] = useState(false),
    [duration, setDuration] = useState('1'),
    [notes, setNotes] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [attempted, setAttempted] = useState(false);

  const evidenceByCode = evidences.reduce((acc, item) => {
    acc[item.evidence_code] = item;
    return acc;
  }, {});

  const followUpsByParent = evidences.reduce((acc, item) => {
    if (item.code_question && item.code_question !== item.evidence_code) {
      (acc[item.code_question] ||= []).push(item);
    }
    return acc;
  }, {});

  const resolvePresetCode = (preset) => {
    if (preset.fallbackCode && evidenceByCode[preset.fallbackCode]) {
      return preset.fallbackCode;
    }
    const found = evidences.find((ev) => {
      if (ev.value_type !== 'boolean' || ev.is_antecedent) return false;
      const hay = `${ev.question_id || ''} ${ev.label_id || ''}`.toLowerCase();
      return preset.keywords.some((kw) => hay.includes(kw));
    });
    return found?.evidence_code || null;
  };

  const toggleQuickPreset = (preset) => {
    const code = resolvePresetCode(preset);
    const isActive = selectedPresetLabels.includes(preset.label);
    if (isActive) {
      setSelectedPresetLabels((prev) => prev.filter((l) => l !== preset.label));
      if (code) {
        setAnswers((prev) => {
          const next = { ...prev };
          delete next[code];
          return next;
        });
      }
    } else {
      setSelectedPresetLabels((prev) => [...prev, preset.label]);
      if (code) {
        setAnswers((prev) => ({ ...prev, [code]: true }));
      }
    }
  };

  const q = search.trim().toLowerCase();
  const searchedEvidences = q
    ? evidences
        .filter((item) => {
          const isChild = item.code_question && item.code_question !== item.evidence_code;
          if (isChild) return false;
          return (
            item.evidence_code.toLowerCase().includes(q) ||
            (item.question_id || '').toLowerCase().includes(q) ||
            (item.label_id || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 6)
    : [];

  const analyzeFreeComplaint = async () => {
    if (!freeText.trim()) {
      setError('Ceritakan keluhan Anda terlebih dahulu sebelum dianalisis AI.');
      return;
    }
    setAnalyzing(true);
    setError('');
    try {
      const res = await ApiService.assessments.analyzeText({
        text: freeText.trim(),
        ensure_non_empty: true,
      });
      const merged = { ...answers };
      (res.evidence_entries || []).forEach((item) => {
        merged[item.evidence_code] = item.value;
      });
      setAnswers(merged);
      if (!notes.trim()) setNotes(freeText.trim());
      setAiPreview(res);
    } catch (e) {
      setError(getError(e));
    } finally {
      setAnalyzing(false);
    }
  };

  const submit = async () => {
    setAttempted(true);
    setError('');
    if (!evidences.length) {
      setError('Katalog gejala belum tersedia. Coba muat ulang sebelum mengirim.');
      return;
    }
    const requiredMissing = evidences.filter(
      (x) => x.required === true && answers[x.evidence_code] === undefined,
    );
    if (requiredMissing.length) {
      setError('Lengkapi jawaban gejala yang wajib diisi.');
      return;
    }
    let entries = Object.entries(answers).filter(([, value]) => value !== undefined);
    const presetText = selectedPresetLabels.length
      ? `Gejala cepat dipilih: ${selectedPresetLabels.join(', ')}`
      : '';
    const severityText = severity ? `Tingkat keparahan: ${severity}` : '';
    const combinedText = [freeText.trim(), presetText, severityText, notes.trim()]
      .filter(Boolean)
      .join('. ');
    if (!entries.length && combinedText) {
      setBusy(true);
      try {
        const res = await ApiService.assessments.analyzeText({
          text: combinedText,
          ensure_non_empty: true,
        });
        entries = (res.evidence_entries || []).map((e) => [e.evidence_code, e.value]);
      } catch (e) {
        setBusy(false);
        setError(getError(e));
        return;
      }
    }
    if (!entries.length) {
      setBusy(false);
      setError('Tulis keluhan Anda atau pilih minimal satu gejala untuk dilakukan penilaian awal.');
      return;
    }
    if (duration && !/^\d+$/.test(duration)) {
      setBusy(false);
      setError('Durasi harus berupa jumlah hari dalam angka.');
      return;
    }
    setBusy(true);
    try {
      const result = await ApiService.assessments.create({
        evidence_entries: entries.map(([evidence_code, value]) => ({
          evidence_code,
          value,
        })),
        ...(duration ? { duration_days: Number(duration) } : {}),
        ...(combinedText ? { notes: combinedText } : {}),
      });
      navigation.navigate(ROUTES.AssessmentResult, { assessment_id: result.id });
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  const selectedCount = Math.max(Object.keys(answers).length, selectedPresetLabels.length);

  return (
    <Page
      navigation={navigation}
      route={{ name: 'SymptomAssessment' }}
      eyebrow="AMBATUFIT / CEK GEJALA CEPAT"
      title="CEK GEJALA"
      subtitle="Cukup ceritakan keluhan atau tap gejala yang dirasakan — cepat tanpa puluhan pertanyaan"
    >
      <SafetyNotice level="review_recommended" message={t('assessment.disclaimer')} />

      <Card dark>
        <TechnicalLabel dark>LANGKAH 1 · CERITAKAN KELUHAN ANDA</TechnicalLabel>
        <Text style={[styles.cardTitle, { color: tokens.color.textOnDark }]}>
          Tulis dengan bahasa sehari-hari
        </Text>
        <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
          Ketik apa yang Anda rasakan, atau langsung tap gejala cepat di bawah. AI Gemini akan
          membantu merangkum dan memberi panduan awal.
        </Text>
        <TextField
          dark
          label="Keluhan yang Anda rasakan"
          value={freeText}
          onChangeText={setFreeText}
          multiline
          placeholder="Contoh: Demam sejak 2 hari, tenggorokan gatal, badan pegal, dan sedikit mual."
        />
        <PrimaryButton
          title="Kenali Gejala dari Cerita Saya"
          onPress={analyzeFreeComplaint}
          loading={analyzing}
          disabled={remote.loading}
        />
        {aiPreview && (
          <View style={{ marginTop: 8, gap: 4 }}>
            <TechnicalLabel dark>GEJALA YANG DIKENALI</TechnicalLabel>
            <Text style={[styles.bodySmall, { color: tokens.color.textOnDark }]}>
              Gejala terkait:{' '}
              {[
                ...(aiPreview.matched_descriptions || []),
                ...(aiPreview.general_concepts || []),
              ].join(' · ') || 'Keluhan umum dicatat'}
            </Text>
            {aiPreview.preview_analysis?.summary ? (
              <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
                {aiPreview.preview_analysis.summary}
              </Text>
            ) : null}
          </View>
        )}
      </Card>

      <Card>
        <TechnicalLabel>LANGKAH 2 · PILIH GEJALA CEPAT (1-TAP)</TechnicalLabel>
        <Text style={styles.cardTitle}>Tap gejala yang sedang Anda alami</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {QUICK_SYMPTOM_PRESETS.map((preset) => {
            const active = selectedPresetLabels.includes(preset.label);
            return (
              <Pressable
                key={preset.label}
                onPress={() => toggleQuickPreset(preset)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: active ? tokens.color.text : tokens.color.border,
                  backgroundColor: active ? tokens.color.warningBackground : tokens.color.surface,
                }}
              >
                <Text
                  style={{
                    fontFamily: fontFamilies.bodySemiBold,
                    fontSize: 13,
                    color: tokens.color.text,
                  }}
                >
                  {active ? `✓ ${preset.label}` : preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {selectedCount > 0 && (
          <SecondaryButton
            title={`Reset pilihan gejala (${selectedCount})`}
            onPress={() => {
              setAnswers({});
              setSelectedPresetLabels([]);
            }}
          />
        )}
        <SecondaryButton
          title={
            showCatalogSearch
              ? 'Tutup pencarian gejala spesifik'
              : 'Cari gejala spesifik lainnya (opsional)'
          }
          onPress={() => setShowCatalogSearch((v) => !v)}
        />
        {showCatalogSearch && (
          <View style={{ gap: 8 }}>
            <TextField
              label="Ketik kata kunci gejala (maks. 6 hasil relevan)"
              value={search}
              onChangeText={setSearch}
              placeholder="Contoh: migrain, kembung, bengkak, alergi"
            />
            {searchedEvidences.map((item) => {
              const children = followUpsByParent[item.evidence_code] || [];
              const showFollowUps = answers[item.evidence_code] === true && children.length > 0;
              return (
                <View key={item.evidence_code} style={{ gap: 8 }}>
                  <EvidenceInput
                    evidence={item}
                    value={answers[item.evidence_code]}
                    error={
                      attempted &&
                      item.required === true &&
                      answers[item.evidence_code] === undefined
                    }
                    onChange={(value) =>
                      setAnswers((a) => ({ ...a, [item.evidence_code]: value }))
                    }
                  />
                  {showFollowUps &&
                    children.map((child) => (
                      <EvidenceInput
                        key={child.evidence_code}
                        evidence={child}
                        value={answers[child.evidence_code]}
                        onChange={(value) =>
                          setAnswers((a) => ({ ...a, [child.evidence_code]: value }))
                        }
                      />
                    ))}
                </View>
              );
            })}
          </View>
        )}
      </Card>

      <DataState loading={remote.loading} error={remote.error} reload={remote.reload} />
      {!remote.loading && !remote.error && !evidences.length && (
        <ScreenState
          title="Katalog gejala belum tersedia"
          message="Pertanyaan gejala belum dikonfigurasi untuk layanan ini."
          action="Coba lagi"
          onPress={remote.reload}
        />
      )}

      <Card>
        <TechnicalLabel>LANGKAH 3 · DURASI & TINGKAT KELUHAN</TechnicalLabel>
        <Text style={styles.bodySmall}>Sudah berapa lama keluhan berlangsung?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[
            ['1', 'Hari ini (1 hr)'],
            ['3', '2–3 hari'],
            ['7', '4–7 hari'],
            ['14', '> 1 minggu'],
          ].map(([val, label]) => (
            <SecondaryButton
              key={val}
              selected={duration === val}
              style={{ width: undefined, minHeight: 44 }}
              title={duration === val ? `✓ ${label}` : label}
              onPress={() => setDuration(val)}
            />
          ))}
        </View>
        <Text style={styles.bodySmall}>Seberapa mengganggu keluhan Anda? (opsional)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {['Ringan', 'Sedang', 'Berat'].map((lvl) => (
            <SecondaryButton
              key={lvl}
              selected={severity === lvl}
              style={{ width: undefined, minHeight: 44 }}
              title={severity === lvl ? `✓ ${lvl}` : lvl}
              onPress={() => setSeverity((cur) => (cur === lvl ? '' : lvl))}
            />
          ))}
        </View>
        <TextField
          label="Catatan tambahan · opsional"
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Misal: baru muncul setelah makan pedas atau olahraga"
        />
      </Card>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <PrimaryButton
        title="Lihat Penilaian Awal"
        onPress={submit}
        loading={busy}
        disabled={remote.loading || !!remote.error}
      />
    </Page>
  );
}


export default SymptomAssessmentScreen;
