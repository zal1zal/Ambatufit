import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import {
  Card,
  SecondaryButton,
  StatusBadge,
  uiStyles as styles,
} from '../components/UI';
import { Page } from './screenHelpers';

export function ServiceStatusScreen({ navigation, route }) {
  const [aiStatus, setAiStatus] = useState('checking');
  const [moveStatus, setMoveStatus] = useState('checking');
  const [nourishStatus, setNourishStatus] = useState('checking');
  const [medsStatus, setMedsStatus] = useState('checking');

  const checkAll = useCallback(() => {
    let alive = true;
    setAiStatus('checking');
    setMoveStatus('checking');
    setNourishStatus('checking');
    setMedsStatus('checking');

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
              if (alive) setNourishStatus(err?.status === 401 ? 'needs_login' : 'unavailable');
            });
        }
      })
      ?.catch(() => {
        if (!alive) return;
        setAiStatus('unavailable');
        if (ApiService.nourish?.isConfigured?.() && ApiService.nourish?.linkStatus) {
          ApiService.nourish
            .linkStatus()
            .then(() => {
              if (alive) setNourishStatus('available');
            })
            .catch((err) => {
              if (alive) setNourishStatus(err?.status === 401 ? 'needs_login' : 'unavailable');
            });
        } else {
          setNourishStatus('unavailable');
        }
      });

    ApiService.move
      ?.facilities?.()
      ?.then(() => {
        if (alive) setMoveStatus('available');
      })
      ?.catch(() => {
        if (ApiService.integration?.fitnessGyms) {
          ApiService.integration
            .fitnessGyms()
            .then((res) => {
              if (alive) {
                setMoveStatus(res?.provider_status === 'available' ? 'available' : 'unavailable');
              }
            })
            .catch(() => {
              if (alive) setMoveStatus('unavailable');
            });
        } else if (alive) {
          setMoveStatus('unavailable');
        }
      });

    if (ApiService.medications?.search) {
      ApiService.medications
        .search({ limit: 1 })
        .then(() => {
          if (alive) setMedsStatus('available');
        })
        .catch(() => {
          if (alive) setMedsStatus('unavailable');
        });
    } else {
      setMedsStatus('available');
    }

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => checkAll(), [checkAll]);

  const rows = [
    {
      key: 'ai',
      name: 'Analisis AI',
      status: aiStatus,
      targetRoute: ROUTES.SymptomAssessment,
      description: 'Cek Gejala tetap bisa dicatat walaupun analisis AI sedang tidak tersedia.',
    },
    {
      key: 'nourish',
      name: 'AmbatuNourish',
      status: nourishStatus,
      targetRoute: ROUTES.Nutrition,
      description: 'Integrasi target kalori, katalog produk pangan, dan catatan konsumsi harian.',
    },
    {
      key: 'move',
      name: 'AmbatuMove',
      status: moveStatus,
      targetRoute: ROUTES.Gyms,
      description: 'Direktori lokasi gym, jam operasional, peralatan, dan fasilitas olahraga.',
    },
    {
      key: 'meds',
      name: 'Informasi Obat',
      status: medsStatus,
      targetRoute: ROUTES.Medications,
      description: 'Akses katalog obat edukatif mengikuti verifikasi BPOM dan batas keselamatan.',
    },
  ];

  const badgeFor = (status) => {
    if (status === 'checking') return { label: 'Memeriksa...', variant: 'info' };
    if (status === 'available') return { label: 'Tersedia', variant: 'success' };
    if (status === 'needs_login') return { label: 'Perlu Tautan Akun', variant: 'review' };
    return { label: 'Tidak terhubung', variant: 'danger' };
  };

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.ServiceStatus }}
      title="Status Layanan"
    >
      {rows.map((row) => {
        const badge = badgeFor(row.status);
        return (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            onPress={() => navigation.navigate(row.targetRoute)}
          >
            <Card compact style={{ gap: 6 }}>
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
                <StatusBadge label={badge.label} variant={badge.variant} />
              </View>
              <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.textMuted }]}>
                {row.description}
              </Text>
              <Text style={[styles.link, { marginTop: 0 }]}>Buka fitur ›</Text>
            </Card>
          </Pressable>
        );
      })}

      <SecondaryButton title="Periksa Ulang Status Layanan" onPress={checkAll} />
    </Page>
  );
}

export default ServiceStatusScreen;
