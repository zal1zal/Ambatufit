import React, { useMemo } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Card, SecondaryButton, TechnicalLabel } from './UI';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';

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

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (
    typeof lat1 !== 'number' ||
    typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lng2 !== 'number'
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)) * 10) / 10;
}

export function getCurrentUserLocation() {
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
  const hasCoords =
    typeof gym.latitude === 'number' &&
    Number.isFinite(gym.latitude) &&
    typeof gym.longitude === 'number' &&
    Number.isFinite(gym.longitude);
  if (hasCoords) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${gym.latitude},${gym.longitude}`,
    )}`;
  }
  const addrText = formatGymAddressText(gym.address, gym.city);
  const q = [gym.name, addrText !== 'Alamat tidak tersedia' ? addrText : ''].filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '';
}

export async function openGymInMaps(gym) {
  const url = buildMapsUrl(gym);
  if (!url) return;
  try {
    await Linking.openURL(url);
  } catch {}
}

export function GymMapCard({ gyms = [], selectedId, onSelect, userLocation = null }) {
  const plotted = useMemo(
    () =>
      gyms.filter(
        (g) =>
          typeof g?.latitude === 'number' &&
          Number.isFinite(g.latitude) &&
          typeof g?.longitude === 'number' &&
          Number.isFinite(g.longitude),
      ),
    [gyms],
  );

  const hasUserLoc =
    typeof userLocation?.latitude === 'number' &&
    Number.isFinite(userLocation.latitude) &&
    typeof userLocation?.longitude === 'number' &&
    Number.isFinite(userLocation.longitude);

  const { points, userPoint } = useMemo(() => {
    if (!plotted.length) return { points: [], userPoint: null };
    const allLats = plotted.map((g) => g.latitude);
    const allLngs = plotted.map((g) => g.longitude);
    if (hasUserLoc) {
      allLats.push(userLocation.latitude);
      allLngs.push(userLocation.longitude);
    }
    const minLat = Math.min(...allLats);
    const maxLat = Math.max(...allLats);
    const minLng = Math.min(...allLngs);
    const maxLng = Math.max(...allLngs);
    const spanLat = Math.max(maxLat - minLat, 0.01);
    const spanLng = Math.max(maxLng - minLng, 0.01);
    const single = allLats.length === 1;

    const project = (lat, lng) => ({
      x: 34 + (single ? 0.5 : (lng - minLng) / spanLng) * 252,
      y: 26 + (single ? 0.5 : 1 - (lat - minLat) / spanLat) * 128,
    });

    const mapped = plotted.map((g, idx) => ({
      gym: g,
      index: idx + 1,
      ...project(g.latitude, g.longitude),
    }));
    const uPt = hasUserLoc ? project(userLocation.latitude, userLocation.longitude) : null;
    return { points: mapped, userPoint: uPt };
  }, [plotted, hasUserLoc, userLocation]);

  const active =
    plotted.find((g) => g.id === selectedId) || plotted[0] || gyms[0] || null;
  const activeDist =
    active && hasUserLoc
      ? haversineKm(userLocation.latitude, userLocation.longitude, active.latitude, active.longitude)
      : null;

  if (!gyms.length) return null;

  return (
    <Card>
      <TechnicalLabel>PETA LOKASI GYM · MAPS & GEOCODING</TechnicalLabel>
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
          style={{
            borderRadius: tokens.radius.md,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: tokens.color.border,
            backgroundColor: tokens.color.surfaceMuted || '#F3F4F6',
          }}
        >
          <Svg width="100%" height={180} viewBox="0 0 320 180">
            <Rect x="0" y="0" width="320" height="180" fill="#EEF2F6" />
            {[40, 80, 120, 160, 200, 240, 280].map((gx) => (
              <Line key={`v-${gx}`} x1={gx} y1="0" x2={gx} y2="180" stroke="#DCE3EC" strokeWidth="1" />
            ))}
            {[36, 72, 108, 144].map((gy) => (
              <Line key={`h-${gy}`} x1="0" y1={gy} x2="320" y2={gy} stroke="#DCE3EC" strokeWidth="1" />
            ))}
            {userPoint && (
              <>
                <Circle
                  cx={userPoint.x}
                  cy={userPoint.y}
                  r={11}
                  fill="#2563EB"
                  fillOpacity="0.25"
                />
                <Circle
                  cx={userPoint.x}
                  cy={userPoint.y}
                  r={6}
                  fill="#2563EB"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </>
            )}
            {points.map(({ gym, index, x, y }) => {
              const isSelected = active && active.id === gym.id;
              return (
                <React.Fragment key={gym.id}>
                  <Circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 12 : 9}
                    fill={isSelected ? tokens.color.accent : tokens.color.text}
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <SvgText
                    x={x}
                    y={y + 4}
                    fontSize="10"
                    fontWeight="bold"
                    fill="#FFFFFF"
                    textAnchor="middle"
                  >
                    {index}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>
      )}

      {plotted.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {points.map(({ gym, index }) => {
            const isSelected = active && active.id === gym.id;
            return (
              <Pressable
                key={gym.id}
                onPress={() => onSelect?.(gym.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: !!isSelected }}
                style={{
                  paddingVertical: 6,
                  paddingHorizontal: 10,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: isSelected ? tokens.color.text : tokens.color.border,
                  backgroundColor: isSelected ? tokens.color.warningBackground : tokens.color.surface,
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
            {formatGymAddressText(active.address, active.city)}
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
