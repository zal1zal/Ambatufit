import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { GymMapCard, openGymInMaps } from '../components/GymMapCard';
import {
  Card,
  ProviderAttribution,
  SecondaryButton,
  StatusBadge,
  TechnicalLabel,
  uiStyles as styles,
} from '../components/UI';
import { getError, Page } from './screenHelpers';

function formatGymAddress(gym) {
  if (!gym) return 'Alamat tidak tersedia';
  if (typeof gym.address === 'string') return gym.address;
  if (gym.address && typeof gym.address === 'object') {
    const parts = [gym.address.street, gym.address.city, gym.address.region, gym.address.country].filter(Boolean);
    if (parts.length) return parts.join(', ');
  }
  return gym.city || 'Alamat tidak tersedia';
}

function getGymCoords(gym) {
  const lat = gym?.location?.latitude ?? gym?.latitude;
  const lng = gym?.location?.longitude ?? gym?.longitude;
  if (typeof lat === 'number' && typeof lng === 'number') return { latitude: lat, longitude: lng };
  return null;
}

function formatFacilityName(f) {
  if (!f) return '';
  if (typeof f === 'string') return f;
  return f.label || f.name || f.id || '';
}

function formatFlexibleField(val) {
  if (val == null) return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  if (Array.isArray(val)) return val.map(formatFlexibleField).filter(Boolean).join(', ');
  if (typeof val === 'object') {
    return Object.entries(val)
      .filter(([, v]) => v != null && v !== '')
      .map(([k, v]) => `${k}: ${formatFlexibleField(v)}`)
      .join(' · ');
  }
  return '';
}

export function GymDetailScreen({ navigation, route }) {
  const initialGym = route?.params?.gym || null;
  const gymId = route?.params?.gym_id || initialGym?.id || null;
  const [gym, setGym] = useState(initialGym);
  const [facilities, setFacilities] = useState(Array.isArray(initialGym?.facilities) ? initialGym.facilities : []);
  const [loading, setLoading] = useState(Boolean(gymId));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!gymId) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setError('');
    Promise.allSettled([
      ApiService.move?.gymDetail?.(gymId),
      ApiService.move?.gymFacilities?.(gymId),
    ])
      .then(([detailRes, facRes]) => {
        if (!alive) return;
        if (detailRes.status === 'fulfilled' && detailRes.value?.data) {
          setGym(detailRes.value.data);
        }
        if (facRes.status === 'fulfilled' && Array.isArray(facRes.value?.data)) {
          setFacilities(facRes.value.data);
        }
        if (detailRes.status === 'rejected' && facRes.status === 'rejected') {
          setError(getError(detailRes.reason));
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [gymId]);

  const coords = getGymCoords(gym);

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.GymDetail }}
      eyebrow="AMBATUFIT / DETAIL GYM"
      title={gym?.name ? gym.name.toUpperCase() : 'INFORMASI GYM'}
      subtitle="Informasi lokasi, jam operasional, dan fasilitas dari AmbatuMove"
    >
      {loading ? <Text style={styles.bodySmall}>Memuat detail gym...</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {gym ? (
        <>
          <Card compact style={{ gap: 10 }}>
            <TechnicalLabel>LOKASI</TechnicalLabel>
            <GymMapCard
              gyms={[
                {
                  ...gym,
                  address: formatGymAddress(gym),
                  latitude: coords?.latitude ?? null,
                  longitude: coords?.longitude ?? null,
                },
              ]}
              selectedId={gym.id}
            />
            <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
              {formatGymAddress(gym)}
            </Text>
            {coords ? (
              <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                Koordinat: {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
              </Text>
            ) : null}
            <SecondaryButton
              title="Buka di Google Maps"
              onPress={() =>
                openGymInMaps({
                  ...gym,
                  address: formatGymAddress(gym),
                  latitude: coords?.latitude ?? null,
                  longitude: coords?.longitude ?? null,
                })
              }
            />
          </Card>

          <Card compact style={{ gap: 6 }}>
            <TechnicalLabel>INFORMASI OPERASIONAL</TechnicalLabel>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Jam buka: {gym.opening_hours ? formatFlexibleField(gym.opening_hours) : 'Belum tersedia'}
            </Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Harga: {gym.price_info ? formatFlexibleField(gym.price_info) : 'Hubungi pihak gym'}
            </Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Kontak: {gym.contact ? formatFlexibleField(gym.contact) : 'Belum tersedia'}
            </Text>
          </Card>

          {facilities.length > 0 && (
            <Card compact style={{ gap: 8 }}>
              <TechnicalLabel>FASILITAS</TechnicalLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {facilities.map((f, i) => (
                  <StatusBadge key={`fac-${i}`} label={formatFacilityName(f)} variant="info" />
                ))}
              </View>
            </Card>
          )}

          {Array.isArray(gym.equipment) && gym.equipment.length > 0 && (
            <Card compact style={{ gap: 8 }}>
              <TechnicalLabel>PERALATAN</TechnicalLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {gym.equipment.map((eq, i) => (
                  <StatusBadge
                    key={`eq-${i}`}
                    label={typeof eq === 'string' ? eq : eq?.name || String(eq)}
                    variant="suggested"
                  />
                ))}
              </View>
            </Card>
          )}

          <ProviderAttribution>Sumber: AmbatuMove</ProviderAttribution>
        </>
      ) : !loading ? (
        <Card compact>
          <Text style={styles.bodySmall}>Data gym tidak ditemukan. Kembali ke Direktori Gym untuk memilih lokasi.</Text>
        </Card>
      ) : null}
    </Page>
  );
}

export default GymDetailScreen;
