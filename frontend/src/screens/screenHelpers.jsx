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

export const SPECIALTY_LABEL_ID = {
  doctor: 'Dokter',
  dietitian: 'Ahli Gizi',
};

export const PROVIDER_LABEL_ID = {
  ambatufit: 'AmbatuFit',
  ambatumove: 'AmbatuMove',
  ambatunourish: 'AmbatuNourish',
  ambatunoutrish: 'AmbatuNourish',
  internal_rag: 'Panduan AmbatuFit',
  open_food_facts: 'Open Food Facts',
  calcom: 'Jadwal Konsultasi',
};

export const BOOKING_STATUS_LABEL_ID = {
  confirmed: 'Terkonfirmasi',
  pending: 'Menunggu',
  cancelled: 'Dibatalkan',
  completed: 'Selesai',
};

export const REGISTRATION_STATUS_LABEL_ID = {
  active: 'Terdaftar',
  verified: 'Terverifikasi',
  reviewed: 'Terverifikasi',
  fda_label: 'Referensi Label',
  unverified: 'Referensi Umum',
};

export const SYMPTOM_TAG_LABEL_ID = {
  mode_bugar_luang: 'Mode Bugar',
  mode_sibuk_padat: 'Mode Sibuk',
  mode_lelah_pemulihan: 'Mode Pemulihan',
  target_harian_tercapai: 'Target Tercapai',
  progres_harian: 'Progres Harian',
  hidrasi_harian: 'Hidrasi Tercatat',
  hidrasi_terpenuhi: 'Hidrasi Terpenuhi',
  kurang_tidur: 'Kurang Tidur',
  tidur_cukup: 'Tidur Cukup',
  tidur_ideal: 'Tidur Ideal',
  tidur_panjang: 'Tidur Panjang',
};

const FLEXIBLE_KEY_LABEL_ID = {
  monday: 'Senin',
  tuesday: 'Selasa',
  wednesday: 'Rabu',
  thursday: 'Kamis',
  friday: 'Jumat',
  saturday: 'Sabtu',
  sunday: 'Minggu',
  weekdays: 'Senin–Jumat',
  weekend: 'Akhir Pekan',
  open: 'Buka',
  opens: 'Buka',
  close: 'Tutup',
  closes: 'Tutup',
  hours: 'Jam',
  daily: 'Harian',
  day_pass: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  yearly: 'Tahunan',
  annual: 'Tahunan',
  currency: 'Mata uang',
  min: 'Mulai',
  max: 'Hingga',
  phone: 'Telepon',
  phone_number: 'Telepon',
  tel: 'Telepon',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  website: 'Situs',
  website_url: 'Situs',
  url: 'Tautan',
  email: 'Email',
  notes: 'Catatan',
  note: 'Catatan',
  description: 'Keterangan',
};

export function formatGymAddress(gym) {
  if (!gym) return 'Alamat belum tersedia';
  if (typeof gym.address === 'string' && gym.address.trim()) return gym.address.trim();
  if (gym.address && typeof gym.address === 'object') {
    const parts = [
      gym.address.street,
      gym.address.district,
      gym.address.city,
      gym.address.region,
      gym.address.province,
      gym.address.country,
    ].filter((v) => typeof v === 'string' && v.trim());
    if (parts.length) return parts.join(', ');
  }
  return typeof gym.city === 'string' && gym.city.trim() ? gym.city.trim() : 'Alamat belum tersedia';
}

export function formatFacilityName(f) {
  if (!f) return '';
  if (typeof f === 'string') {
    const s = f.trim();
    return s.includes('_') || s.includes('-')
      ? s.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
      : s;
  }
  if (typeof f === 'object') {
    if (typeof f.label === 'string' && f.label.trim()) return f.label.trim();
    if (typeof f.name === 'string' && f.name.trim()) return f.name.trim();
    if (typeof f.title === 'string' && f.title.trim()) return f.title.trim();
    const raw = f.code || f.slug || (f.id != null ? String(f.id) : '');
    const s = String(raw || '').trim();
    return s ? s.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '';
  }
  return '';
}

export function formatEquipmentLabel(eq) {
  if (!eq) return '';
  if (typeof eq === 'string') return eq.trim();
  if (typeof eq === 'object') {
    const raw =
      eq.label ||
      eq.name ||
      eq.title ||
      (eq.equipment_id ? String(eq.equipment_id).replace(/[_-]/g, ' ') : '') ||
      (eq.id != null ? String(eq.id).replace(/[_-]/g, ' ') : '');
    const base = typeof raw === 'string' ? raw.trim() : String(raw || '').trim();
    if (!base) return '';
    return eq.quantity != null && Number.isFinite(Number(eq.quantity))
      ? `${base} (${eq.quantity})`
      : base;
  }
  return '';
}

