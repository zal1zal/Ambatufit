import * as ExpoLocation from 'expo-location';
import React, { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { Card, SecondaryButton, TechnicalLabel } from './UI';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';

const TILE_SIZE = 256;
const MAP_HEIGHT = 230;
const MIN_ZOOM = 10;
const MAX_ZOOM = 17;

export function formatGymAddressText(address, fallbackCity = '') {
  if (typeof address === 'string' && address.trim()) return address;
  if (address && typeof address === 'object') {
    const parts = [address.street, address.city, address.region, address.country].filter(
      (v) => typeof v === 'string' && v.trim(),
    );
    if (parts.length) return parts.join(', ');
  }
  return fallbackCity || 'Alamat tidak tersedia';
}

function toFiniteNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function latLngToWorld(lat, lng, zoom) {
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function chooseAutoZoom(minLat, maxLat, minLng, maxLng, width, height) {
  if (Math.abs(maxLat - minLat) < 0.0005 && Math.abs(maxLng - minLng) < 0.0005) {
    return 15;
  }
  const padX = Math.max(width - 36, 180);
  const padY = Math.max(height - 36, 140);
  for (let z = 15; z >= MIN_ZOOM; z -= 1) {
    const nw = latLngToWorld(maxLat, minLng, z);
    const se = latLngToWorld(minLat, maxLng, z);
    if (Math.abs(se.x - nw.x) <= padX && Math.abs(se.y - nw.y) <= padY) {
      return z;
    }
  }
  return MIN_ZOOM;
}

function buildTileSource(z, x, y, useFallback = false) {
  // React Native Android (Fresco/OkHttp) overrides custom User-Agent headers with `okhttp/4.x`,
  // which triggers `403 Access blocked` on volunteer `tile.openstreetmap.org`.
  // Esri World Street Map CDN (note `{z}/{y}/{x}` order) and HOT-OSM mirror serve full street tiles to mobile clients cleanly.
  const uri = useFallback
    ? `https://a.tile.openstreetmap.fr/hot/${z}/${x}/${y}.png`
    : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`;
  return { uri };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const aLat = toFiniteNumber(lat1);
  const aLng = toFiniteNumber(lng1);
  const bLat = toFiniteNumber(lat2);
  const bLng = toFiniteNumber(lng2);
  if (aLat === null || aLng === null || bLat === null || bLng === null) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)) * 10) / 10;
}

export async function getCurrentUserLocation() {
  if (
    ExpoLocation &&
    typeof ExpoLocation.requestForegroundPermissionsAsync === 'function' &&
    typeof ExpoLocation.getCurrentPositionAsync === 'function'
  ) {
    const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error(
        'Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan HP atau masukkan nama kota secara manual.',
      );
    }

    let pos = null;
    try {
      pos = await ExpoLocation.getCurrentPositionAsync({
        accuracy: ExpoLocation.Accuracy?.Balanced ?? 3,
      });
    } catch {
      if (typeof ExpoLocation.getLastKnownPositionAsync === 'function') {
        pos = await ExpoLocation.getLastKnownPositionAsync();
      }
    }

    const lat = pos?.coords?.latitude;
    const lng = pos?.coords?.longitude;
    if (typeof lat === 'number' && typeof lng === 'number') {
      return { latitude: lat, longitude: lng };
    }
    throw new Error(
      'Koordinat GPS belum terbaca. Pastikan GPS HP aktif atau masukkan nama kota secara manual.',
    );
  }

  return new Promise((resolve, reject) => {
    const geo = globalThis?.navigator?.geolocation;
    if (!geo || typeof geo.getCurrentPosition !== 'function') {
      reject(new Error('Layanan lokasi perangkat tidak tersedia. Masukkan nama kota secara manual.'));
      return;
    }
    geo.getCurrentPosition(
      (pos) => {
        const lat = pos?.coords?.latitude;
        const lng = pos?.coords?.longitude;
        if (typeof lat === 'number' && typeof lng === 'number') {
          resolve({ latitude: lat, longitude: lng });
        } else {
          reject(new Error('Koordinat lokasi tidak terbaca.'));
        }
      },
      () => {
        reject(
          new Error(
            'Izin lokasi ditolak atau GPS belum aktif. Aktifkan izin lokasi atau isi nama kota secara manual.',
          ),
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

export function buildMapsUrl(gym) {
  if (!gym) return '';
  const lat = toFiniteNumber(gym.latitude ?? gym.location?.latitude);
  const lng = toFiniteNumber(gym.longitude ?? gym.location?.longitude);
  if (lat !== null && lng !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
  }
  const q = [gym.name, gym.address].filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '';
}

export async function openGymInMaps(gym) {
  const url = buildMapsUrl(gym);
  if (!url) return;
  try {
    await Linking.openURL(url);
  } catch { }
}

export function GymMapCard({ gyms = [], selectedId, onSelect, userLocation = null }) {
  const [internalSelectedId, setInternalSelectedId] = useState(null);
  const [focusSelected, setFocusSelected] = useState(false);
  const [zoomOffset, setZoomOffset] = useState(0);
  const [mapWidth, setMapWidth] = useState(320);
  const [useFallbackTiles, setUseFallbackTiles] = useState(false);

  const effectiveSelectedId = selectedId !== undefined ? selectedId : internalSelectedId;

  useEffect(() => {
    if (selectedId) {
      setFocusSelected(true);
      setZoomOffset(0);
    }
  }, [selectedId]);

  const plotted = useMemo(
    () =>
      gyms
        .map((g) => {
          const lat = toFiniteNumber(g?.latitude ?? g?.location?.latitude);
          const lng = toFiniteNumber(g?.longitude ?? g?.location?.longitude);
          if (lat === null || lng === null) return null;
          return { ...g, latitude: lat, longitude: lng };
        })
        .filter(Boolean),
    [gyms],
  );

  const uLat = toFiniteNumber(userLocation?.latitude);
  const uLng = toFiniteNumber(userLocation?.longitude);
  const hasUserLoc = uLat !== null && uLng !== null;

  const active =
    plotted.find((g) => g.id === effectiveSelectedId) || plotted[0] || gyms[0] || null;

  const handleSelectGym = (id) => {
    setInternalSelectedId(id);
    setFocusSelected(true);
    setZoomOffset(0);
    onSelect?.(id);
  };

  const viewport = useMemo(() => {
    if (!plotted.length) {
      return { tiles: [], points: [], userPoint: null, zoom: 13 };
    }
    const allLats = plotted.map((g) => g.latitude);
    const allLngs = plotted.map((g) => g.longitude);
    if (hasUserLoc) {
      allLats.push(uLat);
      allLngs.push(uLng);
    }
    const minLat = Math.min(...allLats);
    const maxLat = Math.max(...allLats);
    const minLng = Math.min(...allLngs);
    const maxLng = Math.max(...allLngs);

    const focusedGym =
      focusSelected && effectiveSelectedId
        ? plotted.find((g) => g.id === effectiveSelectedId)
        : null;

    const baseCenterLat = focusedGym ? focusedGym.latitude : (minLat + maxLat) / 2;
    const baseCenterLng = focusedGym ? focusedGym.longitude : (minLng + maxLng) / 2;
    const baseZoom = focusedGym
      ? 15
      : chooseAutoZoom(minLat, maxLat, minLng, maxLng, mapWidth, MAP_HEIGHT);
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, baseZoom + zoomOffset));

    const centerWorld = latLngToWorld(baseCenterLat, baseCenterLng, zoom);
    const originX = centerWorld.x - mapWidth / 2;
    const originY = centerWorld.y - MAP_HEIGHT / 2;

    const numTiles = Math.pow(2, zoom);
    const minTx = Math.floor(originX / TILE_SIZE);
    const maxTx = Math.floor((originX + mapWidth - 1) / TILE_SIZE);
    const minTy = Math.floor(originY / TILE_SIZE);
    const maxTy = Math.floor((originY + MAP_HEIGHT - 1) / TILE_SIZE);

    const tiles = [];
    for (let ty = minTy; ty <= maxTy; ty += 1) {
      if (ty < 0 || ty >= numTiles) continue;
      for (let tx = minTx; tx <= maxTx; tx += 1) {
        const wrappedTx = ((tx % numTiles) + numTiles) % numTiles;
        tiles.push({
          key: `${useFallbackTiles ? 'hot' : 'esri'}-${zoom}-${wrappedTx}-${ty}-${tx}`,
          source: buildTileSource(zoom, wrappedTx, ty, useFallbackTiles),
          left: Math.round(tx * TILE_SIZE - originX),
          top: Math.round(ty * TILE_SIZE - originY),
        });
      }
    }

    const points = plotted.map((g, idx) => {
      const w = latLngToWorld(g.latitude, g.longitude, zoom);
      return {
        gym: g,
        index: idx + 1,
        x: Math.round(w.x - originX),
        y: Math.round(w.y - originY),
      };
    });

    let userPoint = null;
    if (hasUserLoc) {
      const uw = latLngToWorld(uLat, uLng, zoom);
      userPoint = {
        x: Math.round(uw.x - originX),
        y: Math.round(uw.y - originY),
      };
    }

    return { tiles, points, userPoint, zoom };
  }, [
    plotted,
    hasUserLoc,
    uLat,
    uLng,
    focusSelected,
    effectiveSelectedId,
    zoomOffset,
    mapWidth,
    useFallbackTiles,
  ]);

  const activeDist =
    active && hasUserLoc
      ? haversineKm(uLat, uLng, active.latitude, active.longitude)
      : null;

  if (!gyms.length) return null;

  return (
    <Card>
      <TechnicalLabel>PETA LOKASI GYM · OPENSTREETMAP & AMBATUMOVE</TechnicalLabel>
      <Text
        style={{
          fontFamily: fontFamilies.bodySemiBold,
          fontSize: 15,
          color: tokens.color.text,
        }}
      >
        {plotted.length
          ? `${plotted.length} lokasi fasilitas kebugaran terpetakan${hasUserLoc ? ' di sekitar Anda' : ''}`
          : 'Koordinat peta belum tersedia dari layanan mitra'}
      </Text>

      {plotted.length > 0 && (
        <View
          onLayout={(e) => {
            const nextWidth = Math.round(e?.nativeEvent?.layout?.width || 0);
            if (nextWidth > 120 && Math.abs(nextWidth - mapWidth) > 2) {
              setMapWidth(nextWidth);
            }
          }}
          style={{
            width: '100%',
            height: MAP_HEIGHT,
            borderRadius: tokens.radius.md,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: tokens.color.border,
            backgroundColor: '#E5ECF3',
            position: 'relative',
          }}
        >
          {/* Fallback grid backdrop shown immediately while street map tiles stream in */}
          <Svg
            width={mapWidth}
            height={MAP_HEIGHT}
            viewBox={`0 0 ${mapWidth} ${MAP_HEIGHT}`}
            style={{ position: 'absolute', left: 0, top: 0 }}
          >
            <Rect x="0" y="0" width={mapWidth} height={MAP_HEIGHT} fill="#E8EEF5" />
            {[40, 80, 120, 160, 200, 240, 280, 320, 360].map((gx) => (
              <Line
                key={`v-${gx}`}
                x1={gx}
                y1="0"
                x2={gx}
                y2={MAP_HEIGHT}
                stroke="#D6E0EB"
                strokeWidth="1"
              />
            ))}
            {[38, 76, 114, 152, 190].map((gy) => (
              <Line
                key={`h-${gy}`}
                x1="0"
                y1={gy}
                x2={mapWidth}
                y2={gy}
                stroke="#D6E0EB"
                strokeWidth="1"
              />
            ))}
          </Svg>

          {/* Real street map tiles (Esri World Street Map + HOT-OSM fallback) */}
          {viewport.tiles.map((tile) => (
            <Image
              key={tile.key}
              source={tile.source}
              resizeMode="cover"
              onError={() => {
                if (!useFallbackTiles) setUseFallbackTiles(true);
              }}
              style={{
                position: 'absolute',
                left: tile.left,
                top: tile.top,
                width: TILE_SIZE,
                height: TILE_SIZE,
              }}
            />
          ))}

          {/* Current user GPS marker */}
          {viewport.userPoint &&
            viewport.userPoint.x >= -20 &&
            viewport.userPoint.x <= mapWidth + 20 &&
            viewport.userPoint.y >= -20 &&
            viewport.userPoint.y <= MAP_HEIGHT + 20 && (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: viewport.userPoint.x - 13,
                  top: viewport.userPoint.y - 13,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: 'rgba(37, 99, 235, 0.25)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: 13,
                    height: 13,
                    borderRadius: 7,
                    backgroundColor: '#2563EB',
                    borderWidth: 2,
                    borderColor: '#FFFFFF',
                  }}
                />
              </View>
            )}

          {/* Interactive numbered gym pins */}
          {viewport.points.map(({ gym, index, x, y }) => {
            if (x < -24 || x > mapWidth + 24 || y < -24 || y > MAP_HEIGHT + 24) {
              return null;
            }
            const isSelected = active && active.id === gym.id;
            const size = isSelected ? 30 : 24;
            return (
              <Pressable
                key={gym.id}
                onPress={() => handleSelectGym(gym.id)}
                accessibilityLabel={`Pin ${index} ${gym.name}`}
                style={{
                  position: 'absolute',
                  left: x - size / 2,
                  top: y - size / 2,
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: isSelected ? tokens.color.accent : tokens.color.text,
                  borderWidth: 2,
                  borderColor: '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: isSelected ? 20 : 10,
                  elevation: isSelected ? 5 : 3,
                }}
              >
                <Text
                  style={{
                    color: '#FFFFFF',
                    fontFamily: fontFamilies.bodySemiBold,
                    fontSize: isSelected ? 12 : 10,
                  }}
                >
                  {index}
                </Text>
              </Pressable>
            );
          })}

          {/* Zoom & reset controls */}
          <View
            style={{
              position: 'absolute',
              right: 8,
              top: 8,
              gap: 6,
              zIndex: 30,
            }}
          >
            <Pressable
              onPress={() => setZoomOffset((z) => Math.min(z + 1, 4))}
              accessibilityRole="button"
              accessibilityLabel="Perbesar peta"
              style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                backgroundColor: 'rgba(255,255,255,0.95)',
                borderWidth: 1,
                borderColor: tokens.color.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 18, fontWeight: '700', color: tokens.color.text }}>+</Text>
            </Pressable>
            <Pressable
              onPress={() => setZoomOffset((z) => Math.max(z - 1, -4))}
              accessibilityRole="button"
              accessibilityLabel="Perkecil peta"
              style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                backgroundColor: 'rgba(255,255,255,0.95)',
                borderWidth: 1,
                borderColor: tokens.color.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 18, fontWeight: '700', color: tokens.color.text }}>−</Text>
            </Pressable>
          </View>

          {(focusSelected || zoomOffset !== 0) && plotted.length > 1 && (
            <Pressable
              onPress={() => {
                setFocusSelected(false);
                setZoomOffset(0);
              }}
              accessibilityRole="button"
              style={{
                position: 'absolute',
                left: 8,
                top: 8,
                paddingVertical: 5,
                paddingHorizontal: 9,
                borderRadius: 6,
                backgroundColor: 'rgba(255,255,255,0.95)',
                borderWidth: 1,
                borderColor: tokens.color.border,
                zIndex: 30,
              }}
            >
              <Text
                style={{
                  fontFamily: fontFamilies.bodySemiBold,
                  fontSize: 11,
                  color: tokens.color.text,
                }}
              >
                Lihat Semua Titik
              </Text>
            </Pressable>
          )}

          {/* OpenStreetMap attribution badge */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 6,
              bottom: 6,
              paddingVertical: 2,
              paddingHorizontal: 6,
              borderRadius: 4,
              backgroundColor: 'rgba(255,255,255,0.88)',
            }}
          >
            <Text
              style={{
                fontFamily: fontFamilies.mono,
                fontSize: 9,
                color: tokens.color.textMuted,
              }}
            >
              © Esri, OpenStreetMap · Zoom {viewport.zoom}
            </Text>
          </View>
        </View>
      )}

      {plotted.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {viewport.points.map(({ gym, index }) => {
            const isSelected = active && active.id === gym.id;
            return (
              <Pressable
                key={gym.id}
                onPress={() => handleSelectGym(gym.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: !!isSelected }}
                style={{
                  paddingVertical: 6,
                  paddingHorizontal: 10,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: isSelected ? tokens.color.text : tokens.color.border,
                  backgroundColor: isSelected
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
                  #{index} {gym.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {active && (
        <View style={{ gap: 4 }}>
          <Text
            style={{
              fontFamily: fontFamilies.bodySemiBold,
              fontSize: 14,
              color: tokens.color.text,
            }}
          >
            {active.name}
          </Text>
          <Text
            style={{
              fontFamily: fontFamilies.body,
              fontSize: 13,
              color: tokens.color.textMuted,
            }}
          >
            {active.address || 'Alamat tidak tersedia'}
          </Text>
          {activeDist !== null ? (
            <Text
              style={{
                fontFamily: fontFamilies.bodySemiBold,
                fontSize: 12,
                color: tokens.color.accent,
              }}
            >
              Sekitar {activeDist} km dari lokasi Anda
            </Text>
          ) : null}
          {typeof active.latitude === 'number' && typeof active.longitude === 'number' ? (
            <Text
              style={{
                fontFamily: fontFamilies.mono,
                fontSize: 11,
                color: tokens.color.textMuted,
              }}
            >
              Koordinat: {active.latitude.toFixed(5)}, {active.longitude.toFixed(5)}
            </Text>
          ) : null}
          <SecondaryButton
            title="Buka Lokasi di Google Maps"
            onPress={() => openGymInMaps(active)}
          />
        </View>
      )}
    </Card>
  );
}
