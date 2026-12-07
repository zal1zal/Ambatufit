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
  Card,
  StatusBadge,
  TechnicalLabel,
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
      eyebrow="AMBATUFIT / DISEASE DETAIL"
      title="INFORMASI PENYAKIT"
      subtitle="Data bersumber terverifikasi (field kosong berarti belum tersedia di sumber)"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {d && (
        <>
          <Card compact>
            <StatusBadge
              label={d.icd_code ? `ICD-10: ${d.icd_code}` : 'REFERENSI PENYAKIT'}
              variant="info"
            />
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>{d.indonesian_name || d.canonical_name}</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Nama resmi / Inggris: {d.english_name || d.canonical_name}
            </Text>
            {(d.synonyms || []).length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                {d.synonyms.map((syn, idx) => (
                  <StatusBadge key={`syn-${idx}`} label={syn} variant="suggested" />
                ))}
              </View>
            )}
            {(d.lay_terms || []).length > 0 && (
              <Text style={[styles.bodySmall, { marginTop: 2 }]}>
                Istilah awam: {d.lay_terms.join(', ')}
              </Text>
            )}
          </Card>
          <Card compact>
            <TechnicalLabel>RINGKASAN</TechnicalLabel>
            <Text style={[styles.body, { marginTop: 0 }]}>
              {d.short_description || 'Belum tersedia pada sumber terverifikasi.'}
            </Text>
          </Card>
          <Card compact>
            <TechnicalLabel>GEJALA TERKAIT SUMBER</TechnicalLabel>
            <Text style={[styles.body, { marginTop: 0 }]}>
              {d.symptoms || 'Belum tersedia secara terstruktur dari sumber.'}
            </Text>
          </Card>
          <Card compact>
            <TechnicalLabel>PENYEBAB & PENCEGAHAN</TechnicalLabel>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Penyebab: {d.causes || 'Belum tersedia dari sumber klinis terindeks.'}
            </Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]}>
              Faktor risiko: {d.risk_factors || 'Belum tersedia dari sumber klinis terindeks.'}
            </Text>
          </Card>
          <Card compact>
            <TechnicalLabel>SUMBER REFERENSI</TechnicalLabel>
            {(d.source_references || []).map((s, idx) => (
              <Text key={idx} style={[styles.bodySmall, { marginTop: 0 }]}>
                • [{s.source_id}] {s.title} ({s.url})
              </Text>
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}


export default DiseaseDetailScreen;
