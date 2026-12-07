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
  DarkHeroCard,
  PrimaryButton,
  SafetyNotice,
  SecondaryButton,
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

export function AssessmentResultScreen({ navigation, route }) {
  const id = route.params?.assessment_id;
  const remote = useRemote(
    () =>
      id
        ? ApiService.assessments.get(id)
        : Promise.reject(new Error('ID penilaian tidak tersedia.')),
    [id],
    navigation,
  );
  const a = remote.data;
  const status = a?.status;
  return (
    <Page
      navigation={navigation}
      route={route}
      eyebrow={
        status === 'safety_alert' || a?.safety?.level === 'urgent'
          ? 'AMBATUFIT / PERINGATAN DARURAT'
          : 'AMBATUFIT / HASIL PENILAIAN'
      }
      title="HASIL PENILAIAN"
      subtitle="Ringkasan yang tersimpan pada akun Anda"
    >
      <DataState loading={remote.loading} error={remote.error} reload={remote.reload} />
      {a && (
        <>
          {status === 'safety_alert' || a.safety?.level === 'urgent' ? (
            <>
              <SafetyNotice level="urgent" message={a.safety?.message || t('assessment.urgent')} />
              <Card>
                <TechnicalLabel>RINGKASAN PENILAIAN AWAL</TechnicalLabel>
                <Text style={styles.body}>{a.summary || 'Ringkasan belum tersedia.'}</Text>
              </Card>
            </>
          ) : status === 'model_unavailable' || a.ml_assessment?.status === 'unavailable' ? (
            <>
              <SafetyNotice level="review_recommended" message={t('assessment.model_unavailable')} />
              <Card>
                <TechnicalLabel>RINGKASAN PENILAIAN AWAL</TechnicalLabel>
                <Text style={styles.body}>{a.summary || 'Ringkasan belum tersedia.'}</Text>
              </Card>
            </>
          ) : (
            <Card>
              <TechnicalLabel>RINGKASAN PENILAIAN AWAL</TechnicalLabel>
              <Text style={styles.cardTitle}>Ringkasan informasi awal</Text>
              <Text style={styles.body}>{a.summary || 'Ringkasan belum tersedia.'}</Text>
            </Card>
          )}
          <Card>
            <TechnicalLabel>INFORMASI & TINDAK LANJUT</TechnicalLabel>
            <Text style={styles.cardTitle}>Informasi umum</Text>
            {(a.general_information || []).map((x, i) => (
              <Text key={i} style={styles.body}>
                {x}
              </Text>
            ))}
            {(a.follow_up_actions || []).map((x, i) => (
              <Text key={`f${i}`} style={styles.body}>
                {x}
              </Text>
            ))}
            <Text style={styles.bodySmall}>{a.disclaimer || t('assessment.disclaimer')}</Text>
          </Card>
          <DarkHeroCard>
            <TechnicalLabel dark>UNDANGAN KONSULTASI KONTEKSTUAL</TechnicalLabel>
            <Text style={[styles.cardTitle, { color: tokens.color.textOnDark, marginTop: 0 }]}>
              {status === 'safety_alert' || a.safety?.level === 'urgent'
                ? 'Tindak lanjut medis setelah penanganan darurat'
                : a.safety?.level === 'review_recommended' || status === 'model_unavailable'
                  ? 'Disarankan konsultasi dengan tenaga profesional'
                  : 'Diskusikan keluhan Anda bersama tenaga profesional'}
            </Text>
            <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0 }]}>
              {status === 'safety_alert' || a.safety?.level === 'urgent'
                ? 'Utamakan layanan gawat darurat terlebih dahulu. Setelah kondisi darurat tertangani, Anda dapat menjadwalkan tindak lanjut dengan dokter pada direktori AmbatuFit.'
                : a.safety?.level === 'review_recommended'
                  ? 'Aturan keamanan mendeteksi keluhan yang memerlukan peninjauan klinis sebelum memulai aktivitas fisik berat atau swamedikasi.'
                  : status === 'model_unavailable'
                    ? 'Karena layanan penilaian otomatis sedang tidak tersedia, Anda dapat langsung berkonsultasi dengan dokter atau ahli gizi dan membagikan ringkasan keluhan ini atas persetujuan Anda.'
                    : 'Bila keluhan berlangsung lebih dari 3 hari atau Anda membutuhkan panduan nutrisi dan pemulihan terarah, jadwalkan sesi dengan dokter atau ahli gizi.'}
            </Text>
            <View style={{ gap: 8, marginTop: 4 }}>
              {status !== 'safety_alert' ? (
                <PrimaryButton
                  title="Cari Tenaga Profesional"
                  onPress={() =>
                    navigation.navigate(ROUTES.Professionals, {
                      assessment_id: id,
                      specialty: 'doctor',
                    })
                  }
                />
              ) : (
                <SecondaryButton
                  title="Konsultasi Dokter Lanjutan"
                  onPress={() =>
                    navigation.navigate(ROUTES.Professionals, {
                      assessment_id: id,
                      specialty: 'doctor',
                    })
                  }
                />
              )}
              <SecondaryButton
                title="Konsultasi Ahli Gizi"
                onPress={() =>
                  navigation.navigate(ROUTES.Professionals, {
                    assessment_id: id,
                    specialty: 'dietitian',
                  })
                }
              />
            </View>
          </DarkHeroCard>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate(ROUTES.Medications, { assessment_id: id })}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 14,
              paddingHorizontal: 14,
              borderRadius: tokens.radius.md,
              borderWidth: 1,
              borderColor: tokens.color.accent,
              backgroundColor: pressed ? tokens.color.grid : tokens.color.accentBackground,
            })}
          >
            <Text style={[styles.bodySmall, { color: tokens.color.text, marginTop: 0 }]}>
              Informasi Obat / katalog edukatif
            </Text>
            <Text style={{ fontSize: 18, color: tokens.color.accent, fontFamily: fontFamilies.bodySemiBold }}>
              ›
            </Text>
          </Pressable>
          <SafetyNotice
            level="info"
            title="BATAS INFORMASI / EDUKATIF"
            message={a.disclaimer || t('assessment.disclaimer')}
          />
          <SecondaryButton
            title="Lihat riwayat"
            onPress={() => navigation.navigate(ROUTES.AssessmentHistory)}
          />
        </>
      )}
    </Page>
  );
}


export default AssessmentResultScreen;
