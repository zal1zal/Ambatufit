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

export function PartnerScreen({ navigation, route, type }) {
  const nutrition = type === 'nutrition';
  const [query, setQuery] = useState(''),
    [city, setCity] = useState(''),
    [selectedGymId, setSelectedGymId] = useState(null),
    [userLocation, setUserLocation] = useState(null),
    [locBusy, setLocBusy] = useState(false),
    [locNote, setLocNote] = useState(''),
    [userAllergies, setUserAllergies] = useState([]);
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);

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
  const load = async (q = query, c = city, loc = userLocation) => {
    setLoading(true);
    setError('');
    setData(null);
    try {
      setData(
        await (nutrition
          ? ApiService.integration.nutritionFoods(q)
          : ApiService.integration.fitnessGyms(
              c,
              loc ? { latitude: loc.latitude, longitude: loc.longitude, radius_km: 15 } : {},
            )),
      );
    } catch (e) {
      setError(getError(e));
    } finally {
      setLoading(false);
    }
  };
  const detectLocation = async () => {
    setLocBusy(true);
    setLocNote('');
    try {
      const coords = await getCurrentUserLocation();
      setUserLocation(coords);
      setLocNote(`Lokasi aktif: ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`);
      await load(query, '', coords);
    } catch (e) {
      setLocNote(e?.message || 'Lokasi tidak dapat diakses.');
    } finally {
      setLocBusy(false);
    }
  };
  useEffect(() => {
    load('', '', null);
  }, []);
  const rawItems = records(data);
  const items = !nutrition && userLocation
    ? [...rawItems].sort((a, b) => {
        const da = haversineKm(userLocation.latitude, userLocation.longitude, a.latitude, a.longitude) ?? 999999;
        const db = haversineKm(userLocation.latitude, userLocation.longitude, b.latitude, b.longitude) ?? 999999;
        return da - db;
      })
    : rawItems;
  const provider = nutrition ? 'AMBATUNOUTRISH' : 'AMBATUMOVE';
  return (
    <Page
      navigation={navigation}
      route={route}
      title={nutrition ? 'INFORMASI NUTRISI' : 'FASILITAS KEBUGARAN'}
      subtitle={
        nutrition
          ? 'Data makanan & gizi dari API AmbatuNoutrish.'
          : 'Peta & direktori fasilitas kebugaran terdekat dari API AmbatuMove.'
      }
    >
      <TextField
        label={nutrition ? 'Cari makanan' : 'Kota / Lokasi'}
        value={nutrition ? query : city}
        onChangeText={nutrition ? setQuery : setCity}
        placeholder={nutrition ? 'Nama makanan (mis. susu, ayam)' : 'Contoh: Bandung, Jakarta'}
      />
      {!nutrition && (
        <View style={{ gap: 8 }}>
          <PrimaryButton
            title={locBusy ? 'Mendeteksi lokasi...' : 'Gunakan Lokasi Saya Saat Ini'}
            onPress={detectLocation}
            loading={locBusy}
          />
          {locNote ? <Text style={styles.bodySmall}>{locNote}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[
              ['', 'Semua'],
              ['Bandung', 'Bandung'],
              ['Jakarta', 'Jakarta'],
            ].map(([val, label]) => (
              <SecondaryButton
                key={label}
                title={label}
                onPress={() => {
                  setCity(val);
                  setUserLocation(null);
                  setLocNote('');
                  load(query, val, null);
                }}
              />
            ))}
          </View>
        </View>
      )}
      <SecondaryButton title="Cari" onPress={() => load()} />
      <TechnicalLabel>{nutrition ? 'Sumber: AmbatuNoutrish' : 'Sumber: AmbatuMove'}</TechnicalLabel>
      <DataState loading={loading} error={error} reload={() => load()} />
      {!loading && !error && (
        <ServiceStatusNotice
          provider={provider}
          status={data?.provider_status || 'not_configured'}
        />
      )}
      {!loading && !error && !items.length && data?.provider_status === 'available' && (
        <View style={{ gap: 8 }}>
          <Text style={styles.bodySmall}>
            {nutrition
              ? 'Belum ada produk makanan yang sesuai dengan kata kunci tersebut.'
              : 'Belum ada fasilitas gym mitra untuk filter lokasi tersebut.'}
          </Text>
          {!nutrition && (city || userLocation) ? (
            <SecondaryButton
              title="Tampilkan Semua Lokasi Gym Mitra"
              onPress={() => {
                setCity('');
                setUserLocation(null);
                setLocNote('');
                load(query, '', null);
              }}
            />
          ) : null}
        </View>
      )}
      {!loading && !error && data?.provider_status !== 'available' && (
        <SecondaryButton title="Coba lagi" onPress={() => load()} />
      )}
      {!nutrition && !loading && !error && items.length > 0 && (
        <GymMapCard
          gyms={items}
          selectedId={selectedGymId}
          userLocation={userLocation}
          onSelect={(id) => setSelectedGymId(id)}
        />
      )}
      {items.map((x) => {
        const hasCoords =
          typeof x.latitude === 'number' &&
          Number.isFinite(x.latitude) &&
          typeof x.longitude === 'number' &&
          Number.isFinite(x.longitude);
        const distKm =
          !nutrition && hasCoords && userLocation
            ? haversineKm(userLocation.latitude, userLocation.longitude, x.latitude, x.longitude)
            : null;
        const isSelected = !nutrition && selectedGymId === x.id;
        return (
          <Card key={x.id} style={isSelected ? { borderColor: tokens.color.text } : {}}>
            <TechnicalLabel>{nutrition ? 'DATA NUTRISI' : 'FASILITAS KEBUGARAN'}</TechnicalLabel>
            <Text style={styles.cardTitle}>{x.name}</Text>
            {nutrition ? (
              <>
                {findMatchedAllergies(x.name, userAllergies).length > 0 && (
                  <SafetyNotice
                    level="urgent"
                    message={`Peringatan Alergi: Produk ini berpotensi mengandung "${findMatchedAllergies(x.name, userAllergies).join(', ')}" sesuai profil Anda.`}
                  />
                )}
                <Text style={styles.body}>Energi: {x.calories_kcal ?? '—'} kkal</Text>
                <Text style={styles.bodySmall}>
                  Protein {x.protein_g ?? '—'} g · Karbohidrat {x.carbs_g ?? '—'} g · Lemak{' '}
                  {x.fat_g ?? '—'} g
                </Text>
                <ProviderAttribution>Sumber: AmbatuNoutrish</ProviderAttribution>
              </>
            ) : (
              <>
                <Text style={styles.body}>{x.address || 'Alamat tidak tersedia'}</Text>
                {distKm !== null ? (
                  <Text style={[styles.bodySmall, { color: tokens.color.accent }]}>
                    Jarak: sekitar {distKm} km dari lokasi Anda
                  </Text>
                ) : null}
                {hasCoords ? (
                  <Text style={styles.bodySmall}>
                    Koordinat: {x.latitude.toFixed(5)}, {x.longitude.toFixed(5)}
                  </Text>
                ) : null}
                {Array.isArray(x.facilities) && x.facilities.length > 0 ? (
                  <Text style={styles.bodySmall}>Fasilitas: {x.facilities.join(' · ')}</Text>
                ) : null}
                {x.opening_hours ? (
                  <Text style={styles.bodySmall}>Jam operasional: {x.opening_hours}</Text>
                ) : null}
                {Array.isArray(x.class_schedule) && x.class_schedule.length > 0 ? (
                  <Text style={styles.bodySmall}>Kelas: {x.class_schedule.join(' · ')}</Text>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  {hasCoords && (
                    <SecondaryButton
                      title="Tandai di Peta"
                      onPress={() => setSelectedGymId(x.id)}
                    />
                  )}
                  <SecondaryButton
                    title="Buka di Google Maps"
                    onPress={() => openGymInMaps(x)}
                  />
                </View>
                <ProviderAttribution>Sumber: AmbatuMove</ProviderAttribution>
              </>
            )}
          </Card>
        );
      })}
    </Page>
  );
}

export default PartnerScreen;
