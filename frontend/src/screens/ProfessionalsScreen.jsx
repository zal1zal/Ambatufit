import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { Card, ProfessionalCard, SecondaryButton, StatusBadge, uiStyles as styles } from '../components/UI';
import { records, useRemote, DataState, Page } from './screenHelpers';

export function ProfessionalsScreen({ navigation, route }) {
  const [specialty, setSpecialty] = useState(() => route?.params?.specialty || '');
  useEffect(() => {
    if (route?.params?.specialty !== undefined) {
      setSpecialty(route.params.specialty);
    }
  }, [route?.params?.specialty]);
  const r = useRemote(() => ApiService.professionals.list(specialty), [specialty], navigation);
  const items = records(r.data);
  return (
    <Page
      navigation={navigation}
      route={route}
      title="Tenaga Profesional"
    >
      {route?.params?.assessment_id ? (
        <Card compact tone="accent" style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text style={[styles.bodySmall, { marginTop: 0, flex: 1 }]}>
              Ringkasan hasil cek gejala siap dilampirkan saat Anda memilih jadwal konsultasi.
            </Text>
            <StatusBadge label="Penilaian terlampir" variant="info" />
          </View>
        </Card>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[
          ['', 'Semua'],
          ['doctor', 'Dokter'],
          ['dietitian', 'Ahli gizi'],
        ].map(([v, l]) => (
          <SecondaryButton
            key={l}
            selected={specialty === v}
            style={{ flex: 1, width: undefined, minHeight: 44, paddingHorizontal: 8 }}
            title={l}
            onPress={() => setSpecialty(v)}
          />
        ))}
      </View>
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={
          items.length
            ? ''
            : specialty === 'doctor'
              ? 'Belum ada dokter yang tersedia saat ini.'
              : specialty === 'dietitian'
                ? 'Belum ada ahli gizi yang tersedia saat ini.'
                : 'Direktori tenaga profesional belum tersedia.'
        }
      />
      {items.map((x) => (
        <ProfessionalCard
          key={x.id}
          item={x}
          onPress={() =>
            navigation.navigate(ROUTES.ProfessionalDetail, {
              professional_id: x.id,
              professional_name: x.display_name,
              professional_specialty: x.specialty,
              assessment_id: route?.params?.assessment_id,
            })
          }
        />
      ))}
    </Page>
  );
}

export default ProfessionalsScreen;