export function parseFlexibleEntries(val, fallbackLabel = '') {
  if (val == null || val === '') return [];
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    const formatted = formatFlexibleField(val);
    return formatted ? [{ label: fallbackLabel, value: formatted }] : [];
  }
  if (Array.isArray(val)) {
    return val
      .map((item, idx) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          const lbl = item.day || item.label || item.name || item.title || fallbackLabel || `Item ${idx + 1}`;
          const rest = { ...item };
          delete rest.day;
          delete rest.label;
          delete rest.name;
          delete rest.title;
          const v = formatFlexibleField(rest);
          return v ? { label: FLEXIBLE_KEY_LABEL_ID[String(lbl).toLowerCase()] || String(lbl), value: v } : null;
        }
        const v = formatFlexibleField(item);
        return v ? { label: fallbackLabel, value: v } : null;
      })
      .filter(Boolean);
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val).filter(([, v]) => v != null && v !== '');
    if (!entries.length) return [];
    if (entries.length === 1 && ['notes', 'note', 'description'].includes(entries[0][0].toLowerCase())) {
      const v = formatFlexibleField(entries[0][1]);
      return v ? [{ label: fallbackLabel, value: v }] : [];
    }
    return entries
      .map(([k, v]) => {
        const formatted = formatFlexibleField(v);
        if (!formatted) return null;
        const cleanKey =
          FLEXIBLE_KEY_LABEL_ID[k.toLowerCase()] ||
          k.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
        return { label: cleanKey, value: formatted };
      })
      .filter(Boolean);
  }
  return [];
}

export function formatFlexibleField(val, depth = 0) {
  if (val == null || depth > 3) return '';
  if (typeof val === 'boolean') return val ? 'Ya' : 'Tidak';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '';
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val)) {
    return val
      .map((item) => formatFlexibleField(item, depth + 1))
      .filter(Boolean)
      .join(' · ');
  }
  if (typeof val === 'object') {
    if (typeof val.open === 'string' && typeof val.close === 'string') {
      return `${val.open}–${val.close}`;
    }
    const entries = Object.entries(val).filter(([, v]) => v != null && v !== '');
    if (!entries.length) return '';
    // If object only has a single "notes"/"note"/"description" key, return its value directly
    if (entries.length === 1 && ['notes', 'note', 'description'].includes(entries[0][0].toLowerCase())) {
      return formatFlexibleField(entries[0][1], depth + 1);
    }
    return entries
      .map(([k, v]) => {
        const formatted = formatFlexibleField(v, depth + 1);
        if (!formatted) return '';
        const cleanKey =
          FLEXIBLE_KEY_LABEL_ID[k.toLowerCase()] ||
          k.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
        return `${cleanKey}: ${formatted}`;
      })
      .filter(Boolean)
      .join(' · ');
  }
  return '';
}

export const humanizeSpecialty = (val) => {
  if (!val) return 'Tenaga Kesehatan';
  const key = String(val).trim().toLowerCase();
  return SPECIALTY_LABEL_ID[key] || String(val);
};

export const humanizeProvider = (val) => {
  if (!val) return 'Panduan Personal';
  const key = String(val).trim().toLowerCase();
  return PROVIDER_LABEL_ID[key] || String(val).replace(/_/g, ' ');
};

export const humanizeBookingStatus = (val) => {
  if (!val) return 'Tersimpan';
  const key = String(val).trim().toLowerCase();
  return BOOKING_STATUS_LABEL_ID[key] || 'Tersimpan';
};

export const humanizeRegistrationStatus = (val) => {
  if (!val) return 'Terdaftar';
  const key = String(val).trim().toLowerCase();
  return REGISTRATION_STATUS_LABEL_ID[key] || 'Terdaftar';
};

export const humanizeSymptomTag = (tag) => {
  if (!tag) return '';
  const key = String(tag).trim().toLowerCase();
  if (SYMPTOM_TAG_LABEL_ID[key]) return SYMPTOM_TAG_LABEL_ID[key];
  if (PREF_LABEL_ID[key]) return PREF_LABEL_ID[key];
  return String(tag).replace(/_/g, ' ');
};

export function cleanGuidanceDescription(text) {
  if (!text || typeof text !== 'string') return '';
  return text.replace(/\s*\(Dasar panduan:[^)]*\)\.?\s*/gi, '').trim();
}

export const toHumanPrefList = (arr) =>
  (arr || []).map((k) => PREF_LABEL_ID[k] || String(k).replace(/_/g, ' ')).join(', ') || 'Belum diatur';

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
        eyebrow={eyebrow || undefined}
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

