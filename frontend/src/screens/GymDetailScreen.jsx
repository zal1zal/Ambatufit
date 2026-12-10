import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import { GymMapCard } from '../components/GymMapCard';
import {
  Card,
  GymEditorialVisual,
  InfoList,
  PrimaryButton,
  ProviderAttribution,
  StatusBadge,
  TechnicalLabel,
  extractImageUrl,
  uiStyles as styles,
} from '../components/UI';
import {
  DataState,
  Page,
  formatEquipmentLabel,
  formatFacilityName,
  formatGymAddress,
  getError,
  parseFlexibleEntries,
} from './screenHelpers';

const WORKOUT_DURATIONS = [30, 45, 60, 90];
const WORKOUT_FOCUSES = ['Kardio', 'Latihan Beban', 'Kelas Grup', 'Peregangan'];

function getGymCoords(gym) {
  const lat = gym?.location?.latitude ?? gym?.latitude;
  const lng = gym?.location?.longitude ?? gym?.longitude;
  if (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    typeof lng === 'number' &&
    Number.isFinite(lng)
  ) {
    return { latitude: lat, longitude: lng };
  }
  return null;
}

export function GymDetailScreen({ navigation, route }) {
  const initialGym = route?.params?.gym || null;
  const gymId = route?.params?.gym_id || initialGym?.id || null;
  const recommendedFocus = route?.params?.recommendedFocus || '';
  const planCaseTitle = route?.params?.planCaseTitle || '';
  const [gym, setGym] = useState(initialGym);
  const [facilities, setFacilities] = useState(Array.isArray(initialGym?.facilities) ? initialGym.facilities : []);
  const [loading, setLoading] = useState(Boolean(gymId));
  const [error, setError] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [workoutFocus, setWorkoutFocus] = useState(
    WORKOUT_FOCUSES.includes(recommendedFocus) ? recommendedFocus : 'Latihan Beban',
  );

  const loadDetail = () => {
    if (!gymId) {
      setLoading(false);
      return () => {};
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
  };

  useEffect(() => loadDetail(), [gymId]);

  const coords = getGymCoords(gym);

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.GymDetail }}
      title={gym?.name || 'Informasi Gym'}
    >
      <DataState loading={loading && !gym} error={error} reload={loadDetail} />
      {loading && gym ? <Text style={styles.bodySmall}>Memperbarui detail gym...</Text> : null}

      {gym ? (
        <>
          <GymEditorialVisual
            imageUrl={extractImageUrl(gym)}
            variant="banner"
            height={112}
          />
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

          <Card compact style={{ gap: 10 }}>
            <Text style={styles.cardTitle}>Informasi Operasional</Text>
            {(() => {
              const hoursEntries = parseFlexibleEntries(gym.opening_hours, 'Jam buka');
              const priceEntries = parseFlexibleEntries(gym.price_info, 'Harga');
              const contactEntries = parseFlexibleEntries(gym.contact, 'Kontak');
              const rows = [
                ...(hoursEntries.length ? hoursEntries : [{ label: 'Jam buka', value: 'Belum tersedia' }]),
                ...(priceEntries.length ? priceEntries : [{ label: 'Harga', value: 'Hubungi pihak gym' }]),
                ...(contactEntries.length ? contactEntries : [{ label: 'Kontak', value: 'Belum tersedia' }]),
              ];
              return <InfoList items={rows} />;
            })()}
          </Card>

          {facilities.map(formatFacilityName).filter(Boolean).length > 0 && (
            <Card compact style={{ gap: 8 }}>
              <Text style={styles.cardTitle}>Fasilitas</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {facilities
                  .map(formatFacilityName)
                  .filter(Boolean)
                  .map((lbl, i) => (
                    <StatusBadge key={`fac-${i}`} label={lbl} variant="info" />
                  ))}
              </View>
            </Card>
          )}

          {Array.isArray(gym.equipment) && gym.equipment.length > 0 && (
            <Card compact style={{ gap: 8 }}>
              <Text style={styles.cardTitle}>Peralatan</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {gym.equipment
                  .map((eq) => formatEquipmentLabel(eq))
                  .filter(Boolean)
                  .map((label, i) => (
                    <StatusBadge key={`eq-${i}`} label={label} variant="suggested" />
                  ))}
              </View>
            </Card>
          )}

          <Card style={{ gap: 12 }}>
            <View style={{ gap: 2 }}>
              <Text style={[styles.cardTitle, { marginTop: 0 }]}>Selesai latihan di gym ini?</Text>
              <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                {planCaseTitle
                  ? `Fokus latihan otomatis disarankan untuk "${planCaseTitle}". Pilih durasi untuk mencatat sesi di Perkembangan.`
                  : 'Pilih fokus dan durasi untuk langsung mencatat sesi latihan Anda di halaman Perkembangan.'}
              </Text>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Fokus latihan</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {WORKOUT_FOCUSES.map((focus) => {
                  const selected = workoutFocus === focus;
                  return (
                    <Pressable
                      key={focus}
                      accessibilityRole="button"
                      onPress={() => setWorkoutFocus(focus)}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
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
                      <Text
                        style={{
                          fontFamily: fontFamilies.bodySemiBold,
                          fontSize: 13,
                          color: selected ? tokens.color.accent : tokens.color.text,
                        }}
                      >
                        {focus}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Durasi sesi</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {WORKOUT_DURATIONS.map((mins) => {
                  const selected = durationMinutes === mins;
                  return (
                    <Pressable
                      key={mins}
                      accessibilityRole="button"
                      onPress={() => setDurationMinutes(mins)}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingVertical: 6,
                        paddingHorizontal: 14,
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
                        {mins} menit
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <PrimaryButton
              title="Catat Sesi Latihan di Perkembangan"
              onPress={() =>
                navigation.navigate(ROUTES.MainTabs, {
                  screen: ROUTES.Progress,
                  params: {
                    prefillWorkout: {
                      gymName: gym.name || 'Gym Mitra',
                      durationMinutes,
                      focus: workoutFocus,
                    },
                  },
                })
              }
            />
          </Card>

          <ProviderAttribution>Sumber: AmbatuMove</ProviderAttribution>
        </>
      ) : !loading && !error ? (
        <Card compact>
          <Text style={styles.bodySmall}>Data gym tidak ditemukan. Kembali ke Direktori Gym untuk memilih lokasi.</Text>
        </Card>
      ) : null}
    </Page>
  );
}

export default GymDetailScreen;
