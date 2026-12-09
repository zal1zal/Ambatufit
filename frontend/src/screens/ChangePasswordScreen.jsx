import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  Card,
  PrimaryButton,
  StatusBadge,
  TechnicalLabel,
  TextField,
  uiStyles as styles,
} from '../components/UI';
import { getError, Page } from './screenHelpers';

export function ChangePasswordScreen({ navigation, route }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleSubmit = async () => {
    setError('');
    setNotice('');
    if (!currentPassword || currentPassword.length < 6) {
      setError('Masukkan kata sandi saat ini (minimal 6 karakter).');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (confirmPassword !== newPassword) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    if (currentPassword === newPassword) {
      setError('Kata sandi baru harus berbeda dari kata sandi saat ini.');
      return;
    }
    setBusy(true);
    try {
      const res = await ApiService.auth.changePassword(currentPassword, newPassword);
      setNotice(res?.message || 'Kata sandi berhasil diperbarui.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.ChangePassword }}
      title="Ubah Kata Sandi"
    >
      <Card compact style={{ gap: 12 }}>
        <TextField
          label="Kata Sandi Saat Ini"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder="Masukkan kata sandi saat ini"
          secureTextEntry
        />
        <TextField
          label="Kata Sandi Baru"
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="Minimal 6 karakter"
          secureTextEntry
        />
        <TextField
          label="Konfirmasi Kata Sandi Baru"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Ulangi kata sandi baru"
          secureTextEntry
        />
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {notice ? <StatusBadge label={notice} variant="active" /> : null}
        <PrimaryButton title="Simpan Kata Sandi" onPress={handleSubmit} loading={busy} />
      </Card>
    </Page>
  );
}

export default ChangePasswordScreen;
