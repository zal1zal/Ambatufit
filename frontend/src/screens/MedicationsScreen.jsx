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

const MEDICATION_QUICK_FILTERS = [
  { label: 'Semua', q: '', ind: '' },
  { label: 'Demam', q: 'parasetamol', ind: '' },
  { label: 'Batuk', q: 'batuk', ind: '' },
  { label: 'Alergi', q: 'alergi', ind: '' },
  { label: 'Maag / Lambung', q: 'maag', ind: '' },
  { label: 'Diare', q: 'diare', ind: '' },
  { label: 'Pegal Otot', q: 'pegal', ind: '' },
  { label: 'Vitamin', q: 'vitamin', ind: '' },
];

function parseBpomNie(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!/^[DGST][BTKNDI][LI]\d{6,12}[A-Z0-9]*$/.test(code)) return null;
  const p1 = code[0];
  const p2 = code[1];
  const p3 = code[2];
  const jenis =
    p1 === 'D'
      ? 'Obat Nama Dagang'
      : p1 === 'G'
        ? 'Obat Generik'
        : p1 === 'S'
          ? 'Suplemen Kesehatan'
          : 'Obat Tradisional / Herbal';
  let golongan = 'Perlu verifikasi portal BPOM';
  if (p1 === 'D' || p1 === 'G') {
    if (p2 === 'B') golongan = '🟢 Obat Bebas (Lingkaran Hijau)';
    else if (p2 === 'T') golongan = '🔵 Obat Bebas Terbatas (Lingkaran Biru)';
    else if (p2 === 'K') golongan = '🔴 Obat Keras (Lingkaran Merah — Wajib Resep Dokter)';
    else if (p2 === 'N') golongan = '🔴 Narkotika (Pengawasan Ketat Dokter)';
  } else if (p1 === 'S') {
    golongan = 'Suplemen Kesehatan Terdaftar BPOM';
  } else if (p1 === 'T') {
    golongan = 'Obat Tradisional / Jamu / Herbal';
  }
  const asal = p3 === 'L' || p2 === 'D' ? 'Produksi Dalam Negeri (Lokal)' : 'Produk Impor';
  const tahun = /^\d{2}/.test(code.slice(3, 5)) ? `20${code.slice(3, 5)}` : '—';
  return { code, jenis, golongan, asal, tahun };
}

