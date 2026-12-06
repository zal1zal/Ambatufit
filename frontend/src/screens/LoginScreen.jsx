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

export function LoginScreen({ navigation }) {
  const auth = useAuth();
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
    <ScreenShell>
      <TechnicalLabel>AMBATUFIT / AUTH.01</TechnicalLabel>
      <PageTitle
        title={mode === 'register' ? 'DAFTAR AKUN' : 'MASUK'}
        subtitle="PERSONAL HEALTH INTELLIGENCE / akses aman"
      />
      <Card dark>
        <Image
          source={assets.logo}
          accessibilityLabel="AMBATUFIT PERSONAL HEALTH INTELLIGENCE"
          resizeMode="contain"
          style={{ width: '100%', height: 64, alignSelf: 'flex-start' }}
        />
        <TechnicalLabel dark>
          IDENTITY / 01{reduceMotion ? ' • REDUCED MOTION' : ''}
        </TechnicalLabel>
        <Text style={[styles.cardTitle, { color: tokens.color.textOnDark }]}>
          Selamat datang di AmbatuFit
        </Text>
        <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}>
          Masuk atau daftar akun baru untuk mengakses penilaian gejala, panduan personal, informasi obat edukatif, dan riwayat kesehatan.
        </Text>
      </Card>
      <Card>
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
          error={validation.email}
        />
        <TextField
          label="Kata sandi"
          value={password}
          onChangeText={setPassword}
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
          title={mode === 'register' ? 'Daftar Akun' : 'Masuk'}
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
      </Card>
      <Text style={styles.bodySmall}>
        Akun dibuat melalui layanan AmbatuFit. Demo login tetap memakai autentikasi backend.
      </Text>
    </ScreenShell>
  );
}

export default LoginScreen;
