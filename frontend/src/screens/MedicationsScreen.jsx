import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { t } from '../theme/copy';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  AccordionSection,
  CameraBarcodeScanner,
  Card,
  DosageFormVisual,
  InfoList,
  MedicationCategoryMark,
  MedicationInformationCard,
  MedicationSafetyNotice,
  PrimaryButton,
  SafetyNotice,
  ScreenState,
  SecondaryButton,
  TechnicalLabel,
  TextField,
  uiStyles as styles,
} from '../components/UI';
import {
  BPOM_SCAN_PRESETS,
  DataState,
  Page,
  findMatchedAllergies,
  getError,
  records,
} from './screenHelpers';

const MEDICATION_QUICK_FILTERS = [
  { label: 'Semua', q: '', ind: '' },
  { label: 'Demam & Nyeri', q: 'parasetamol', ind: '' },
  { label: 'Batuk', q: 'batuk', ind: '' },
  { label: 'Alergi', q: 'alergi', ind: '' },
  { label: 'Maag / Lambung', q: 'maag', ind: '' },
  { label: 'Diare', q: 'diare', ind: '' },
  { label: 'Pegal Otot', q: 'pegal', ind: '' },
  { label: 'Vitamin', q: 'vitamin', ind: '' },
];

const CATEGORY_FILTERS = [
  { key: 'all', label: 'Semua Golongan' },
  { key: 'obat_bebas', label: 'Obat Bebas', category: 'obat_bebas' },
  { key: 'obat_bebas_terbatas', label: 'Obat Bebas Terbatas', category: 'obat_bebas_terbatas' },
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
    if (p2 === 'B') golongan = 'Obat Bebas (Lingkaran Hijau)';
    else if (p2 === 'T') golongan = 'Obat Bebas Terbatas (Lingkaran Biru)';
    else if (p2 === 'K') golongan = 'Obat Keras (Lingkaran Merah — Wajib Resep Dokter)';
    else if (p2 === 'N') golongan = 'Narkotika (Pengawasan Ketat Dokter)';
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
  const [bypassAssessment, setBypassAssessment] = useState(false);
  const assessmentId = bypassAssessment ? undefined : route?.params?.assessment_id;
  const allowFallbackOtc = Boolean(route?.params?.fallback_otc) && !bypassAssessment;

  useEffect(() => {
    setBypassAssessment(false);
  }, [route?.params?.assessment_id]);
  const [fallbackOtcItems, setFallbackOtcItems] = useState([]);
  const [query, setQuery] = useState('');
  const [indication, setIndication] = useState('');
  const [activeFilter, setActiveFilter] = useState('Semua');
  const [categoryFilter, setCategoryFilter] = useState('all');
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
      if (
        assessmentId &&
        allowFallbackOtc &&
        (res?.information_status === 'restricted' ||
          (res?.information_status === 'available' && !(res?.items || []).length))
      ) {
        try {
          const otcRes = await ApiService.medications.search({ query: '', indication: '' });
          const gentleOtc = records(otcRes).filter((m) => m?.category === 'obat_bebas');
          setFallbackOtcItems(gentleOtc);
        } catch {
          setFallbackOtcItems([]);
        }
      } else {
        setFallbackOtcItems([]);
      }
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
            const nieParsed = parseBpomNie(live.nie && live.nie !== '—' ? live.nie : code);
            setBpomResult({
              status: live.status || 'Status diperiksa',
              nie: nieParsed?.code || live.nie || '—',
              barcode:
                live.barcode && live.barcode !== '—'
                  ? `${live.barcode}${live.gs1_origin && live.gs1_origin !== '—' ? ` (${live.gs1_origin})` : ''}`
                  : code,
              produk: live.product_name || '—',
              zat: Array.isArray(live.active_ingredients)
                ? live.active_ingredients.join(', ') || '—'
                : live.active_ingredients || '—',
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
              ? 'Obat Bebas (Lingkaran Hijau)'
              : String(foundProd.registration_number || '').startsWith('DTL')
                ? 'Obat Bebas Terbatas (Lingkaran Biru)'
                : 'Obat Keras / Pengawasan Dokter'),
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

  const rawItems = records(data);
  const items =
    categoryFilter === 'all'
      ? rawItems
      : rawItems.filter((item) => item?.category === categoryFilter);
  const infoStatus = data?.information_status;
  const productHits = knowledgeRes?.items || [];

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.Medications }}
      title="Informasi Obat"
    >
      {infoStatus !== 'restricted' ? (
        <SafetyNotice level="review_recommended" message={t('medication.disclaimer')} />
      ) : null}
      {!assessmentId && (
        <Card style={{ gap: 12 }}>
          <View style={{ gap: 4 }}>
            <TechnicalLabel>PINTASAN KELUHAN RINGAN</TechnicalLabel>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Pilih keluhan umum untuk langsung menyaring referensi Obat Bebas & Obat Bebas Terbatas.
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {MEDICATION_QUICK_FILTERS.map((f) => {
              const selected = activeFilter === f.label;
              return (
                <Pressable
                  key={f.label}
                  accessibilityRole="button"
                  onPress={() => {
                    setActiveFilter(f.label);
                    setQuery(f.q);
                    setIndication(f.ind);
                  }}
                  style={{
                    minHeight: 40,
                    justifyContent: 'center',
                    paddingVertical: 7,
                    paddingHorizontal: 13,
                    borderRadius: tokens.radius.pill,
                    borderWidth: 1,
                    borderColor: selected ? tokens.color.accent : tokens.color.border,
                    backgroundColor: selected
                      ? tokens.color.accentBackground
                      : tokens.color.surface,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: fontFamilies.bodySemiBold,
                      fontSize: 13,
                      color: selected ? tokens.color.accent : tokens.color.text,
                    }}
                  >
                    {selected ? `✓ ${f.label}` : f.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: tokens.color.grid,
              paddingTop: 10,
              gap: 8,
            }}
          >
            <TechnicalLabel>GOLONGAN OBAT</TechnicalLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CATEGORY_FILTERS.map((cf) => {
                const selected = categoryFilter === cf.key;
                return (
                  <Pressable
                    key={cf.key}
                    accessibilityRole="button"
                    onPress={() => setCategoryFilter(cf.key)}
                    style={{
                      minHeight: 38,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingVertical: 6,
                      paddingHorizontal: 12,
                      borderRadius: tokens.radius.pill,
                      borderWidth: 1,
                      borderColor: selected ? tokens.color.accent : tokens.color.border,
                      backgroundColor: selected
                        ? tokens.color.accentBackground
                        : tokens.color.surface,
                    }}
                  >
                    {cf.category ? <MedicationCategoryMark category={cf.category} size={13} /> : null}
                    <Text
                      style={{
                        fontFamily: fontFamilies.bodySemiBold,
                        fontSize: 13,
                        color: selected ? tokens.color.accent : tokens.color.text,
                      }}
                    >
                      {cf.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: tokens.color.grid,
              paddingTop: 10,
              gap: 8,
            }}
          >
            <TextField
              label="Cari nama obat atau keluhan"
              value={query}
              onChangeText={(txt) => {
                setActiveFilter('');
                setQuery(txt);
              }}
              placeholder="Contoh: parasetamol, maag, batuk"
            />
            <SecondaryButton title="Cari informasi obat" onPress={() => load()} />
          </View>
          {knowledgeRes?.corrected_query ? (
            <Text style={styles.bodySmall}>
              Hasil mirip: {knowledgeRes.corrected_query}
            </Text>
          ) : null}
        </Card>
      )}
      {!assessmentId && (
        <AccordionSection
          title="Panduan Penanda Golongan Obat"
          summary="Pahami arti lingkaran hijau, biru, dan batas edukasi aplikasi"
        >
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ marginTop: 3 }}>
                <MedicationCategoryMark category="obat_bebas" size={16} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.body, { fontFamily: fontFamilies.bodySemiBold, marginTop: 0 }]}>
                  Obat Bebas (Lingkaran Hijau)
                </Text>
                <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                  Dapat diperoleh tanpa resep untuk keluhan ringan. Tetap perhatikan aturan pakai di kemasan.
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ marginTop: 3 }}>
                <MedicationCategoryMark category="obat_bebas_terbatas" size={16} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.body, { fontFamily: fontFamilies.bodySemiBold, marginTop: 0 }]}>
                  Obat Bebas Terbatas (Lingkaran Biru)
                </Text>
                <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                  Dapat diperoleh tanpa resep, namun memiliki peringatan khusus dan perlu perhatian efek samping.
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ marginTop: 3 }}>
                <MedicationCategoryMark registrationNumber="DKL0000000000A1" size={16} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.body, { fontFamily: fontFamilies.bodySemiBold, marginTop: 0 }]}>
                  Obat Keras (Lingkaran Merah)
                </Text>
                <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                  Wajib resep dokter dan tidak direkomendasikan secara mandiri di aplikasi ini.
                </Text>
              </View>
            </View>
          </View>
        </AccordionSection>
      )}
      {!assessmentId && (
        <AccordionSection
          title="Cek BPOM & Scan Barcode"
          summary="Periksa nomor izin edar (NIE) atau barcode kemasan"
        >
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
                label="Nomor Barcode atau Izin Edar BPOM"
                value={barcodeText}
                onChangeText={setBarcodeText}
                placeholder="Contoh: 8999900010114 atau DBL202600101A1"
              />
              <PrimaryButton
                title={bpomBusy ? 'Memeriksa Kode...' : 'Periksa Kode BPOM'}
                onPress={() => checkBpomCode(barcodeText)}
                loading={bpomBusy}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {BPOM_SCAN_PRESETS.map((p) => (
                  <Pressable
                    key={p.barcode}
                    accessibilityRole="button"
                    onPress={() => checkBpomCode(p.barcode, p)}
                    style={{
                      minHeight: 44,
                      justifyContent: 'center',
                      paddingVertical: 8,
                      paddingHorizontal: 12,
                      borderRadius: tokens.radius.sm,
                      borderWidth: 1,
                      borderColor: tokens.color.border,
                      backgroundColor: tokens.color.background,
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
              <InfoList
                items={[
                  { label: 'Status Cek', value: bpomResult.status },
                  { label: 'Nomor Izin Edar (NIE)', value: bpomResult.nie },
                  { label: 'Kode Barcode', value: bpomResult.barcode },
                  { label: 'Nama Produk', value: bpomResult.produk },
                  { label: 'Kandungan Aktif', value: bpomResult.zat },
                  { label: 'Golongan Obat', value: bpomResult.golongan },
                  bpomResult.detail && bpomResult.detail !== '—'
                    ? { label: 'Detail Kode', value: bpomResult.detail }
                    : null,
                  bpomResult.note ? { label: 'Catatan', value: bpomResult.note } : null,
                ]}
              />
              <SecondaryButton
                title="Verifikasi di cekbpom.pom.go.id"
                onPress={() => Linking.openURL('https://cekbpom.pom.go.id').catch(() => {})}
              />
            </View>
          )}
        </AccordionSection>
      )}
      <DataState loading={loading && !data} error={error} reload={() => load()} />
      {loading && data ? (
        <Text style={[styles.bodySmall, { marginTop: 0 }]}>Memperbarui daftar informasi obat...</Text>
      ) : null}
      {!loading && !error && infoStatus === 'available' && items.length > 0 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.sectionTitle}>
            {query.trim() ? 'Hasil pencarian' : 'Katalog obat bebas'}
          </Text>
          <TechnicalLabel>{items.length} obat</TechnicalLabel>
        </View>
      ) : null}
      {!loading && !error && infoStatus === 'restricted' && (
        <>
          <MedicationSafetyNotice
            status="restricted"
            message={data?.message || t('medications.restricted')}
          />
          {fallbackOtcItems.length > 0 ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.sectionTitle}>Referensi Obat Bebas (Ringan)</Text>
                <TechnicalLabel>{fallbackOtcItems.length} obat</TechnicalLabel>
              </View>
              <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                Hanya menampilkan referensi golongan Obat Bebas (lingkaran hijau, bukan obat keras). Tetap baca aturan pakai dan konsultasikan ke dokter bila keluhan berlanjut.
              </Text>
              {fallbackOtcItems.map((item) => {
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
            </>
          ) : (
            <Card compact style={{ gap: 8 }}>
              <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                Langkah aman sebelum menggunakan obat
              </Text>
              <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                • Hindari minum obat bebas tanpa anjuran dokter untuk keluhan dengan tanda perhatian ini.
              </Text>
              <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                • Siapkan daftar keluhan, durasi, serta riwayat alergi obat saat berkonsultasi.
              </Text>
              <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                • Jika gejala memburuk atau muncul tanda darurat, segera ke fasilitas kesehatan terdekat.
              </Text>
            </Card>
          )}
          <PrimaryButton
            title="Konsultasi Dokter / Profesional"
            onPress={() => navigation.navigate(ROUTES.Professionals, { assessment_id: assessmentId })}
          />
          <SecondaryButton
            title="Buka Katalog Umum Obat Bebas"
            onPress={() => {
              setBypassAssessment(true);
              setFallbackOtcItems([]);
              setQuery('');
              setIndication('');
              setActiveFilter('Semua');
            }}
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
        fallbackOtcItems.length > 0 ? (
          <View style={{ gap: 10 }}>
            <SafetyNotice
              level="info"
              message="Belum ada obat khusus untuk penilaian ini. Berikut referensi obat bebas (OTC) umum yang dapat dibaca."
            />
            {fallbackOtcItems.map((item) => {
              const matchedAllergies = findMatchedAllergies(
                `${item.display_name} ${item.active_ingredient}`,
                userAllergies,
              );
              return (
                <View key={item.id} style={{ gap: 4 }}>
                  {matchedAllergies.length > 0 && (
                    <SafetyNotice
                      level="urgent"
                      message={`Peringatan Alergi: Obat ini terkait dengan alergi "${matchedAllergies.join(', ')}" pada profil Anda.`}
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
          </View>
        ) : (
          <ScreenState
            title="Tidak ada hasil cocok"
            message={
              categoryFilter !== 'all' && rawItems.length > 0
                ? 'Tidak ada obat pada golongan yang dipilih untuk pencarian ini.'
                : data?.message || t('medications.empty')
            }
            action={categoryFilter !== 'all' && rawItems.length > 0 ? 'Tampilkan semua golongan' : undefined}
            onPress={
              categoryFilter !== 'all' && rawItems.length > 0
                ? () => setCategoryFilter('all')
                : undefined
            }
          />
        )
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
      {!assessmentId && !knowledgeLoading && productHits.length > 0 && (() => {
        const filteredProductHits = productHits.filter((prod) => {
          if (categoryFilter === 'all') return true;
          const reg = String(prod.registration_number || '').toUpperCase();
          if (categoryFilter === 'obat_bebas') return reg.startsWith('DBL');
          if (categoryFilter === 'obat_bebas_terbatas') return reg.startsWith('DTL');
          return true;
        });
        if (!filteredProductHits.length) return null;
        return (
          <>
            <TechnicalLabel>Referensi Informasi Obat</TechnicalLabel>
            {filteredProductHits.map((prod) => {
              const reg = String(prod.registration_number || '').toUpperCase();
              const categoryLabel = reg.startsWith('DBL')
                ? 'Obat Bebas · Referensi BPOM'
                : reg.startsWith('DTL')
                  ? 'Obat Bebas Terbatas · Referensi BPOM'
                  : reg.startsWith('DKL') || reg.startsWith('GKL')
                    ? 'Obat Keras (Wajib Resep Dokter)'
                    : 'Referensi Obat Internasional';
              const activeIngredients = Array.isArray(prod.active_ingredients)
                ? prod.active_ingredients.filter(Boolean).join(', ')
                : prod.active_ingredients || '';
              const matchedAllergies = findMatchedAllergies(
                `${prod.product_name || ''} ${prod.generic_name || ''} ${activeIngredients}`,
                userAllergies,
              );
              return (
                <View key={prod.id} style={{ gap: 4 }}>
                  {matchedAllergies.length > 0 && (
                    <SafetyNotice
                      level="urgent"
                      message={`Peringatan Alergi: Produk ini terkait dengan alergi "${matchedAllergies.join(', ')}" pada profil Anda. Konsultasikan ke dokter/apoteker sebelum menggunakan.`}
                    />
                  )}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      navigation.navigate(ROUTES.MedicationDetail, {
                        medication_id: prod.id,
                        product_item: prod,
                      })
                    }
                  >
                    <Card>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <MedicationCategoryMark registrationNumber={prod.registration_number} size={14} />
                        <TechnicalLabel>{categoryLabel}</TechnicalLabel>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <DosageFormVisual
                          dosageForm={prod.dosage_form}
                          name={prod.product_name}
                          size={48}
                        />
                        <Text style={[styles.cardTitle, { flex: 1, marginTop: 0 }]}>{prod.product_name}</Text>
                      </View>
                      <InfoList
                        items={[
                          prod.generic_name ? { label: 'Nama Generik', value: prod.generic_name } : null,
                          activeIngredients ? { label: 'Zat Aktif', value: activeIngredients } : null,
                          prod.registration_number
                            ? { label: 'Nomor Izin Edar', value: prod.registration_number }
                            : null,
                          prod.product_code ? { label: 'Barcode', value: prod.product_code } : null,
                        ]}
                      />
                      <Text style={styles.link}>Lihat kegunaan, peringatan & detail ›</Text>
                    </Card>
                  </Pressable>
                </View>
              );
            })}
          </>
        );
      })()}
    </Page>
  );
}


export default MedicationsScreen;
