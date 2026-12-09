import React from 'react';
import { Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import {
  AccordionSection,
  Card,
  OrganSystemVisual,
  SafetyNotice,
  StatusBadge,
  uiStyles as styles,
} from '../components/UI';
import { useRemote, DataState, Page } from './screenHelpers';

export function DiseaseDetailScreen({ navigation, route }) {
  const id = route?.params?.disease_id;
  const r = useRemote(
    () => (id ? ApiService.diseases.get(id) : Promise.reject(new Error('ID penyakit tidak ada.'))),
    [id],
    navigation,
  );
  const d = r.data;
  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.DiseaseDetail }}
      title="Detail Penyakit"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {d && (
        <>
          <Card compact>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <OrganSystemVisual icdCode={d.icd_code} size={50} />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <StatusBadge
                  label={d.icd_code ? `ICD-10 ${d.icd_code}` : 'Referensi'}
                  variant="info"
                />
                <Text style={[styles.cardTitle, { marginTop: 0 }]}>{d.indonesian_name || d.canonical_name}</Text>
                {d.english_name ? (
                  <Text style={[styles.bodySmall, { marginTop: 0 }]}>{d.english_name}</Text>
                ) : null}
              </View>
            </View>
            {(d.synonyms || []).length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                {d.synonyms.slice(0, 4).map((syn, idx) => (
                  <StatusBadge key={`syn-${idx}`} label={syn} variant="suggested" />
                ))}
              </View>
            )}
          </Card>
          {d.short_description ? (
            <Card compact>
              <Text style={styles.cardTitle}>Ringkasan</Text>
              <Text style={[styles.body, { marginTop: 0 }]}>{d.short_description}</Text>
            </Card>
          ) : null}
          {d.symptoms ? (
            <Card compact>
              <Text style={styles.cardTitle}>Gejala</Text>
              <Text style={[styles.body, { marginTop: 0 }]}>{d.symptoms}</Text>
            </Card>
          ) : null}
          {d.causes || d.risk_factors || d.prevention_management ? (
            <AccordionSection
              title="Penyebab, Risiko & Pencegahan"
              summary={d.causes || d.risk_factors || d.prevention_management}
            >
              {d.causes ? <Text style={styles.body}>Penyebab: {d.causes}</Text> : null}
              {d.risk_factors ? <Text style={styles.body}>Faktor risiko: {d.risk_factors}</Text> : null}
              {d.prevention_management ? (
                <Text style={styles.body}>Pencegahan: {d.prevention_management}</Text>
              ) : null}
            </AccordionSection>
          ) : null}
          {(d.source_references || [])
            .map((s) => (typeof s === 'string' ? s.trim() : s?.title || s?.name || s?.url || ''))
            .filter(Boolean).length > 0 ? (
            <AccordionSection title="Sumber Referensi">
              {(d.source_references || [])
                .map((s) => (typeof s === 'string' ? s.trim() : s?.title || s?.name || s?.url || ''))
                .filter(Boolean)
                .map((label, idx) => (
                  <Text key={idx} style={[styles.bodySmall, { marginTop: 0 }]}>
                    • {label}
                  </Text>
                ))}
            </AccordionSection>
          ) : null}
          <SafetyNotice
            level="info"
            message={d.disclaimer || 'Informasi ini bersifat edukatif dan bukan pengganti diagnosis dokter.'}
          />
        </>
      )}
    </Page>
  );
}

export default DiseaseDetailScreen;
