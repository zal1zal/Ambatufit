import React from 'react';
import { Text } from 'react-native';
import { ApiService } from '../services/ApiService';
import {
  AccordionSection,
  Card,
  SafetyNotice,
  formatSlotDateParts,
  uiStyles as styles,
} from '../components/UI';
import { useRemote, DataState, Page } from './screenHelpers';

export function ProfessionalSharedAssessmentScreen({ navigation, route }) {
  const id = route?.params?.booking_id;
  const r = useRemote(
    () =>
      id
        ? ApiService.professional.sharedAssessment(id)
        : Promise.reject(new Error('ID pemesanan tidak tersedia.')),
    [id],
    navigation,
  );
  const shared = r.data;
  const createdParts = shared?.created_at ? formatSlotDateParts(shared.created_at) : null;
  return (
    <Page
      navigation={navigation}
      route={route}
      title="Ringkasan Pra-Konsultasi"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {shared && (
        <>
          <SafetyNotice
            level={shared.safety_level || 'none'}
            message={
              shared.safety_level === 'urgent'
                ? 'Terdeteksi indikator urgensi tinggi pada penilaian pasien.'
                : shared.safety_level === 'review_recommended'
                  ? 'Disarankan peninjauan klinis lebih lanjut selama sesi konsultasi.'
                  : 'Tidak ada indikator gawat darurat otomatis pada penilaian ini.'
            }
          />
          <Card>
            <Text style={styles.cardTitle}>Ringkasan Penilaian Pasien</Text>
            <Text style={styles.body}>{shared.summary || 'Ringkasan terbatas tersedia.'}</Text>
            {createdParts ? (
              <Text style={styles.bodySmall}>
                Dicatat: {createdParts.day}, {createdParts.date} · {createdParts.time}
              </Text>
            ) : null}
          </Card>
          {Array.isArray(shared.general_information) && shared.general_information.length > 0 && (
            <AccordionSection
              title="Informasi Umum Terkait"
              summary={shared.general_information[0]}
              defaultOpen={shared.general_information.length <= 3}
            >
              {shared.general_information.map((line, i) => (
                <Text key={i} style={styles.body}>
                  • {line}
                </Text>
              ))}
            </AccordionSection>
          )}
          {shared.disclaimer ? (
            <Text style={styles.bodySmall}>{shared.disclaimer}</Text>
          ) : null}
        </>
      )}
    </Page>
  );
}

export default ProfessionalSharedAssessmentScreen;
