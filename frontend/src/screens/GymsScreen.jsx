import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  GymMapCard,
  getCurrentUserLocation,
  haversineKm,
  openGymInMaps,
} from '../components/GymMapCard';
import {
  Card,
  PrimaryButton,
  ProviderAttribution,
  SecondaryButton,
  StatusBadge,
  TextField,
  TechnicalLabel,
  uiStyles as styles,
} from '../components/UI';
import { DataState, Page, getError } from './screenHelpers';

const PAGE_SIZE = 10;
const RADIUS_OPTIONS = [5, 10, 15];

function formatFacilityName(f) {
  if (!f) return '';
  if (typeof f === 'string') return f;
  return f.label || f.name || f.code || f.slug || String(f.id || '');
}

function formatGymAddress(gym) {
  if (!gym) return 'Alamat belum tersedia';
  if (typeof gym.address === 'string' && gym.address.trim()) return gym.address;
  if (gym.address && typeof gym.address === 'object') {
    const parts = [gym.address.street, gym.address.city, gym.address.region]
      .filter((v) => typeof v === 'string' && v.trim());
    if (parts.length) return parts.join(', ');
  }
  return gym.city || 'Alamat belum tersedia';
}

function getGymCoords(gym) {
  const lat = gym?.latitude ?? gym?.location?.latitude ?? null;
  const lng = gym?.longitude ?? gym?.location?.longitude ?? null;
  const valid =
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    typeof lng === 'number' &&
    Number.isFinite(lng);
  return valid ? { latitude: lat, longitude: lng } : null;
}

function formatFlexibleField(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' ? item : item?.name || JSON.stringify(item)))
      .filter(Boolean)
      .join(' · ');
  }
  if (typeof val === 'object') {
    return Object.entries(val)
      .filter(([, v]) => v != null && v !== '')
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join(' · ');
  }
  return String(val);
}

