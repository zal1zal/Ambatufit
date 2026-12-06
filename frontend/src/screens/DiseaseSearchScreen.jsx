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

export function DiseaseSearchScreen({ navigation, route }) {
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const runSearch = async (q = query) => {
    setLoading(true);
    setError('');
    try {
      const res = await ApiService.diseases.search(q.trim(), 15, 0);
      setData(res);
    } catch (e) {
      setError(getError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => runSearch(query), 280);
    return () => clearTimeout(timer);
  }, [query]);

  const items = data?.items || [];

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.DiseaseSearch }}
      eyebrow="AMBATUFIT / KAMUS PENYAKIT"
      title="PENCARIAN PENYAKIT"
      subtitle="Cari nama penyakit, keluhan yang mirip, sinonim, atau istilah awam"
    >
      <SafetyNotice
        level="review_recommended"
        message="Pencarian ini bersifat edukasi kesehatan dan bukan pengganti pemeriksaan dokter."
      />
      <Card>
        <TextField
          label="Nama penyakit atau keluhan"
          value={query}
          onChangeText={setQuery}
          placeholder="Contoh: darah tinggi, kencing manis, pusing, maag, J45"
        />
        <SecondaryButton title="Cari Penyakit" onPress={() => runSearch()} />
        {data?.corrected_query ? (
          <Text style={styles.bodySmall}>Menampilkan hasil terdekat untuk: {data.corrected_query}</Text>
        ) : null}
        {data?.ambiguous && (data?.suggestions || []).length > 0 ? (
          <Text style={styles.bodySmall}>
            Mungkin maksud Anda: {data.suggestions.join(', ')}
          </Text>
        ) : null}
      </Card>
      <DataState
        loading={loading}
        error={error}
        reload={() => runSearch()}
        empty={!loading && !items.length ? 'Belum ada entri penyakit yang cocok.' : ''}
      />
      {items.map((d) => (
        <Pressable
          key={d.id}
          onPress={() => navigation.navigate(ROUTES.DiseaseDetail, { disease_id: d.id })}
        >
          <Card>
            <TechnicalLabel>
              {d.icd_code ? `KODE ICD-10: ${d.icd_code}` : 'REFERENSI PENYAKIT'}
            </TechnicalLabel>
            <Text style={styles.cardTitle}>{d.indonesian_name || d.canonical_name}</Text>
            <Text style={styles.bodySmall}>{d.short_description || d.english_name}</Text>
            {(d.matched_aliases || []).length > 0 && (
              <Text style={styles.bodySmall}>Istilah terkait: {d.matched_aliases.join(' · ')}</Text>
            )}
            <Text style={styles.link}>Lihat penjelasan lengkap ›</Text>
          </Card>
        </Pressable>
      ))}
    </Page>
  );
}


export default DiseaseSearchScreen;
