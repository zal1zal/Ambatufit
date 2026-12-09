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

export function HealthProfileEditScreen({ navigation, route }) {
  const auth = useAuth();
  const isOnboarding = !!(route?.params?.onboarding || auth?.needsOnboarding);
  const r = useRemote(() => ApiService.profile.get(), [], navigation);
  const [displayName, setDisplayName] = useState(''),
    [goal, setGoal] = useState('general_wellbeing'),
    [age, setAge] = useState(''),
    [heightCm, setHeightCm] = useState(''),
    [weightKg, setWeightKg] = useState(''),
    [city, setCity] = useState(''),
    [dailyActivity, setDailyActivity] = useState(''),
    [preferredIntensity, setPreferredIntensity] = useState(''),
    [busyHours, setBusyHours] = useState(''),
    [workoutTime, setWorkoutTime] = useState(''),
    [sleepWindow, setSleepWindow] = useState(''),
    [sex, setSex] = useState(''),
    [dietaryPrefs, setDietaryPrefs] = useState([]),
    [activityPrefs, setActivityPrefs] = useState([]),
    [knownConditions, setKnownConditions] = useState([]),
    [allergiesText, setAllergiesText] = useState(''),
    [personalNotes, setPersonalNotes] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (r.data) {
      setDisplayName(r.data.display_name || '');
      setGoal(r.data.health_goal || 'general_wellbeing');
      setAge(r.data.age_years == null ? '' : String(r.data.age_years));
      setHeightCm(r.data.height_cm == null ? '' : String(r.data.height_cm));
      setWeightKg(r.data.weight_kg == null ? '' : String(r.data.weight_kg));
      setCity(r.data.city || '');
      setDailyActivity(r.data.daily_activity_level || '');
      setPreferredIntensity(r.data.preferred_intensity || '');
      setBusyHours(r.data.busy_hours || '');
      setWorkoutTime(r.data.preferred_workout_time || '');
      setSleepWindow(r.data.sleep_window || '');
      setSex(r.data.sex_for_model || '');
      setDietaryPrefs(r.data.dietary_preferences || []);
      setActivityPrefs(r.data.activity_preferences || []);
      setKnownConditions(r.data.known_conditions || []);
      setAllergiesText(Array.isArray(r.data.allergies) ? r.data.allergies.join(', ') : '');
      setPersonalNotes(r.data.personal_notes || '');
    }
  }, [r.data]);
  const toggleItem = (setter, value) =>
    setter((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  const finishNavigation = () => {
    auth?.completeOnboarding?.();
    if (isOnboarding) {
      navigation.replace
        ? navigation.replace(ROUTES.MainTabs)
        : navigation.navigate(ROUTES.MainTabs, { screen: 'Home' });
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ROUTES.MainTabs, { screen: 'Home' });
    }
  };
  const save = async () => {
    setError('');
    if (
      !['general_wellbeing', 'balanced_nutrition', 'active_lifestyle', 'muscle_gain'].includes(goal)
    ) {
      setError('Pilih tujuan kesehatan dari daftar.');
      return;
    }
    if (age && (!/^\d+$/.test(age) || Number(age) > 130)) {
      setError('Usia harus berupa angka antara 0 dan 130.');
      return;
    }
    if (heightCm && (!/^\d+$/.test(heightCm) || Number(heightCm) < 50 || Number(heightCm) > 260)) {
      setError('Tinggi badan harus berupa angka antara 50 hingga 260 cm.');
      return;
    }
    const parsedWeight = weightKg.trim() ? Number(weightKg.replace(',', '.')) : null;
    if (
      weightKg.trim() &&
      (!Number.isFinite(parsedWeight) || parsedWeight < 10 || parsedWeight > 350)
    ) {
      setError('Berat badan harus berupa angka antara 10 hingga 350 kg.');
      return;
    }
    const parsedAllergies = allergiesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setBusy(true);
    try {
      await ApiService.profile.update({
        display_name: displayName.trim() || null,
        health_goal: goal,
        age_years: age ? Number(age) : null,
        height_cm: heightCm ? Number(heightCm) : null,
        weight_kg: parsedWeight,
        city: city.trim() || null,
        daily_activity_level: dailyActivity || null,
        preferred_intensity: preferredIntensity || null,
        busy_hours: busyHours.trim() || null,
        preferred_workout_time: workoutTime || null,
        sleep_window: sleepWindow.trim() || null,
        allergies: parsedAllergies,
        personal_notes: personalNotes.trim() || null,
        onboarding_completed: true,
        ...(sex ? { sex_for_model: sex } : {}),
        dietary_preferences: dietaryPrefs,
        activity_preferences: activityPrefs,
        known_conditions: knownConditions,
      });
      finishNavigation();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page
      navigation={navigation}
      route={{ name: isOnboarding ? 'Home' : ROUTES.HealthProfileEdit }}
      title={isOnboarding ? 'KENALAN DULU YUK' : 'EDIT DATA PERSONAL & PROFIL'}
      subtitle={
        isOnboarding
          ? 'Isi informasi pribadi singkat agar rekomendasi AI, obat, gizi, dan gym sesuai kondisi Anda'
          : 'Tulis dan perbarui data personal Anda kapan saja untuk menyesuaikan seluruh layanan AmbatuFit'
      }
    >
      {isOnboarding && (
        <Card dark>
          <TechnicalLabel dark>PERSONalisasi PENGGUNA BARU</TechnicalLabel>
          <Text style={[styles.cardTitle, { color: tokens.color.textOnDark }]}>
            Sesuaikan AmbatuFit dengan Diri Anda
          </Text>
          <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
            Data seperti usia, tinggi/berat badan, alergi, kota, dan catatan keseharian digunakan langsung
            untuk menyesuaikan Tanya Asisten, Cek Gejala, Keamanan Obat, serta Rencana Makan & Gym.
          </Text>
        </Card>
      )}
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      <Card>
        <TechnicalLabel>DATA DASAR PRIBADI</TechnicalLabel>
        <TextField
          label="Nama tampilan / Username"
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Contoh: Budi Santoso"
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <TextField
              label="Usia (thn)"
              value={age}
              onChangeText={setAge}
              keyboardType="numeric"
              placeholder="21"
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextField
              label="Tinggi (cm)"
              value={heightCm}
              onChangeText={setHeightCm}
              keyboardType="numeric"
              placeholder="170"
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextField
              label="Berat (kg)"
              value={weightKg}
              onChangeText={setWeightKg}
              keyboardType="numeric"
              placeholder="65"
            />
          </View>
        </View>
        <TextField
          label="Kota domisili (untuk saran gym terdekat)"
          value={city}
          onChangeText={setCity}
          placeholder="Contoh: Bandung"
        />
      </Card>
      <Card>
        <TechnicalLabel>KESIBUKAN, AKTIVITAS HARIAN & JADWAL LUANG</TechnicalLabel>
        <Text style={styles.bodySmall}>
          Digunakan agar jadwal rencana makan & olahraga tidak bentrok dengan jam kuliah/kerja Anda.
        </Text>
        <Text style={styles.label}>Seberapa aktif kegiatan harian Anda?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[
            ['sedentary', 'Banyak duduk / layar'],
            ['lightly_active', 'Aktif ringan'],
            ['moderately_active', 'Cukup aktif'],
            ['very_active', 'Sangat aktif'],
          ].map(([val, lbl]) => (
            <SecondaryButton
              key={val}
              selected={dailyActivity === val}
              style={{ width: undefined, minHeight: 44 }}
              title={dailyActivity === val ? `✓ ${lbl}` : lbl}
              onPress={() => setDailyActivity((cur) => (cur === val ? '' : val))}
            />
          ))}
        </View>
        <Text style={styles.label}>Intensitas olahraga yang Anda sanggupi</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[
            ['low', 'Ringan / Santai'],
            ['moderate', 'Sedang / Terukur'],
            ['vigorous', 'Tinggi / Intensif'],
          ].map(([val, lbl]) => (
            <SecondaryButton
              key={val}
              selected={preferredIntensity === val}
              style={{ width: undefined, minHeight: 44 }}
              title={preferredIntensity === val ? `✓ ${lbl}` : lbl}
              onPress={() => setPreferredIntensity((cur) => (cur === val ? '' : val))}
            />
          ))}
        </View>
        <Text style={styles.label}>Jam sibuk utama (kuliah / kerja / organisasi)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[
            'Senin–Jumat 08.00 – 16.00',
            'Senin–Jumat 09.00 – 17.30',
            'Shift Siang–Malam',
            'Jadwal Fleksibel',
          ].map((preset) => (
            <SecondaryButton
              key={preset}
              selected={busyHours === preset}
              style={{ width: undefined, minHeight: 44 }}
              title={busyHours === preset ? `✓ ${preset}` : preset}
              onPress={() => setBusyHours(preset)}
            />
          ))}
        </View>
        <TextField
          label="Atau tulis detail jam sibuk Anda"
          value={busyHours}
          onChangeText={setBusyHours}
          placeholder="Contoh: Kuliah Senin-Kamis 07.00-16.00, Jumat kosong sore"
        />
        <Text style={styles.label}>Waktu luang paling nyaman untuk olahraga</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[
            ['morning', 'Pagi (05.30–07.30)'],
            ['afternoon', 'Sore (16.30–18.30)'],
            ['evening', 'Malam (19.00–21.00)'],
            ['weekend_focus', 'Akhir Pekan'],
          ].map(([val, lbl]) => (
            <SecondaryButton
              key={val}
              selected={workoutTime === val}
              style={{ width: undefined, minHeight: 44 }}
              title={workoutTime === val ? `✓ ${lbl}` : lbl}
              onPress={() => setWorkoutTime((cur) => (cur === val ? '' : val))}
            />
          ))}
        </View>
        <Text style={styles.label}>Jam tidur & bangun biasa</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {['22.00 – 06.00', '23.00 – 06.30', '00.00 – 07.00'].map((preset) => (
            <SecondaryButton
              key={preset}
              selected={sleepWindow === preset}
              style={{ width: undefined, minHeight: 44 }}
              title={sleepWindow === preset ? `✓ ${preset}` : preset}
              onPress={() => setSleepWindow(preset)}
            />
          ))}
        </View>
        <TextField
          label="Atau tulis jam tidur biasa Anda"
          value={sleepWindow}
          onChangeText={setSleepWindow}
          placeholder="Contoh: 23.30 – 06.00"
        />
      </Card>
      <Card>
        <TechnicalLabel>CATATAN DATA PERSONAL SAYA</TechnicalLabel>
        <TextField
          label="Tulis informasi personal tambahan (rutinitas, jam tidur, pantangan, obat rutin, target)"
          value={personalNotes}
          onChangeText={setPersonalNotes}
          multiline
          placeholder="Contoh: Mahasiswa kuliah jam 08.00-16.00, sering begadang, tidak kuat kopi, ingin memperbaiki postur duduk dan menaikkan berat badan 3 kg."
        />
        <TextField
          label="Alergi obat atau makanan (pisahkan dengan koma)"
          value={allergiesText}
          onChangeText={setAllergiesText}
          placeholder="Contoh: ibuprofen, seafood, kacang, susu sapi"
        />
      </Card>
      <Text style={styles.label}>Tujuan kesehatan utama</Text>
      {[
        ['general_wellbeing', 'Kesejahteraan umum'],
        ['balanced_nutrition', 'Nutrisi seimbang'],
        ['active_lifestyle', 'Gaya hidup aktif'],
        ['muscle_gain', 'Meningkatkan massa otot'],
      ].map(([v, l]) => (
        <Pressable key={v} onPress={() => setGoal(v)}>
          <Card
            compact
            style={
              goal === v
                ? {
                    backgroundColor: tokens.color.primary,
                    borderColor: tokens.color.text,
                    borderWidth: 2,
                  }
                : null
            }
          >
            <Text
              style={[
                styles.body,
                { marginTop: 0 },
                goal === v && { fontFamily: fontFamilies.bodySemiBold, color: tokens.color.textOnPrimary },
              ]}
            >
              {l}
              {goal === v ? '  ✓' : ''}
            </Text>
          </Card>
        </Pressable>
      ))}
      <Text style={styles.label}>Jenis kelamin · opsional</Text>
      {[
        ['M', 'Laki-laki'],
        ['F', 'Perempuan'],
        ['unknown', 'Tidak ingin menyebutkan'],
      ].map(([v, l]) => (
        <Pressable key={v} onPress={() => setSex(v)}>
          <Card
            compact
            style={
              sex === v
                ? {
                    backgroundColor: tokens.color.primary,
                    borderColor: tokens.color.text,
                    borderWidth: 2,
                  }
                : null
            }
          >
            <Text
              style={[
                styles.body,
                { marginTop: 0 },
                sex === v && { fontFamily: fontFamilies.bodySemiBold, color: tokens.color.textOnPrimary },
              ]}
            >
              {l}
              {sex === v ? '  ✓' : ''}
            </Text>
          </Card>
        </Pressable>
      ))}
      <Text style={styles.label}>Preferensi makanan (opsional)</Text>
      {[
        ['balanced_meals', 'Gizi seimbang'],
        ['high_protein', 'Tinggi protein'],
        ['low_sugar', 'Rendah gula'],
        ['low_salt', 'Rendah garam'],
        ['gastric_friendly', 'Ramah lambung'],
        ['vegetarian', 'Vegetarian'],
      ].map(([v, l]) => (
        <Pressable key={v} onPress={() => toggleItem(setDietaryPrefs, v)}>
          <Card
            compact
            style={
              dietaryPrefs.includes(v)
                ? {
                    backgroundColor: tokens.color.primary,
                    borderColor: tokens.color.text,
                    borderWidth: 2,
                  }
                : null
            }
          >
            <Text
              style={[
                styles.body,
                { marginTop: 0 },
                dietaryPrefs.includes(v) && {
                  fontFamily: fontFamilies.bodySemiBold,
                  color: tokens.color.textOnPrimary,
                },
              ]}
            >
              {l}
              {dietaryPrefs.includes(v) ? '  ✓' : ''}
            </Text>
          </Card>
        </Pressable>
      ))}
      <Text style={styles.label}>Preferensi aktivitas fisik (opsional)</Text>
      {[
        ['walking', 'Jalan kaki'],
        ['cycling', 'Bersepeda'],
        ['running', 'Lari / Kardio'],
        ['strength', 'Latihan beban / Gym'],
        ['yoga', 'Yoga / Peregangan'],
      ].map(([v, l]) => (
        <Pressable key={v} onPress={() => toggleItem(setActivityPrefs, v)}>
          <Card
            compact
            style={
              activityPrefs.includes(v)
                ? {
                    backgroundColor: tokens.color.primary,
                    borderColor: tokens.color.text,
                    borderWidth: 2,
                  }
                : null
            }
          >
            <Text
              style={[
                styles.body,
                { marginTop: 0 },
                activityPrefs.includes(v) && {
                  fontFamily: fontFamilies.bodySemiBold,
                  color: tokens.color.textOnPrimary,
                },
              ]}
            >
              {l}
              {activityPrefs.includes(v) ? '  ✓' : ''}
            </Text>
          </Card>
        </Pressable>
      ))}
      <Text style={styles.label}>Riwayat kondisi kesehatan (opsional)</Text>
      {[
        ['gerd', 'Maag / GERD'],
        ['allergy', 'Alergi'],
        ['asthma', 'Asma'],
        ['hypertension', 'Hipertensi'],
      ].map(([v, l]) => (
        <Pressable key={v} onPress={() => toggleItem(setKnownConditions, v)}>
          <Card
            compact
            style={
              knownConditions.includes(v)
                ? {
                    backgroundColor: tokens.color.primary,
                    borderColor: tokens.color.text,
                    borderWidth: 2,
                  }
                : null
            }
          >
            <Text
              style={[
                styles.body,
                { marginTop: 0 },
                knownConditions.includes(v) && {
                  fontFamily: fontFamilies.bodySemiBold,
                  color: tokens.color.textOnPrimary,
                },
              ]}
            >
              {l}
              {knownConditions.includes(v) ? '  ✓' : ''}
            </Text>
          </Card>
        </Pressable>
      ))}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton
        title={isOnboarding ? 'Simpan & Mulai Gunakan AmbatuFit' : 'Simpan perubahan'}
        onPress={save}
        loading={busy}
        disabled={r.loading || !!r.error}
      />
      {isOnboarding && (
        <SecondaryButton title="Isi Nanti Saja" onPress={finishNavigation} />
      )}
    </Page>
  );
}


export default HealthProfileEditScreen;