export function GymsScreen({ navigation, route }) {
  const [query, setQuery] = useState('');
  const [equipment, setEquipment] = useState('');
  const [selectedFacility, setSelectedFacility] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [radiusKm, setRadiusKm] = useState(5);
  const [filterOpen, setFilterOpen] = useState(false);

  const [facilities, setFacilities] = useState([]);
  const [gyms, setGyms] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [userLocation, setUserLocation] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locNote, setLocNote] = useState('');

  const [selectedGymId, setSelectedGymId] = useState(null);
  const [gymDetail, setGymDetail] = useState(null);
  const [gymDetailFacilities, setGymDetailFacilities] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    let alive = true;
    ApiService.move
      ?.facilities?.()
      .then((res) => {
        if (alive && Array.isArray(res?.data)) setFacilities(res.data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const loadGyms = async ({
    q = query,
    fac = selectedFacility,
    eq = equipment,
    verified = verifiedOnly,
    rad = radiusKm,
    loc = userLocation,
    offset = 0,
    append = false,
  } = {}) => {
    if (append) setLoadingMore(true);
    else {
      setLoading(true);
      setError('');
    }
    try {
      const res = await ApiService.move.gyms({
        q: q.trim() || undefined,
        latitude: loc?.latitude,
        longitude: loc?.longitude,
        radius_km: loc ? rad : undefined,
        facility: fac || undefined,
        equipment: eq.trim() || undefined,
        verification_status: verified ? 'verified' : undefined,
        limit: PAGE_SIZE,
        offset,
      });
      const list = Array.isArray(res?.data) ? res.data : [];
      setGyms((prev) => (append ? [...prev, ...list] : list));
      setPagination(res?.meta?.pagination || null);
    } catch (e) {
      if (!append) setGyms([]);
      setError(getError(e));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    loadGyms({ offset: 0, append: false });
  }, []);

  const openDetail = async (gym) => {
    const id = gym.id;
    if (selectedGymId === id) {
      setSelectedGymId(null);
      setGymDetail(null);
      setGymDetailFacilities([]);
      setDetailError('');
      return;
    }
    setSelectedGymId(id);
    setGymDetail(gym);
    setGymDetailFacilities(Array.isArray(gym.facilities) ? gym.facilities : []);
    setDetailLoading(true);
    setDetailError('');
    try {
      const [detailRes, facRes] = await Promise.allSettled([
        ApiService.move.gymDetail(id),
        ApiService.move.gymFacilities(id),
      ]);
      if (detailRes.status === 'fulfilled' && detailRes.value?.data) {
        setGymDetail(detailRes.value.data);
      }
      if (facRes.status === 'fulfilled' && Array.isArray(facRes.value?.data)) {
        setGymDetailFacilities(facRes.value.data);
      }
      if (detailRes.status === 'rejected' && facRes.status === 'rejected') {
        setDetailError(getError(detailRes.reason));
      }
    } catch (e) {
      setDetailError(getError(e));
    } finally {
      setDetailLoading(false);
    }
  };

  const detectLocation = async () => {
    setLocBusy(true);
    setLocNote('');
    try {
      const coords = await getCurrentUserLocation();
      setUserLocation(coords);
      setLocNote(`Lokasi aktif: ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`);
      await loadGyms({ loc: coords, offset: 0, append: false });
    } catch (e) {
      setLocNote(e?.message || 'Lokasi tidak dapat diakses.');
    } finally {
      setLocBusy(false);
    }
  };

  const resetFilters = () => {
    setQuery('');
    setEquipment('');
    setSelectedFacility('');
    setVerifiedOnly(false);
    setRadiusKm(5);
    setUserLocation(null);
    setLocNote('');
    loadGyms({ q: '', fac: '', eq: '', verified: false, rad: 5, loc: null, offset: 0, append: false });
  };

  const activeFilterCount =
    (selectedFacility ? 1 : 0) +
    (equipment.trim() ? 1 : 0) +
    (userLocation ? 1 : 0);

  const hasMore = Boolean(
    pagination?.has_more ||
      (typeof pagination?.total === 'number' && gyms.length < pagination.total),
  );

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.Gyms }}
      eyebrow="AMBATUFIT / FITNESS / AMBATUMOVE"
      title="DIREKTORI GYM"
      subtitle="Sumber data: AmbatuMove"
    >
      <TextField
        label="Cari gym"
        value={query}
        onChangeText={setQuery}
        placeholder="Nama gym atau alamat"
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <StatusBadge
          label={activeFilterCount > 0 ? `Filter · ${activeFilterCount}` : 'Filter'}
          variant={filterOpen || activeFilterCount > 0 ? 'tagSelected' : 'suggested'}
          onPress={() => setFilterOpen((v) => !v)}
          style={{ minHeight: 36, paddingHorizontal: 12 }}
        />
        <StatusBadge
          label={`Radius ${radiusKm} km`}
          variant={userLocation ? 'tagSelected' : 'suggested'}
          onPress={() => {
            const nextRad =
              RADIUS_OPTIONS[(RADIUS_OPTIONS.indexOf(radiusKm) + 1) % RADIUS_OPTIONS.length];
            setRadiusKm(nextRad);
            if (userLocation) loadGyms({ rad: nextRad, offset: 0, append: false });
          }}
          style={{ minHeight: 36, paddingHorizontal: 12 }}
        />
        {selectedFacility ? (
          <StatusBadge
            label={`${selectedFacility} ×`}
            variant="tagSelected"
            onPress={() => {
              setSelectedFacility('');
              loadGyms({ fac: '', offset: 0, append: false });
            }}
            style={{ minHeight: 36, paddingHorizontal: 12 }}
          />
        ) : null}
      </View>

      {filterOpen && (
        <Card compact style={{ gap: 10 }}>
          <TechnicalLabel>FILTER FASILITAS & PERALATAN</TechnicalLabel>
          <TextField
            label="Filter peralatan · opsional"
            value={equipment}
            onChangeText={setEquipment}
            placeholder="Contoh: squat rack, treadmill, dumbbell"
          />
          {facilities.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Pilih fasilitas</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {facilities.map((f, idx) => {
                  const name = formatFacilityName(f);
                  const val = typeof f === 'object' ? f.id || f.slug || f.code || f.name : f;
                  const active = selectedFacility === val;
                  return (
                    <StatusBadge
                      key={`${val}-${idx}`}
                      label={active ? `${name} ×` : `+ ${name}`}
                      variant={active ? 'tagSelected' : 'tagAvailable'}
                      onPress={() => {
                        const next = active ? '' : val;
                        setSelectedFacility(next);
                        loadGyms({ fac: next, offset: 0, append: false });
                      }}
                    />
                  );
                })}
              </View>
            </View>
          )}
          <PrimaryButton
            title={locBusy ? 'Mendeteksi lokasi...' : 'Gunakan Lokasi Saya (GPS)'}
            onPress={detectLocation}
            loading={locBusy}
          />
          {locNote ? <Text style={[styles.bodySmall, { marginTop: 0 }]}>{locNote}</Text> : null}
        </Card>
      )}

      <SecondaryButton title="Cari Gym" onPress={() => loadGyms({ offset: 0, append: false })} />

      <DataState loading={loading} error={error} reload={() => loadGyms({ offset: 0, append: false })} />

      {!loading && !error && gyms.length === 0 && (
        <>
          <Text style={styles.sectionTitle}>0 gym ditemukan</Text>
          <Card compact>
            <TechnicalLabel>PENCARIAN / TANPA HASIL</TechnicalLabel>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>Tidak ada gym yang cocok</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Coba kata kunci lain, perluas radius, atau kurangi filter.
            </Text>
          </Card>
          <SecondaryButton title="Reset filter" onPress={resetFilters} />
        </>
      )}

      {!loading && !error && gyms.length > 0 && (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.sectionTitle}>Hasil pencarian</Text>
            <TechnicalLabel>
              {pagination?.total != null ? `${pagination.total} GYM` : `${gyms.length} GYM`}
            </TechnicalLabel>
          </View>

          <GymMapCard
            gyms={gyms.map((g) => {
              const c = getGymCoords(g);
              return {
                ...g,
                address: formatGymAddress(g),
                latitude: c?.latitude ?? null,
                longitude: c?.longitude ?? null,
              };
            })}
            selectedId={selectedGymId}
            userLocation={userLocation}
            onSelect={(id) => {
              const found = gyms.find((g) => g.id === id);
              if (found) openDetail(found);
            }}
          />

          {gyms.map((g) => {
            const coords = getGymCoords(g);
            const distKm =
              typeof g.distance_km === 'number'
                ? g.distance_km.toFixed(1)
                : coords && userLocation
                  ? haversineKm(userLocation.latitude, userLocation.longitude, coords.latitude, coords.longitude)
                  : null;
            const isVerified = String(g.verification_status || '').toLowerCase() === 'verified';
            const isSelected = selectedGymId === g.id;
            const activeDetail = isSelected ? gymDetail || g : null;
            const activeCoords = activeDetail ? getGymCoords(activeDetail) : null;
            return (
              <Card
                key={g.id}
                compact
                style={isSelected ? { borderColor: tokens.color.accent, borderWidth: 2 } : null}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isSelected }}
                  onPress={() => openDetail(g)}
                  style={{ gap: 6 }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <Text style={[styles.cardTitle, { marginTop: 0 }]}>{g.name}</Text>
                      <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                        {formatGymAddress(g)}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 18, color: tokens.color.accent, fontFamily: fontFamilies.bodySemiBold }}>
                      {isSelected ? '⌃' : '⌄'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
                    {distKm !== null ? (
                      <Text style={[styles.tech, { color: tokens.color.accent }]}>{distKm} km</Text>
                    ) : <View />}
                    <Text
                      style={{
                        fontFamily: fontFamilies.bodySemiBold,
                        fontSize: 13,
                        color: tokens.color.accent,
                      }}
                    >
                      {isSelected ? 'Sembunyikan ⌃' : 'Lihat detail ⌄'}
                    </Text>
                  </View>
                </Pressable>

                {isSelected && activeDetail && (
                  <View
                    style={{
                      marginTop: 8,
                      paddingTop: 10,
                      borderTopWidth: 1,
                      borderTopColor: tokens.color.grid,
                      gap: 8,
                    }}
                  >
                    {detailLoading ? (
                      <Text style={[styles.bodySmall, { marginTop: 0 }]}>Memuat detail fasilitas...</Text>
                    ) : null}
                    {detailError ? <Text style={styles.error}>{detailError}</Text> : null}

                    <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                      • Alamat: {formatGymAddress(activeDetail)}
                    </Text>
                    {activeCoords ? (
                      <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                        • Koordinat: {activeCoords.latitude.toFixed(5)}, {activeCoords.longitude.toFixed(5)}
                      </Text>
                    ) : null}
                    {activeDetail.opening_hours ? (
                      <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                        • Jam buka: {formatFlexibleField(activeDetail.opening_hours)}
                      </Text>
                    ) : null}
                    {activeDetail.price_info ? (
                      <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                        • Harga: {formatFlexibleField(activeDetail.price_info)}
                      </Text>
                    ) : null}
                    {activeDetail.contact ? (
                      <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                        • Kontak: {formatFlexibleField(activeDetail.contact)}
                      </Text>
                    ) : null}

                    {gymDetailFacilities.length > 0 && (
                      <View style={{ gap: 4, marginTop: 2 }}>
                        <TechnicalLabel>FASILITAS</TechnicalLabel>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {gymDetailFacilities.map((f, i) => (
                            <StatusBadge key={`df-${i}`} label={formatFacilityName(f)} variant="info" />
                          ))}
                        </View>
                      </View>
                    )}

                    {Array.isArray(activeDetail.equipment) && activeDetail.equipment.length > 0 && (
                      <View style={{ gap: 4, marginTop: 2 }}>
                        <TechnicalLabel>PERALATAN</TechnicalLabel>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {activeDetail.equipment.map((eq, i) => (
                            <StatusBadge
                              key={`de-${i}`}
                              label={typeof eq === 'string' ? eq : eq?.name || String(eq)}
                              variant="suggested"
                            />
                          ))}
                        </View>
                      </View>
                    )}

                    <PrimaryButton
                      title="Buka Halaman Detail Gym"
                      onPress={() =>
                        navigation.navigate(ROUTES.GymDetail, {
                          gym_id: g.id,
                          gym: activeDetail,
                        })
                      }
                      style={{ marginTop: 4 }}
                    />
                    <SecondaryButton
                      title="Buka di Google Maps"
                      onPress={() => {
                        openGymInMaps({
                          ...activeDetail,
                          address: formatGymAddress(activeDetail),
                          latitude: activeCoords?.latitude ?? null,
                          longitude: activeCoords?.longitude ?? null,
                        });
                      }}
                      style={{ marginTop: 2 }}
                    />
                    <ProviderAttribution>Sumber: AmbatuMove</ProviderAttribution>
                  </View>
                )}
              </Card>
            );
          })}

          {hasMore && (
            <SecondaryButton
              title={loadingMore ? 'Memuat...' : 'Muat lebih banyak'}
              disabled={loadingMore}
              onPress={() => loadGyms({ offset: gyms.length, append: true })}
            />
          )}
        </>
      )}
    </Page>
  );
}

export default GymsScreen;