export function MedicationsScreen({ navigation, route }) {
  const assessmentId = route?.params?.assessment_id;
  const [query, setQuery] = useState('');
  const [indication, setIndication] = useState('');
  const [activeFilter, setActiveFilter] = useState('Semua');
  const [data, setData] = useState(null);
  const [knowledgeRes, setKnowledgeRes] = useState(null);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [barcodeText, setBarcodeText] = useState('');
  const [bpomBusy, setBpomBusy] = useState(false);
  const [bpomResult, setBpomResult] = useState(null);
  const [userAllergies, setUserAllergies] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const mountedOnce = useRef(false);

  useEffect(() => {
    let alive = true;
    ApiService.profile
      ?.get?.()
      .then((p) => {
        if (alive && Array.isArray(p?.allergies)) setUserAllergies(p.allergies);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const load = async (q = query, ind = indication) => {
    const canSearchKnowledge = !assessmentId && !!ApiService.knowledgeMedications?.search;
    setLoading(true);
    if (canSearchKnowledge) setKnowledgeLoading(true);
    setError('');
    setData(null);
    try {
      const corePromise = assessmentId
        ? ApiService.medications.forAssessment(assessmentId)
        : ApiService.medications.search({ query: q.trim(), indication: ind.trim() });
      const knowledgePromise = canSearchKnowledge
        ? ApiService.knowledgeMedications.search(q.trim() || ind.trim(), 10, 0).catch(() => null)
        : Promise.resolve(null);
      const [res, kr] = await Promise.all([corePromise, knowledgePromise]);
      setData(res);
      if (canSearchKnowledge) setKnowledgeRes(kr);
    } catch (e) {
      setError(getError(e));
    } finally {
      setLoading(false);
      if (canSearchKnowledge) setKnowledgeLoading(false);
    }
  };

  useEffect(() => {
    if (!mountedOnce.current) {
      mountedOnce.current = true;
      load(query, indication);
      return;
    }
    const timer = setTimeout(() => {
      load(query, indication);
    }, 280);
    return () => clearTimeout(timer);
  }, [query, indication, assessmentId]);

  const checkBpomCode = async (rawCode, presetItem = null) => {
    const code = String(rawCode || barcodeText).trim();
    if (!code) return;
    setBarcodeText(code);
    setBpomBusy(true);
    try {
      const preset =
        presetItem ||
        BPOM_SCAN_PRESETS.find(
          (p) => p.barcode === code || p.nie.toLowerCase() === code.toLowerCase(),
        );
      const parsedNie = parseBpomNie(preset?.nie || code);
      if (preset) {
        setQuery(preset.produk.split(' ')[0]);
        setBpomResult({
          status: 'Terdaftar pada Indeks Referensi',
          nie: preset.nie,
          barcode: preset.barcode,
          produk: preset.produk,
          zat: preset.zat,
          golongan: parsedNie?.golongan || preset.golongan,
          detail: parsedNie ? `${parsedNie.jenis} · ${parsedNie.asal} · Reg. ${parsedNie.tahun}` : '—',
          note: '',
        });
        return;
      }

      if (ApiService.medications?.barcodeLookup) {
        try {
          const live = await ApiService.medications.barcodeLookup(code);
          if (live) {
            if (live.matched_query) {
              setQuery(live.matched_query);
            }
            const nieParsed = parseBpomNie(live.nie !== '—' ? live.nie : code);
            setBpomResult({
              status: live.status,
              nie: nieParsed?.code || live.nie || '—',
              barcode: live.barcode !== '—' ? `${live.barcode}${live.gs1_origin && live.gs1_origin !== '—' ? ` (${live.gs1_origin})` : ''}` : code,
              produk: live.product_name || '—',
              zat: live.active_ingredients || '—',
              golongan: nieParsed?.golongan || live.category_label || 'Perlu verifikasi NIE kemasan',
              detail: nieParsed
                ? `${nieParsed.jenis} · ${nieParsed.asal} · Est. ${nieParsed.tahun}`
                : live.gs1_origin || '—',
              note: live.safety_note || '',
            });
            return;
          }
        } catch {}
      }

      let foundProd = null;
      try {
        if (ApiService.knowledgeMedications?.search) {
          const res = await ApiService.knowledgeMedications.search(code, 3, 0);
          foundProd = res?.items?.[0] || null;
        }
      } catch {}

      if (foundProd) {
        setBpomResult({
          status: 'Terdaftar pada Indeks Referensi',
          nie: foundProd.registration_number || '—',
          barcode: foundProd.product_code || code,
          produk: foundProd.product_name,
          zat: (foundProd.active_ingredients || []).join(', ') || '—',
          golongan:
            parsedNie?.golongan ||
            (String(foundProd.registration_number || '').startsWith('DBL')
              ? '🟢 Obat Bebas (Lingkaran Hijau)'
              : String(foundProd.registration_number || '').startsWith('DTL')
                ? '🔵 Obat Bebas Terbatas (Lingkaran Biru)'
                : '🔴 Obat Keras / Pengawasan Dokter'),
          detail: parsedNie ? `${parsedNie.jenis} · ${parsedNie.asal} · Reg. ${parsedNie.tahun}` : '—',
          note: '',
        });
      } else if (parsedNie) {
        setBpomResult({
          status: 'Format NIE BPOM Valid (verifikasi keaslian di portal resmi BPOM)',
          nie: parsedNie.code,
          barcode: code,
          produk: 'Cek nama produk resmi di portal CekBPOM',
          zat: '—',
          golongan: parsedNie.golongan,
          detail: `${parsedNie.jenis} · ${parsedNie.asal} · Est. Tahun ${parsedNie.tahun}`,
          note: '',
        });
      } else {
        setBpomResult({
          status: 'Kode ritel terdeteksi — masukkan Nomor Izin Edar (DBL/DTL/DKL/SD) di kemasan untuk detail BPOM.',
          nie: code.toUpperCase().startsWith('D') || code.toUpperCase().startsWith('G') ? code.toUpperCase() : '—',
          barcode: code,
          produk: 'Ketik kode NIE (mis. DBL...) atau nama obat pada kemasan',
          zat: '—',
          golongan: 'Perlu pengecekan NIE kemasan / portal BPOM',
          detail: '—',
          note: '',
        });
      }
    } finally {
      setBpomBusy(false);
    }
  };

  const items = records(data);
  const infoStatus = data?.information_status;
  const productHits = knowledgeRes?.items || [];

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.Medications }}
      eyebrow="AMBATUFIT / INFORMASI OBAT & BPOM"
      title="INFORMASI OBAT"
      subtitle={
        assessmentId
          ? 'Informasi obat bebas yang sesuai dengan hasil pemeriksaan gejala Anda'
          : 'Cari kegunaan obat, peringatan, serta periksa kode barcode & izin edar BPOM'
      }
    >
      <SafetyNotice level="review_recommended" message={t('medication.disclaimer')} />
      {!assessmentId && (
        <Card dark>
          <TechnicalLabel dark>CEK BPOM & SCAN BARCODE OBAT</TechnicalLabel>
          <Text style={[styles.cardTitle, { color: tokens.color.textOnDark }]}>
            Periksa Kemasan & Nomor Izin Edar BPOM
          </Text>
          <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
            Pindai atau masukkan angka barcode (EAN-13) maupun Nomor Izin Edar (NIE) yang tertera pada
            kemasan obat untuk memeriksa golongan dan keterangannya.
          </Text>
          <PrimaryButton
            title={scannerOpen ? 'Tutup Pemindai Barcode' : 'Scan Barcode Kemasan Obat'}
            onPress={() => setScannerOpen((v) => !v)}
          />
          {scannerOpen && (
            <View style={{ gap: 10, marginTop: 8 }}>
              <CameraBarcodeScanner
                onScanned={(code) => {
                  setScannerOpen(false);
                  checkBpomCode(code);
                }}
              />
              <TextField
                dark
                label="Atau Masukkan Nomor Barcode / Izin Edar BPOM Secara Manual"
                value={barcodeText}
                onChangeText={setBarcodeText}
                placeholder="Contoh: 8999900010114 atau DBL202600101A1"
              />
              <PrimaryButton
                title={bpomBusy ? 'Memeriksa Kode & Produk...' : 'Periksa Kode BPOM'}
                onPress={() => checkBpomCode(barcodeText)}
                loading={bpomBusy}
              />
              <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
                Atau pilih contoh pindai cepat kemasan obat berikut:
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {BPOM_SCAN_PRESETS.map((p) => (
                  <Pressable
                    key={p.barcode}
                    onPress={() => checkBpomCode(p.barcode, p)}
                    style={{
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: tokens.radius.sm,
                      backgroundColor: tokens.color.surface,
                    }}
                  >
                    <Text style={{ fontSize: 13, color: tokens.color.text }}>
                      {p.produk.split(' ')[0]} ({p.barcode.slice(-4)})
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          {bpomResult && (
            <View style={{ marginTop: 10, gap: 8 }}>
              <SimpleTable
                headers={['Data Produk BPOM', 'Keterangan']}
                rows={[
                  ['Status Cek', bpomResult.status],
                  ['Nomor Izin Edar (NIE)', bpomResult.nie],
                  ['Kode Barcode', bpomResult.barcode],
                  ['Nama Produk', bpomResult.produk],
                  ['Kandungan Aktif', bpomResult.zat],
                  ['Golongan Obat', bpomResult.golongan],
                  ...(bpomResult.detail && bpomResult.detail !== '—'
                    ? [['Asal / Detail Kode', bpomResult.detail]]
                    : []),
                  ...(bpomResult.note ? [['Catatan Keamanan', bpomResult.note]] : []),
                ]}
              />
              <SecondaryButton
                dark
                title="Verifikasi Resmi di cekbpom.pom.go.id"
                onPress={() => Linking.openURL('https://cekbpom.pom.go.id').catch(() => {})}
              />
            </View>
          )}
        </Card>
      )}
      {!assessmentId && (
        <Card>
          <TechnicalLabel>FILTER CEPAT KELUHAN (1-TAP)</TechnicalLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {MEDICATION_QUICK_FILTERS.map((f) => {
              const selected = activeFilter === f.label;
              return (
                <Pressable
                  key={f.label}
                  onPress={() => {
                    setActiveFilter(f.label);
                    setQuery(f.q);
                    setIndication(f.ind);
                  }}
                  style={{
                    paddingVertical: 6,
                    paddingHorizontal: 10,
                    borderRadius: tokens.radius.sm,
                    borderWidth: 1,
                    borderColor: selected ? tokens.color.text : tokens.color.border,
                    backgroundColor: selected
                      ? tokens.color.warningBackground
                      : tokens.color.surface,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: fontFamilies.bodySemiBold,
                      fontSize: 12,
                      color: tokens.color.text,
                    }}
                  >
                    {selected ? `✓ ${f.label}` : f.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label="Cari obat (nama obat, merek, kandungan aktif, atau keluhan)"
            value={query}
            onChangeText={(txt) => {
              setActiveFilter('');
              setQuery(txt);
            }}
            placeholder="Contoh: parasetamol, promag, panadol, maag, batuk"
          />
          <TextField
            label="Filter keluhan umum · opsional"
            value={indication}
            onChangeText={setIndication}
            placeholder="Contoh: demam, sakit kepala ringan"
          />
          <SecondaryButton title="Cari informasi obat" onPress={() => load()} />
          {knowledgeRes?.corrected_query ? (
            <Text style={styles.bodySmall}>
              Menampilkan hasil yang mirip dengan: {knowledgeRes.corrected_query}
            </Text>
          ) : null}
        </Card>
      )}
      <DataState loading={loading} error={error} reload={() => load()} />
      {!loading && !error && infoStatus === 'restricted' && (
        <>
          <MedicationSafetyNotice
            status="restricted"
            message={data?.message || t('medications.restricted')}
          />
          <PrimaryButton
            title="Konsultasi Dokter / Profesional"
            onPress={() => navigation.navigate(ROUTES.Professionals, { assessment_id: assessmentId })}
          />
        </>
      )}
      {!loading && !error && infoStatus === 'unavailable' && !productHits.length && !knowledgeLoading && (
        <ScreenState
          title="Informasi obat belum tersedia"
          message={data?.message || t('medications.unavailable')}
          action="Muat ulang"
          onPress={() => load()}
        />
      )}
      {!loading && !error && infoStatus === 'available' && !items.length && !productHits.length && !knowledgeLoading && (
        <ScreenState
          title="Tidak ada hasil cocok"
          message={data?.message || t('medications.empty')}
        />
      )}
      {!loading &&
        !error &&
        infoStatus === 'available' &&
        items.map((item) => {
          const matchedAllergies = findMatchedAllergies(
            `${item.display_name} ${item.active_ingredient}`,
            userAllergies,
          );
          return (
            <View key={item.id} style={{ gap: 4 }}>
              {matchedAllergies.length > 0 && (
                <SafetyNotice
                  level="urgent"
                  message={`Peringatan Alergi: Obat ini terkait dengan alergi "${matchedAllergies.join(', ')}" pada profil Anda. Konsultasikan ke dokter/apoteker sebelum menggunakan.`}
                />
              )}
              <MedicationInformationCard
                item={item}
                onPress={() =>
                  navigation.navigate(ROUTES.MedicationDetail, {
                    medication_id: item.id,
                    medication_item: item,
                  })
                }
              />
            </View>
          );
        })}
      {!assessmentId && !knowledgeLoading && productHits.length > 0 && (
        <>
          <TechnicalLabel>REFERENSI INFORMASI OBAT</TechnicalLabel>
          {productHits.map((prod) => (
            <Pressable
              key={prod.id}
              onPress={() =>
                navigation.navigate(ROUTES.MedicationDetail, {
                  medication_id: prod.id,
                  product_item: prod,
                })
              }
            >
              <Card>
                <TechnicalLabel>
                  {String(prod.registration_number || '').startsWith('DBL')
                    ? 'OBAT BEBAS • REFERENSI BPOM'
                    : String(prod.registration_number || '').startsWith('DTL')
                      ? 'OBAT BEBAS TERBATAS • REFERENSI BPOM'
                      : String(prod.registration_number || '').startsWith('GKL')
                        ? 'OBAT KERAS (WAJIB RESEP DOKTER)'
                        : 'REFERENSI OBAT INTERNASIONAL'}
                </TechnicalLabel>
                <Text style={styles.cardTitle}>{prod.product_name}</Text>
                <Text style={styles.bodySmall}>
                  Nama Generik: {prod.generic_name || '—'} · Zat aktif:{' '}
                  {(prod.active_ingredients || []).join(', ')}
                </Text>
                <Text style={styles.bodySmall}>
                  Izin Edar / Kode: {prod.registration_number || '—'} · Barcode:{' '}
                  {prod.product_code || '—'}
                </Text>
                <Text style={styles.link}>Lihat kegunaan, peringatan & detail ›</Text>
              </Card>
            </Pressable>
          ))}
        </>
      )}
    </Page>
  );
}


export default MedicationsScreen;
