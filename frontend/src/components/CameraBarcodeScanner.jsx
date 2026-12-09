import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

let ExpoCameraView = null;
let useExpoCameraPermissions = null;
try {
  const expoCam = require('expo-camera');
  ExpoCameraView = expoCam?.CameraView || null;
  useExpoCameraPermissions = expoCam?.useCameraPermissions || null;
} catch {
  ExpoCameraView = null;
  useExpoCameraPermissions = null;
}

export function CameraBarcodeScanner({ onScanned }) {
  const [scanned, setScanned] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const permHookRes =
    typeof useExpoCameraPermissions === 'function' ? useExpoCameraPermissions() : null;
  const permission = permHookRes?.[0] || null;
  const requestPermission = permHookRes?.[1] || null;

  if (!ExpoCameraView || !useExpoCameraPermissions || Platform.OS === 'web') {
    return (
      <View
        style={{
          padding: 12,
          borderRadius: tokens.radius.sm,
          borderWidth: 1,
          borderColor: tokens.color.border,
          backgroundColor: 'rgba(255,255,255,0.06)',
          gap: 6,
        }}
      >
        <Text
          style={{
            fontFamily: fontFamilies.bodySemiBold,
            fontSize: 14,
            color: tokens.color.textOnDark,
          }}
        >
          Pemindai kamera aktif di perangkat Android / iOS (Expo Go)
        </Text>
        <Text
          style={{
            fontFamily: fontFamilies.body,
            fontSize: 13,
            color: tokens.color.mutedOnDark,
          }}
        >
          Pada peramban web atau mode pengujian, silakan ketik angka barcode (EAN-13) / Nomor Izin
          Edar di kolom bawah.
        </Text>
      </View>
    );
  }

  if (!permission) {
    return <ActivityIndicator color={tokens.color.primary} style={{ marginVertical: 12 }} />;
  }

  if (!permission.granted) {
    return (
      <View
        style={{
          padding: 14,
          borderRadius: tokens.radius.sm,
          borderWidth: 1,
          borderColor: tokens.color.primary,
          backgroundColor: 'rgba(255,255,255,0.06)',
          gap: 10,
        }}
      >
        <Text
          style={{
            fontFamily: fontFamilies.bodySemiBold,
            fontSize: 14,
            color: tokens.color.textOnDark,
          }}
        >
          Izin Kamera Diperlukan
        </Text>
        <Text
          style={{
            fontFamily: fontFamilies.body,
            fontSize: 13,
            color: tokens.color.mutedOnDark,
          }}
        >
          Izinkan akses kamera agar Anda dapat mengarahkan ponsel ke barcode (EAN-13) pada kemasan
          obat.
        </Text>
        <PrimaryButton
          title="Buka Izin Kamera"
          onPress={() => requestPermission && requestPermission()}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          height: 230,
          borderRadius: tokens.radius.md,
          overflow: 'hidden',
          borderWidth: 2,
          borderColor: tokens.color.primary,
          backgroundColor: '#000',
          position: 'relative',
        }}
      >
        <ExpoCameraView
          style={{ flex: 1 }}
          facing="back"
          enableTorch={torchOn}
          barcodeScannerSettings={{
            barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'qr'],
          }}
          onBarcodeScanned={
            scanned
              ? undefined
              : ({ data }) => {
                  if (!data) return;
                  setScanned(true);
                  setTorchOn(false);
                  onScanned?.(String(data).trim());
                }
          }
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setTorchOn((v) => !v)}
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            paddingVertical: 6,
            paddingHorizontal: 12,
            borderRadius: 999,
            backgroundColor: torchOn ? tokens.color.primary : 'rgba(17,24,39,0.78)',
            borderWidth: 1,
            borderColor: torchOn ? '#111827' : 'rgba(255,255,255,0.35)',
          }}
        >
          <Text
            style={{
              fontFamily: fontFamilies.bodySemiBold,
              fontSize: 12,
              color: torchOn ? '#111827' : '#FFFFFF',
            }}
          >
            {torchOn ? '⚡ Flash: NYALA' : '⚡ Flash: MATI'}
          </Text>
        </Pressable>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: '22%',
            left: '12%',
            right: '12%',
            bottom: '22%',
            borderWidth: 2,
            borderColor: tokens.color.primary,
            borderRadius: tokens.radius.sm,
          }}
        />
      </View>
      <Text
        style={{ fontFamily: fontFamilies.body, fontSize: 13, color: tokens.color.mutedOnDark }}
      >
        {scanned
          ? 'Barcode berhasil dipindai.'
          : 'Arahkan kotak bidik kamera tepat ke barcode kemasan obat.'}
      </Text>
      {scanned && (
        <SecondaryButton
          title="Pindai Ulang"
          onPress={() => setScanned(false)}
          style={{ backgroundColor: tokens.color.surface }}
        />
      )}
    </View>
  );
}

export default CameraBarcodeScanner;

