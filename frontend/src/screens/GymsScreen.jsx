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
  GymEditorialVisual,
  InfoList,
  PrimaryButton,
  ProviderAttribution,
  SecondaryButton,
  StatusBadge,
  TextField,
  TechnicalLabel,
  extractImageUrl,
  uiStyles as styles,
} from '../components/UI';
import {
  DataState,
  Page,
  formatEquipmentLabel,
  formatFacilityName,
  formatFlexibleField,
  formatGymAddress,
  getError,
  parseFlexibleEntries,
} from './screenHelpers';

const PAGE_SIZE = 10;
const RADIUS_OPTIONS = [5, 10, 15];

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

export function GymsScreen({ navigation, route }) {
  const initialQueryParam = route?.params?.initialQuery || '';
  const initialEquipmentParam = route?.params?.initialEquipment || '';
  const initialFacilityParam = route?.params?.initialFacility || '';
  const recommendedReason = route?.params?.recommendedReason || '';
  const initialUserLocation = route?.params?.userLocation || null;

  const [query, setQuery] = useState(initialQueryParam);
  const [equipment, setEquipment] = useState(initialEquipmentParam);
  const [selectedFacility, setSelectedFacility] = useState(initialFacilityParam);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [radiusKm, setRadiusKm] = useState(initialUserLocation ? 15 : 5);
  const [filterOpen, setFilterOpen] = useState(Boolean(initialEquipmentParam || initialFacilityParam));

  const [facilities, setFacilities] = useState([]);
  const [gyms, setGyms] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [userLocation, setUserLocation] = useState(initialUserLocation);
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
      let list = [];
      let nextPagination = null;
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
        list = Array.isArray(res?.data) ? res.data : [];
        nextPagination = res?.meta?.pagination || null;
      } catch (moveErr) {
        if (!append && ApiService.integration?.fitnessGyms) {
          const fallbackRes = await ApiService.integration.fitnessGyms(
            q.trim() || undefined,
            loc ? { latitude: loc.latitude, longitude: loc.longitude, radius_km: rad } : {},
          );
          if (Array.isArray(fallbackRes?.items) && fallbackRes.items.length > 0) {
            list = fallbackRes.items;
            nextPagination = { total: fallbackRes.total ?? list.length, has_more: false };
          } else {
            throw moveErr;
          }
        } else {
          throw moveErr;
        }
      }
      setGyms((prev) => (append ? [...prev, ...list] : list));
      setPagination(nextPagination);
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
      setLocNote('');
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
      title="Direktori Gym"
    >
      {recommendedReason ? (
        <Card compact tone="accent" style={{ gap: 4 }}>
          <Text style={[styles.cardTitle, { marginTop: 0 }]}>
            Rekomendasi dari Rencana Personal
          </Text>
          <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
            {recommendedReason}
          </Text>
        </Card>
      ) : null}
      <TextField
        label="Cari gym"
        value={query}
        onChangeText={setQuery}
        placeholder="Nama gym atau alamat"
      />

      {!userLocation ? (
        <View
          style={{
            backgroundColor: tokens.color.accentBackground,
            borderWidth: 1,
            borderColor: tokens.color.accent,
            borderLeftWidth: tokens.borderWidth.safetyRail,
            borderLeftColor: tokens.color.accent,
            borderRadius: tokens.radius.md,
            padding: 14,
            gap: 10,
          }}
        >
          <View style={{ gap: 2 }}>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>
              Cari gym terdekat dari lokasimu
            </Text>
            <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
              Aktifkan GPS untuk melihat jarak & filter radius.
            </Text>
          </View>
          <PrimaryButton
            title={locBusy ? 'Mendeteksi lokasi...' : 'Aktifkan Lokasi Saya'}
            onPress={() => {
              if (!locBusy) detectLocation();
            }}
            loading={locBusy}
          />
        </View>
      ) : (
        <View
          style={{
            backgroundColor: tokens.color.successBackground,
            borderWidth: 1,
            borderColor: tokens.color.success,
            borderLeftWidth: tokens.borderWidth.safetyRail,
            borderLeftColor: tokens.color.success,
            borderRadius: tokens.radius.md,
            padding: 12,
            gap: 8,
          }}
        >
          <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text, fontFamily: fontFamilies.bodySemiBold }]}>
            Lokasi aktif · Menampilkan gym dalam radius {radiusKm} km
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <StatusBadge
              label={`Radius ${radiusKm} km ↻`}
              variant="tagSelected"
              onPress={() => {
                const nextRad =
                  RADIUS_OPTIONS[(RADIUS_OPTIONS.indexOf(radiusKm) + 1) % RADIUS_OPTIONS.length];
                setRadiusKm(nextRad);
                loadGyms({ rad: nextRad, offset: 0, append: false });
              }}
              style={{ minHeight: 44, paddingHorizontal: 14 }}
            />
            <StatusBadge
              label="Matikan Lokasi ×"
              variant="suggested"
              onPress={() => {
                setUserLocation(null);
                setLocNote('');
                loadGyms({ loc: null, offset: 0, append: false });
              }}
              style={{ minHeight: 44, paddingHorizontal: 14 }}
            />
          </View>
        </View>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <StatusBadge
          label={activeFilterCount > 0 ? `Filter · ${activeFilterCount}` : 'Filter'}
          variant={filterOpen || activeFilterCount > 0 ? 'tagSelected' : 'suggested'}
          onPress={() => setFilterOpen((v) => !v)}
          style={{ minHeight: 44, paddingHorizontal: 14 }}
        />
        {selectedFacility ? (
          <StatusBadge
            label={`${
              formatFacilityName(
                facilities.find(
                  (f) =>
                    (typeof f === 'object' ? f.id || f.slug || f.code || f.name : f) ===
                    selectedFacility,
                ),
              ) || String(selectedFacility).replace(/[_-]/g, ' ')
            } ×`}
            variant="tagSelected"
            onPress={() => {
              setSelectedFacility('');
              loadGyms({ fac: '', offset: 0, append: false });
            }}
            style={{ minHeight: 44, paddingHorizontal: 14 }}
          />
        ) : null}
      </View>
      {locNote ? <Text style={styles.error}>{locNote}</Text> : null}

      {filterOpen && (
        <Card compact style={{ gap: 10 }}>
          <Text style={styles.cardTitle}>Filter Fasilitas & Peralatan</Text>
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
        </Card>
      )}

      <SecondaryButton title="Cari Gym" onPress={() => loadGyms({ offset: 0, append: false })} />

      <DataState loading={loading} error={error} reload={() => loadGyms({ offset: 0, append: false })} />

      {!loading && !error && gyms.length === 0 && (
        <>
          <Text style={styles.sectionTitle}>0 gym ditemukan</Text>
          <Card compact>
            <TechnicalLabel>Pencarian Tanpa Hasil</TechnicalLabel>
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
              {pagination?.total != null ? `${pagination.total} Gym` : `${gyms.length} Gym`}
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
              typeof g.distance_km === 'number' && Number.isFinite(g.distance_km)
                ? g.distance_km.toFixed(1)
                : coords && userLocation
                  ? haversineKm(userLocation.latitude, userLocation.longitude, coords.latitude, coords.longitude)
                  : null;
            const isSelected = selectedGymId === g.id;
            const activeDetail = isSelected ? gymDetail || g : null;
            const activeCoords = activeDetail ? getGymCoords(activeDetail) : null;
            const hoursEntries = activeDetail ? parseFlexibleEntries(activeDetail.opening_hours, 'Jam buka') : [];
            const priceEntries = activeDetail ? parseFlexibleEntries(activeDetail.price_info, 'Harga') : [];
            const contactEntries = activeDetail ? parseFlexibleEntries(activeDetail.contact, 'Kontak') : [];
            const facLabels = gymDetailFacilities.map(formatFacilityName).filter(Boolean);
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
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <GymEditorialVisual
                      imageUrl={extractImageUrl(g)}
                      variant="thumb"
                      width={52}
                      height={52}
                    />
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
                      <Text
                        style={{
                          fontFamily: fontFamilies.bodySemiBold,
                          fontSize: 15,
                          lineHeight: 20,
                          color: tokens.color.accent,
                        }}
                      >
                        {distKm} km
                      </Text>
                    ) : <View />}
                    <Text
                      style={{
                        fontFamily: fontFamilies.bodySemiBold,
                        fontSize: 14,
                        lineHeight: 20,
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

                    {hoursEntries.length > 0 ? (
                      <View style={{ gap: 2 }}>
                        <Text style={[styles.bodySmall, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold, color: tokens.color.text }]}>
                          Jam Buka
                        </Text>
                        <InfoList items={hoursEntries} />
                      </View>
                    ) : null}
                    {priceEntries.length > 0 ? (
                      <View style={{ gap: 2 }}>
                        <Text style={[styles.bodySmall, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold, color: tokens.color.text }]}>
                          Harga
                        </Text>
                        <InfoList items={priceEntries} />
                      </View>
                    ) : null}
                    {contactEntries.length > 0 ? (
                      <View style={{ gap: 2 }}>
                        <Text style={[styles.bodySmall, { marginTop: 0, fontFamily: fontFamilies.bodySemiBold, color: tokens.color.text }]}>
                          Kontak
                        </Text>
                        <InfoList items={contactEntries} />
                      </View>
                    ) : null}

                    {facLabels.length > 0 && (
                      <View style={{ gap: 4, marginTop: 2 }}>
                        <TechnicalLabel>Fasilitas</TechnicalLabel>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {facLabels.map((lbl, i) => (
                            <StatusBadge key={`df-${i}`} label={lbl} variant="info" />
                          ))}
                        </View>
                      </View>
                    )}

                    {Array.isArray(activeDetail.equipment) && activeDetail.equipment.length > 0 && (
                      <View style={{ gap: 4, marginTop: 2 }}>
                        <TechnicalLabel>Peralatan</TechnicalLabel>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {activeDetail.equipment
                            .map((eq) => formatEquipmentLabel(eq))
                            .filter(Boolean)
                            .map((label, i) => (
                              <StatusBadge key={`de-${i}`} label={label} variant="suggested" />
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
