import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { userMessage } from '../services/apiErrors';
import { tokens } from '../theme/tokens';
import {
  BackButton,
  HomeButton,
  PageTitle,
  ScreenShell,
  ScreenState,
  TechnicalLabel,
  uiStyles as styles,
} from '../components/UI';

export const GOAL_LABEL_ID = {
  general_wellbeing: 'Menjaga Kesehatan & Kebugaran Tubuh',
  balanced_nutrition: 'Pola Makan Bergizi Seimbang',
  active_lifestyle: 'Gaya Hidup Aktif',
  muscle_gain: 'Meningkatkan Massa Otot',
};

export const PREF_LABEL_ID = {
  balanced_meals: 'Makanan Bergizi Seimbang',
  high_protein: 'Tinggi Protein',
  low_sugar: 'Rendah Gula',
  low_salt: 'Rendah Garam',
  gastric_friendly: 'Ramah Lambung',
  vegetarian: 'Vegetarian',
  walking: 'Jalan Kaki',
  cycling: 'Bersepeda',
  running: 'Lari / Kardio',
  strength: 'Latihan Beban',
  yoga: 'Yoga / Peregangan',
  gerd: 'Maag / Asam Lambung',
  allergy: 'Alergi',
  asthma: 'Asma',
  hypertension: 'Tekanan Darah Tinggi',
};

export const PLAN_STATUS_LABEL_ID = {
  draft: 'Draf (Belum Diaktifkan)',
  active: 'Aktif Dijalankan',
  completed: 'Selesai',
  needs_review: 'Perlu Konsultasi Dokter',
  archived: 'Arsip',
};

export const BPOM_SCAN_PRESETS = [
  { barcode: '8999900010114', query: 'Paracetamol', nie: 'DBL202600101A1', golongan: 'Obat Bebas (Hijau)', produk: 'Paracetamol 500 mg (Tablet)', zat: 'Paracetamol' },
  { barcode: '8992026001012', query: '8992026001012', nie: 'GKL260100110A1', golongan: 'Obat Keras (Merah - Wajib Resep Dokter)', produk: 'Sertraline HCl 50 mg', zat: 'Sertraline Hydrochloride' },
  { barcode: '8992026001357', query: '8992026001357', nie: 'GKL260103510A1', golongan: 'Obat Keras Antibiotik (Merah - Wajib Resep)', produk: 'Amoxicillin Trihydrate 500 mg', zat: 'Amoxicillin Trihydrate' },
  { barcode: '8992026001180', query: '8992026001180', nie: 'DBL260101810A1', golongan: 'Obat Bebas (Hijau)', produk: 'Simethicone 80 mg', zat: 'Simethicone' },
  { barcode: '8992026001241', query: '8992026001241', nie: 'DTL260102410A1', golongan: 'Obat Bebas Terbatas (Biru)', produk: 'Bromhexine HCl 8 mg', zat: 'Bromhexine Hydrochloride' },
];

export const toHumanPrefList = (arr) =>
  (arr || []).map((k) => PREF_LABEL_ID[k] || k).join(', ') || 'Belum diatur';

export const records = (d) => (Array.isArray(d) ? d : d?.items || []);
export const getError = (e) => userMessage(e);
export function useRemote(loader, deps = [], navigation) {
  const requestId = useRef(0);
  const mounted = useRef(true);
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const load = async () => {
    const current = ++requestId.current;
    setLoading(true);
    setError('');
    setData(null);
    try {
      const result = await loader();
      if (mounted.current && current === requestId.current) setData(result);
    } catch (e) {
      if (mounted.current && current === requestId.current) setError(getError(e));
    } finally {
      if (mounted.current && current === requestId.current) setLoading(false);
    }
  };
  useEffect(() => () => { mounted.current = false; requestId.current++; }, []);
  useEffect(() => navigation?.addListener?.('focus', load), [navigation, ...deps]);
  useEffect(() => {
    let active = true;
    const current = ++requestId.current;
    (async () => {
      setLoading(true);
      setError('');
      setData(null);
      try {
        const d = await loader();
        if (active && current === requestId.current) setData(d);
      } catch (e) {
        if (active && current === requestId.current) setError(getError(e));
      } finally {
        if (active && current === requestId.current) setLoading(false);
      }
    })();
    return () => {
      active = false;
      requestId.current++;
    };
  }, deps);
  return { data, error, loading, reload: load, setData };
}
export function guidanceReadiness(data) {
  if (!data) return 'unavailable';
  const items = records(data);
  if (items.some((item) => item.readiness === 'needs_review')) return 'needs_review';
  return items.some((item) => item.readiness === 'ready') ? 'ready' : 'unavailable';
}
export function DataState({ loading, error, reload, empty, title = 'Data belum tersedia' }) {
  if (loading) return <ScreenState title="Memuat informasi" message="Mohon tunggu sebentar." />;
  if (error)
    return (
      <ScreenState
        tone="danger"
        title="Layanan tidak tersedia"
        message={error}
        action="Coba lagi"
        onPress={reload}
      />
    );
  if (empty) return <ScreenState title={title} message={empty} />;
  return null;
}
export function NavActions({ navigation }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginTop: 12, marginBottom: 6 }}>
      <BackButton navigation={navigation} />
      <HomeButton navigation={navigation} />
    </View>
  );
}
export function Page({ navigation, route, eyebrow, title, subtitle, children }) {
  const tab = ['Home', 'SymptomAssessment', 'Guidance', 'Progress', 'Profile'].includes(route.name);
  return (
    <ScreenShell includeBottomInset={!tab}>
      <PageTitle
        eyebrow={eyebrow || `AMBATUFIT / ${route.name.toUpperCase()}`}
        title={title || route.name}
        subtitle={subtitle}
      />
      {children}
      {!tab && <NavActions navigation={navigation} />}
    </ScreenShell>
  );
}

export const findMatchedAllergies = (text, allergies) => {
  if (!text || !Array.isArray(allergies) || !allergies.length) return [];
  const hay = String(text).toLowerCase();
  return allergies.filter((a) => {
    const token = String(a || '').trim().toLowerCase();
    return token.length >= 3 && hay.includes(token);
  });
};

