import { CameraView, useCameraPermissions } from 'expo-camera';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from 'react-native';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

export function CameraBarcodeScanner({ onScanned }) {
  const [scanned, setScanned] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const autoRequestedRef = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();

  useEffect(() => {
    if (Platform.OS === 'web' || !permission || permission.granted || autoRequestedRef.current) {
      return;
    }
    if (permission.canAskAgain !== false && typeof requestPermission === 'function') {
      autoRequestedRef.current = true;
      requestPermission().catch(() => {});
    }
  }, [permission, requestPermission]);

  if (!CameraView || Platform.OS === 'web') {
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
          title={
            permission.canAskAgain === false
              ? 'Buka Pengaturan Izin Kamera'
              : 'Izinkan Akses Kamera'
          }
          onPress={() => {
            if (permission.canAskAgain === false) {
              Linking.openSettings?.().catch(() => {});
            } else if (typeof requestPermission === 'function') {
              requestPermission().catch(() => {});
            }
          }}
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
        <CameraView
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

