import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import {
  Card,
  PrimaryButton,
  StatusBadge,
  uiStyles as styles,
} from '../components/UI';
import { Page } from './screenHelpers';

export function ServiceStatusScreen({ navigation, route }) {
  const [aiStatus, setAiStatus] = useState('checking');
  const [moveStatus, setMoveStatus] = useState('checking');
  const [nourishStatus, setNourishStatus] = useState('checking');

  useEffect(() => {
    let alive = true;
    ApiService.system
      ?.capabilities?.()
      ?.then((res) => {
        if (!alive) return;
        const ok =
          res?.ai_inference === 'available' ||
          res?.ml_assessment?.status === 'available' ||
          res?.ai_available === true;
        setAiStatus(ok ? 'available' : 'unavailable');
        if (res?.nutrition_integration === 'available') {
          setNourishStatus('available');
        } else if (!ApiService.nourish?.isConfigured?.()) {
          setNourishStatus('unavailable');
        } else {
          ApiService.nourish
            ?.linkStatus?.()
            ?.then(() => {
              if (alive) setNourishStatus('available');
            })
            ?.catch((err) => {
              if (alive) setNourishStatus(err?.status === 401 ? 'available' : 'unavailable');
            });
        }
      })
      ?.catch(() => {
        if (alive) {
          setAiStatus('unavailable');
          setNourishStatus('unavailable');
        }
      });

    ApiService.move
      ?.facilities?.()
      ?.then(() => {
        if (alive) setMoveStatus('available');
      })
      ?.catch(() => {
        if (alive) setMoveStatus('unavailable');
      });

    return () => {
      alive = false;
    };
  }, []);

  const rows = [
    {
      key: 'ai',
      name: 'Analisis AI',
      ok: aiStatus === 'available',
      checking: aiStatus === 'checking',
      description: 'Cek Gejala tetap bisa dicatat walaupun analisis AI sedang tidak tersedia.',
    },
    {
      key: 'nourish',
      name: 'AmbatuNourish',
      ok: nourishStatus === 'available',
      checking: nourishStatus === 'checking',
      description: 'Integrasi target kalori dan catatan konsumsi makanan harian.',
    },
    {
      key: 'move',
      name: 'AmbatuMove',
      ok: moveStatus === 'available',
      checking: moveStatus === 'checking',
      description: 'Direktori lokasi gym, jam operasional, dan fasilitas olahraga.',
    },
    {
      key: 'meds',
      name: 'Informasi Obat',
      ok: true,
      checking: false,
      description: 'Akses katalog obat edukatif mengikuti verifikasi katalog dan batas keselamatan.',
    },
  ];

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.ServiceStatus }}
      title="Status Layanan"
    >
      {rows.map((row) => (
        <Card key={row.key} compact style={{ gap: 6 }}>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Text style={[styles.cardTitle, { marginTop: 0, flexShrink: 1 }]}>{row.name}</Text>
            <StatusBadge
              label={row.checking ? 'Memeriksa...' : row.ok ? 'Tersedia' : 'Tidak terhubung'}
              variant={row.checking ? 'info' : row.ok ? 'success' : 'danger'}
            />
          </View>
          <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.textMuted }]}>
            {row.description}
          </Text>
        </Card>
      ))}

      <PrimaryButton
        title="Kembali ke Beranda"
        onPress={() => navigation.navigate(ROUTES.MainTabs, { screen: ROUTES.Home })}
      />
    </Page>
  );
}

export default ServiceStatusScreen;
