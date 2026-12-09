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
          backgroundColor: tokens.color.background,
          gap: 6,
        }}
      >
        <Text
          style={{
            fontFamily: fontFamilies.bodySemiBold,
            fontSize: 14,
            lineHeight: 20,
            color: tokens.color.text,
          }}
        >
          Pemindai kamera tersedia di aplikasi Android dan iOS
        </Text>
        <Text
          style={{
            fontFamily: fontFamilies.body,
            fontSize: 14,
            lineHeight: 20,
            color: tokens.color.textMuted,
          }}
        >
          Pada peramban web, masukkan nomor barcode (EAN-13) atau Nomor Izin Edar di kolom bawah.
        </Text>
      </View>
    );
  }

  if (!permission) {
    return <ActivityIndicator color={tokens.color.accent} style={{ marginVertical: 12 }} />;
  }

  if (!permission.granted) {
    return (
      <View
        style={{
          padding: 14,
          borderRadius: tokens.radius.sm,
          borderWidth: 1,
          borderColor: tokens.color.accent,
          backgroundColor: tokens.color.accentBackground,
          gap: 10,
        }}
      >
        <Text
          style={{
            fontFamily: fontFamilies.bodySemiBold,
            fontSize: 15,
            lineHeight: 21,
            color: tokens.color.text,
          }}
        >
          Izin Kamera Diperlukan
        </Text>
        <Text
          style={{
            fontFamily: fontFamilies.body,
            fontSize: 14,
            lineHeight: 20,
            color: tokens.color.text,
          }}
        >
          Izinkan akses kamera agar Anda dapat memindai barcode pada kemasan obat.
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
            minHeight: 44,
            justifyContent: 'center',
            paddingVertical: 8,
            paddingHorizontal: 14,
            borderRadius: 999,
            backgroundColor: torchOn ? tokens.color.primary : 'rgba(17,24,39,0.82)',
            borderWidth: 1,
            borderColor: torchOn ? '#111827' : 'rgba(255,255,255,0.35)',
          }}
        >
          <Text
            style={{
              fontFamily: fontFamilies.bodySemiBold,
              fontSize: 13,
              color: torchOn ? '#111827' : '#FFFFFF',
            }}
          >
            {torchOn ? 'Senter: Nyala' : 'Senter: Mati'}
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
        style={{ fontFamily: fontFamilies.body, fontSize: 14, lineHeight: 20, color: tokens.color.textMuted }}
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

