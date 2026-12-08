import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Image,
  Linking,
  Text,
  View,
  Pressable,
  useWindowDimensions,
} from 'react-native';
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

export function LoginScreen({ navigation }) {
  const auth = useAuth();
  const { height: windowHeight } = useWindowDimensions();
  const isShortScreen = (windowHeight || 844) < 760;
  const [mode, setMode] = useState('login'),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [displayName, setDisplayName] = useState(''),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [validation, setValidation] = useState({}),
    [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo?.isReduceMotionEnabled?.()
      .then((val) => {
        if (active && val) setReduceMotion(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const submit = async () => {
    const e = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'Masukkan alamat email yang valid.';
    if (!password) e.password = 'Masukkan kata sandi.';
    else if (mode === 'register' && password.length < 6) {
      e.password = 'Kata sandi minimal 6 karakter.';
    }
    setValidation(e);
    setError('');
    setNotice('');
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const cleanEmail = email.trim();
      if (mode === 'register') {
        const cleanName = displayName.trim();
        await (auth.register
          ? auth.register(cleanEmail, password, cleanName || undefined)
          : ApiService.auth.register(cleanEmail, password, cleanName || undefined));
        setNotice('Akun berhasil didaftarkan. Masuk otomatis ke sesi Anda...');
        await auth.login(cleanEmail, password);
      } else {
        await auth.login(cleanEmail, password);
      }
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ScreenShell
      accentBarHeight={8}
      includeBottomInset
      contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: 48, gap: 0 }}
    >
      <View
        style={{
          backgroundColor: tokens.color.surfaceDark,
          paddingHorizontal: 20,
          paddingTop: isShortScreen ? 14 : 20,
          paddingBottom: isShortScreen ? 16 : 24,
          borderBottomWidth: 6,
          borderBottomColor: tokens.color.primary,
          gap: isShortScreen ? 10 : 16,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image
            source={assets.logo}
            accessibilityLabel="AMBATUFIT PERSONAL HEALTH INTELLIGENCE"
            resizeMode="contain"
            style={{ width: '100%', height: 56, alignSelf: 'flex-start' }}
          />
        </View>
        <View style={{ height: 1, backgroundColor: tokens.color.surfaceDarkRaised }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'stretch' }}>
          <View style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontFamily: fontFamilies.display,
                fontSize: 42,
                lineHeight: 46,
                letterSpacing: -0.5,
                color: tokens.color.textOnDark,
              }}
            >
              {mode === 'register' ? 'BUAT AKUN' : 'SELAMAT'}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontFamily: fontFamilies.display,
                fontSize: 42,
                lineHeight: 46,
                letterSpacing: -0.5,
                color: tokens.color.primary,
              }}
            >
              {mode === 'register' ? 'AMBATUFIT.' : 'DATANG LAGI.'}
            </Text>
          </View>
          <View
            style={{
              width: 6,
              backgroundColor: tokens.color.primary,
              marginVertical: 4,
            }}
          />
        </View>
        <Text
          style={{
            fontFamily: fontFamilies.body,
            fontSize: 14,
            lineHeight: 21,
            color: tokens.color.mutedOnDark,
          }}
        >
          {mode === 'register'
            ? 'Daftar akun baru untuk menyimpan profil, penilaian gejala, dan rencana personal.'
            : `Lanjutkan perjalanan kesehatanmu dengan aman.${reduceMotion ? ' (Reduced Motion)' : ''}`}
        </Text>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 12 }}>
        <View style={{ gap: 6 }}>
          <TechnicalLabel>AUTH / AKSES AKUN</TechnicalLabel>
          <Text style={styles.subtitle}>
            {mode === 'register'
              ? 'Lengkapi data akun di bawah untuk mulai menggunakan AmbatuFit.'
              : 'Masuk untuk mengakses data yang tersimpan.'}
          </Text>
        </View>

        {mode === 'register' && (
          <TextField
            label="Nama tampilan · opsional"
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Contoh: Budi Santoso"
          />
        )}
        <TextField
          label="Alamat email"
          value={email}
          onChangeText={setEmail}
          placeholder="nama@contoh.com"
          keyboardType="email-address"
          autoCapitalize="none"
          error={validation.email}
        />
        <TextField
          label="Kata sandi"
          value={password}
          onChangeText={setPassword}
          placeholder="Masukkan kata sandi"
          secureTextEntry
          error={validation.password}
        />
        {notice ? <Text style={styles.bodySmall}>{notice}</Text> : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <PrimaryButton
          title={mode === 'register' ? 'Daftar Akun' : 'Masuk ke AmbatuFit'}
          accessibilityLabel={mode === 'register' ? 'Daftar Akun' : 'Masuk'}
          onPress={submit}
          loading={busy}
        />
        <SecondaryButton
          title={mode === 'register' ? 'Sudah punya akun? Masuk' : 'Daftar Akun Baru'}
          onPress={() => {
            setMode((m) => (m === 'register' ? 'login' : 'register'));
            setError('');
            setNotice('');
            setValidation({});
          }}
        />

        <View
          style={{
            marginTop: 8,
            padding: 14,
            borderRadius: tokens.radius.md,
            borderWidth: 1,
            borderColor: tokens.color.border,
            backgroundColor: tokens.color.accentBackground,
            gap: 4,
          }}
        >
          <Text style={[styles.micro, { color: tokens.color.text }]}>
            AKSES AMAN / PERSONAL HEALTH INTELLIGENCE
          </Text>
          <Text style={[styles.bodySmall, { marginTop: 0 }]}>
            Penilaian awal bersifat informatif, bukan diagnosis medis.
          </Text>
        </View>
      </View>
    </ScreenShell>
  );
}

export default LoginScreen;
