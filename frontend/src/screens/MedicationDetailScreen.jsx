import React from 'react';
import { Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { t } from '../theme/copy';
import {
  AccordionSection,
  Card,
  DosageFormVisual,
  InfoList,
  MedicationCategoryMark,
  MedicationSourceAttribution,
  SafetyNotice,
  StatusBadge,
  formatIndonesianDate,
  uiStyles as styles,
} from '../components/UI';
import { humanizeRegistrationStatus, useRemote, DataState, Page } from './screenHelpers';

export function MedicationDetailScreen({ navigation, route }) {
  const id = route?.params?.medication_id;
  const productItem = route?.params?.product_item;
  const medicationItem = route?.params?.medication_item;
  const r = useRemote(
    () => {
      if (productItem) return Promise.resolve({ __kind: 'product', ...productItem });
      if (medicationItem) return Promise.resolve(medicationItem);
      if (!id) return Promise.reject(new Error('ID informasi obat tidak tersedia.'));
      if (
        (String(id).startsWith('fda-') || String(id).startsWith('medref-')) &&
        ApiService.knowledgeMedications?.get
      ) {
        return ApiService.knowledgeMedications.get(id).then((d) => ({ __kind: 'product', ...d }));
      }
      return ApiService.medications.get(id);
    },
    [id, productItem, medicationItem],
    navigation,
  );
  const med = r.data;
  if (med && med.__kind === 'product') {
    const isBpom = /^[DGST][BTKNDI][LI]/i.test(med.registration_number || '');
    return (
      <Page
        navigation={navigation}
        route={route || { name: ROUTES.MedicationDetail }}
        title="Detail Obat"
      >
        <SafetyNotice
          level="review_recommended"
          message={
            isBpom
              ? t('medication.disclaimer')
              : 'Referensi label internasional, bukan bukti izin edar BPOM. Konsultasikan dengan dokter atau apoteker.'
          }
        />
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <DosageFormVisual dosageForm={med.dosage_form} name={med.product_name} size={60} />
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <MedicationCategoryMark registrationNumber={med.registration_number} size={15} />
                <StatusBadge label={humanizeRegistrationStatus(med.registration_status)} variant="info" />
              </View>
              <Text style={[styles.cardTitle, { marginTop: 0 }]}>{med.product_name}</Text>
            </View>
          </View>
          <InfoList
            items={[
              med.generic_name ? { label: 'Nama generik', value: med.generic_name } : null,
              (med.active_ingredients || []).length > 0
                ? { label: 'Zat aktif', value: med.active_ingredients.join(', ') }
                : null,
              med.strength ? { label: 'Kekuatan', value: med.strength } : null,
              med.dosage_form ? { label: 'Bentuk sediaan', value: med.dosage_form } : null,
              med.route ? { label: 'Rute', value: med.route } : null,
            ]}
          />
        </Card>
        {med.warnings ? (
          <AccordionSection title="Peringatan Penggunaan" defaultOpen>
            <Text style={styles.body}>{med.warnings}</Text>
          </AccordionSection>
        ) : null}
        {med.contraindications ? (
          <AccordionSection title="Kontraindikasi" defaultOpen>
            <Text style={styles.body}>{med.contraindications}</Text>
          </AccordionSection>
        ) : null}
        {med.indications ? (
          <AccordionSection title="Indikasi" summary={med.indications}>
            <Text style={styles.body}>{med.indications}</Text>
          </AccordionSection>
        ) : null}
        {med.interactions ? (
          <AccordionSection title="Interaksi Obat" summary={med.interactions}>
            <Text style={styles.body}>{med.interactions}</Text>
          </AccordionSection>
        ) : null}
        <AccordionSection title="Sumber Referensi">
          {med.marketing_authorization_holder ? (
            <Text style={styles.bodySmall}>Produsen: {med.marketing_authorization_holder}</Text>
          ) : null}
          {med.registration_number ? (
            <Text style={styles.bodySmall}>Nomor referensi: {med.registration_number}</Text>
          ) : null}
          <Text style={styles.bodySmall}>
            Diperbarui: {formatIndonesianDate(med.updated_at) || 'Belum tercatat'}
          </Text>
        </AccordionSection>
      </Page>
    );
  }
  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.MedicationDetail }}
      title="Detail Obat"
    >
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {med && (
        <>
          <SafetyNotice level="review_recommended" message={med.disclaimer || t('medication.disclaimer')} />
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <DosageFormVisual dosageForm={med.dosage_form} name={med.display_name} size={60} />
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <MedicationCategoryMark category={med.category} size={15} />
                  <StatusBadge
                    label={med.category === 'obat_bebas_terbatas' ? 'Obat Bebas Terbatas' : 'Obat Bebas'}
                    variant="info"
                  />
                </View>
                <Text style={[styles.cardTitle, { marginTop: 0 }]}>{med.display_name}</Text>
                <Text style={[styles.body, { marginTop: 0 }]}>{med.active_ingredient}</Text>
              </View>
            </View>
          </Card>
          {(med.warnings || []).length > 0 ? (
            <AccordionSection title="Peringatan Penggunaan" defaultOpen>
              {med.warnings.map((line, i) => (
                <Text key={i} style={styles.body}>
                  • {line}
                </Text>
              ))}
            </AccordionSection>
          ) : null}
          {(med.contraindications || []).length > 0 ? (
            <AccordionSection title="Kontraindikasi" defaultOpen>
              {med.contraindications.map((line, i) => (
                <Text key={i} style={styles.body}>
                  • {line}
                </Text>
              ))}
            </AccordionSection>
          ) : null}
          {(med.general_indications || []).length > 0 ? (
            <AccordionSection title="Indikasi Umum" summary={med.general_indications[0]}>
              {med.general_indications.map((line, i) => (
                <Text key={i} style={styles.body}>
                  • {line}
                </Text>
              ))}
            </AccordionSection>
          ) : null}
          {med.source?.reference_id && med.source?.title && med.source?.verified_at ? (
            <AccordionSection title="Sumber Referensi">
              <MedicationSourceAttribution source={med.source} />
            </AccordionSection>
          ) : null}
        </>
      )}
    </Page>
  );
}

export default MedicationDetailScreen;
