import React from 'react';
import { Linking, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { t } from '../theme/copy';
import { tokens } from '../theme/tokens';
import {
  AccordionSection,
  Card,
  DarkHeroCard,
  PrimaryButton,
  SafetyNotice,
  SecondaryButton,
  StatusBadge,
  uiStyles as styles,
} from '../components/UI';
import { useRemote, DataState, Page } from './screenHelpers';

export function AssessmentResultScreen({ navigation, route }) {
  const id = route?.params?.assessment_id;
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
  const isUrgent = status === 'safety_alert' || a?.safety?.level === 'urgent';
  const isUnavailable = status === 'model_unavailable' || a?.ml_assessment?.status === 'unavailable';

  return (
    <Page
      navigation={navigation}
      route={route}
      title={isUrgent ? 'Perlu Bantuan Medis' : 'Hasil Penilaian'}
    >
      <DataState loading={remote.loading} error={remote.error} reload={remote.reload} />
      {a && (
        <>
          {isUrgent ? (
            <SafetyNotice level="urgent" message={a.safety?.message || t('assessment.urgent')} />
          ) : isUnavailable ? (
            <SafetyNotice
              level="review_recommended"
              title="Analisis AI tidak tersedia"
              message={t('assessment.model_unavailable')}
            />
          ) : a?.safety?.level === 'review_recommended' ? (
            <SafetyNotice
              level="review_recommended"
              title="Perlu Tinjauan Dokter"
              message={
                a.safety?.message ||
                'Disarankan meninjau keluhan Anda bersama tenaga profesional.'
              }
            />
          ) : null}

          <Card>
            <Text style={styles.cardTitle}>Ringkasan Gejala</Text>
            <Text style={styles.body}>{a.summary || 'Ringkasan belum tersedia.'}</Text>
          </Card>

          {(a.follow_up_actions || []).length > 0 ? (
            <Card>
              <Text style={styles.cardTitle}>Langkah Selanjutnya</Text>
              {(a.follow_up_actions || []).map((x, i) => (
                <Text key={`f${i}`} style={styles.body}>
                  ✓ {x}
                </Text>
              ))}
            </Card>
          ) : null}

          {(a.general_information || []).length > 0 ? (
            <AccordionSection
              title="Informasi Tambahan"
              summary={a.general_information[0]}
            >
              {(a.general_information || []).map((x, i) => (
                <Text key={i} style={styles.body}>
                  • {x}
                </Text>
              ))}
            </AccordionSection>
          ) : null}

          <SafetyNotice
            level="info"
            message={a.disclaimer || t('assessment.disclaimer')}
          />

          <DarkHeroCard>
            <Text style={[styles.cardTitle, { color: tokens.color.textOnDark, marginTop: 0 }]}>
              {isUrgent
                ? 'Tindak lanjut setelah penanganan darurat'
                : 'Konsultasi Tenaga Profesional'}
            </Text>
            <Text style={[styles.bodySmall, { color: tokens.color.mutedOnDark, marginTop: 0 }]}>
              {isUrgent
                ? 'Utamakan layanan gawat darurat terlebih dahulu, lalu jadwalkan kontrol dokter.'
                : 'Diskusikan hasil penilaian ini dengan dokter atau ahli gizi.'}
            </Text>
            <View style={{ gap: 8, marginTop: 4 }}>
              {isUrgent ? (
                <>
                  <PrimaryButton
                    title="Hubungi Layanan Darurat (119)"
                    onPress={() => {
                      Linking.openURL('tel:119').catch(() => {});
                    }}
                  />
                  <SecondaryButton
                    title="Konsultasi Dokter Lanjutan"
                    onPress={() =>
                      navigation.navigate(ROUTES.Professionals, {
                        assessment_id: id,
                        specialty: 'doctor',
                      })
                    }
                  />
                </>
              ) : (
                <>
                  <PrimaryButton
                    title="Cari Tenaga Profesional"
                    onPress={() =>
                      navigation.navigate(ROUTES.Professionals, {
                        assessment_id: id,
                        specialty: 'doctor',
                      })
                    }
                  />
                  <SecondaryButton
                    title="Konsultasi Ahli Gizi"
                    onPress={() =>
                      navigation.navigate(ROUTES.Professionals, {
                        assessment_id: id,
                        specialty: 'dietitian',
                      })
                    }
                  />
                </>
              )}
            </View>
          </DarkHeroCard>

          {!isUrgent && (
            <>
              <View
                style={[
                  styles.notice,
                  {
                    backgroundColor: tokens.color.accentBackground,
                    borderColor: tokens.color.accent,
                    gap: 10,
                  },
                ]}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        fontSize: 15,
                        lineHeight: 20,
                        marginTop: 0,
                        color: tokens.color.accent,
                        flex: 1,
                        minWidth: 0,
                      },
                    ]}
                  >
                    Informasi Obat Edukatif
                  </Text>
                  <View style={{ flexShrink: 0 }}>
                    <StatusBadge label="Bukan Resep" variant="info" />
                  </View>
                </View>
                <Text style={[styles.bodySmall, { marginTop: 0, color: tokens.color.text }]}>
                  Lihat referensi obat bebas & bebas terbatas yang relevan dengan keluhan Anda, lengkap dengan peringatan keamanan dan kontraindikasi.
                </Text>
                <SecondaryButton
                  title="Buka Informasi Obat Edukatif"
                  onPress={() =>
                    navigation.navigate(ROUTES.Medications, {
                      assessment_id: id,
                      fallback_otc: true,
                    })
                  }
                  style={{ minHeight: 44 }}
                />
              </View>

              <Card compact style={{ gap: 8 }}>
                <Text style={[styles.cardTitle, { marginTop: 0 }]}>
                  Sesuaikan Rencana & Aktivitas Gym
                </Text>
                <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                  Bawa hasil penilaian ini ke Rencana Personal agar jadwal, gizi, dan rekomendasi gym langsung disesuaikan dengan keluhan Anda.
                </Text>
                <PrimaryButton
                  title="Buat Rencana Personal dari Hasil Ini"
                  onPress={() =>
                    navigation.navigate(ROUTES.PersonalizedPlan, {
                      initialComplaint: (a.summary || '').slice(0, 140),
                      assessmentSummary: a.summary || '',
                    })
                  }
                />
                <SecondaryButton
                  title="Tanya Asisten AI tentang Hasil Ini"
                  onPress={() =>
                    navigation.navigate(ROUTES.AssistantChat, {
                      initialPrompt: `Saya baru saja melakukan cek gejala dengan ringkasan: "${(a.summary || '').slice(0, 180)}". Apa yang perlu saya perhatikan dan aktivitas apa yang aman?`,
                    })
                  }
                />
              </Card>
            </>
          )}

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
