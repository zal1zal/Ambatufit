import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { ProfessionalCard, SecondaryButton } from '../components/UI';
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
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[
          ['', 'Semua'],
          ['doctor', 'Dokter'],
          ['dietitian', 'Ahli gizi'],
        ].map(([v, l]) => (
          <SecondaryButton
            key={l}
            selected={specialty === v}
            style={{ flex: 1, minHeight: 44, paddingHorizontal: 8 }}
            title={l}
            onPress={() => setSpecialty(v)}
          />
        ))}
      </View>
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={items.length ? '' : 'Direktori tenaga profesional belum tersedia.'}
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
