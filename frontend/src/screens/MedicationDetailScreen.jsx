import React from 'react';
import { Linking, Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { t } from '../theme/copy';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  AccordionSection,
  Card,
  DosageFormVisual,
  InfoList,
  MedicationCategoryMark,
  MedicationSourceAttribution,
  SafetyNotice,
  SecondaryButton,
  StatusBadge,
  formatIndonesianDate,
  uiStyles as styles,
} from '../components/UI';
import { humanizeRegistrationStatus, useRemote, DataState, Page } from './screenHelpers';

function CategoryPill({ category }) {
  const isLimited = category === 'obat_bebas_terbatas';
  const badgeBg = isLimited ? '#EFF6FF' : '#F0FDF4';
  const badgeBorder = isLimited ? '#BFDBFE' : '#BBF7D0';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: tokens.radius.pill,
        backgroundColor: badgeBg,
        borderWidth: 1,
        borderColor: badgeBorder,
      }}
    >
      <MedicationCategoryMark category={category} size={15} />
      <Text
        style={{
          fontFamily: fontFamilies.bodySemiBold,
          fontSize: 13,
          lineHeight: 18,
          color: tokens.color.text,
        }}
      >
        {isLimited ? 'Obat Bebas Terbatas' : 'Obat Bebas'}
      </Text>
    </View>
  );
}

function isHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function openExternalRef(url) {
  if (!isHttpUrl(url)) return;
  Linking.openURL(url.trim()).catch(() => {});
}

function BulletParagraphs({ items }) {
  return (
    <View style={{ gap: 6 }}>
      {items.map((line, i) => (
        <Text key={i} style={[styles.body, { lineHeight: 23 }]}>
          • {line}
        </Text>
      ))}
    </View>
  );
}

function ConsultationCard({ navigation }) {
  return (
    <Card style={{ gap: 10, backgroundColor: tokens.color.surface }}>
      <View style={{ gap: 4 }}>
        <Text style={styles.tech}>KONSULTASI LANJUTAN</Text>
        <Text style={[styles.cardTitle, { marginTop: 0 }]}>Masih ragu atau butuh penjelasan?</Text>
        <Text style={styles.bodySmall}>
          Diskusikan keamanan obat, riwayat alergi, atau keluhan Anda langsung dengan tenaga kesehatan.
        </Text>
      </View>
      <SecondaryButton
        title="Konsultasi Tenaga Profesional"
        onPress={() => navigation.navigate(ROUTES.Professionals)}
      />
    </Card>
  );
}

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
    const sourceUrl = med.source_url || med.source?.url;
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
        <Card style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <DosageFormVisual dosageForm={med.dosage_form} name={med.product_name} size={68} />
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <MedicationCategoryMark registrationNumber={med.registration_number} size={15} />
                <StatusBadge label={humanizeRegistrationStatus(med.registration_status)} variant="info" />
              </View>
              <Text
                style={{
                  fontFamily: fontFamilies.display,
                  fontSize: 20,
                  lineHeight: 26,
                  color: tokens.color.text,
                }}
              >
                {med.product_name}
              </Text>
            </View>
          </View>
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: tokens.color.grid,
              paddingTop: 12,
            }}
          >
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
          </View>
        </Card>
        {med.warnings ? (
          <AccordionSection
            title="Peringatan Penggunaan"
            defaultOpen
            style={{
              borderLeftWidth: tokens.borderWidth.safetyRail,
              borderLeftColor: tokens.color.warning,
            }}
          >
            <Text style={[styles.body, { lineHeight: 23 }]}>{med.warnings}</Text>
          </AccordionSection>
        ) : null}
        {med.contraindications ? (
          <AccordionSection
            title="Kontraindikasi"
            defaultOpen
            style={{
              borderLeftWidth: tokens.borderWidth.safetyRail,
              borderLeftColor: tokens.color.danger,
            }}
          >
            <Text style={[styles.body, { lineHeight: 23 }]}>{med.contraindications}</Text>
          </AccordionSection>
        ) : null}
        {med.indications ? (
          <AccordionSection title="Indikasi" summary={med.indications}>
            <Text style={[styles.body, { lineHeight: 23 }]}>{med.indications}</Text>
          </AccordionSection>
        ) : null}
        {med.interactions ? (
          <AccordionSection title="Interaksi Obat" summary={med.interactions}>
            <Text style={[styles.body, { lineHeight: 23 }]}>{med.interactions}</Text>
          </AccordionSection>
        ) : null}
        <AccordionSection title="Sumber Referensi">
          <InfoList
            items={[
              med.marketing_authorization_holder
                ? { label: 'Produsen', value: med.marketing_authorization_holder }
                : null,
              med.registration_number
                ? { label: 'Nomor referensi', value: med.registration_number }
                : null,
              {
                label: 'Diperbarui',
                value: formatIndonesianDate(med.updated_at) || 'Belum tercatat',
              },
            ]}
          />
          {isHttpUrl(sourceUrl) ? (
            <SecondaryButton
              title="Buka Referensi Resmi ↗"
              onPress={() => openExternalRef(sourceUrl)}
              style={{ marginTop: 4 }}
            />
          ) : null}
        </AccordionSection>
        <ConsultationCard navigation={navigation} />
      </Page>
    );
  }
  const sourceUrl = med?.source?.url || med?.source_url;
  const firstIndication = (med?.general_indications || [])[0];
  const indicationSummary = firstIndication
    ? firstIndication.charAt(0).toUpperCase() + firstIndication.slice(1)
    : undefined;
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
          <Card style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <DosageFormVisual dosageForm={med.dosage_form} name={med.display_name} size={68} />
              <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                <CategoryPill category={med.category} />
                <Text
                  style={{
                    fontFamily: fontFamilies.display,
                    fontSize: 20,
                    lineHeight: 26,
                    color: tokens.color.text,
                  }}
                >
                  {med.display_name}
                </Text>
              </View>
            </View>
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: tokens.color.grid,
                paddingTop: 12,
                gap: 8,
              }}
            >
              <View style={{ gap: 2 }}>
                <Text style={styles.tech}>ZAT AKTIF</Text>
                <Text style={[styles.body, { fontFamily: fontFamilies.bodyMedium, marginTop: 0 }]}>
                  {med.active_ingredient}
                </Text>
              </View>
              {med.dosage_form ? (
                <View style={{ gap: 2 }}>
                  <Text style={styles.tech}>BENTUK SEDIAAN</Text>
                  <Text style={[styles.body, { marginTop: 0 }]}>{med.dosage_form}</Text>
                </View>
              ) : null}
            </View>
          </Card>
          {(med.warnings || []).length > 0 ? (
            <AccordionSection
              title="Peringatan Penggunaan"
              defaultOpen
              style={{
                borderLeftWidth: tokens.borderWidth.safetyRail,
                borderLeftColor: tokens.color.warning,
              }}
            >
              <BulletParagraphs items={med.warnings} />
            </AccordionSection>
          ) : null}
          {(med.contraindications || []).length > 0 ? (
            <AccordionSection
              title="Kontraindikasi"
              defaultOpen
              style={{
                borderLeftWidth: tokens.borderWidth.safetyRail,
                borderLeftColor: tokens.color.danger,
              }}
            >
              <BulletParagraphs items={med.contraindications} />
            </AccordionSection>
          ) : null}
          {(med.general_indications || []).length > 0 ? (
            <AccordionSection title="Indikasi Umum" summary={indicationSummary}>
              <BulletParagraphs items={med.general_indications} />
            </AccordionSection>
          ) : null}
          {med.source?.reference_id && med.source?.title && med.source?.verified_at ? (
            <AccordionSection title="Sumber Referensi">
              <MedicationSourceAttribution source={med.source} />
              {isHttpUrl(sourceUrl) ? (
                <SecondaryButton
                  title="Buka Referensi Resmi ↗"
                  onPress={() => openExternalRef(sourceUrl)}
                  style={{ marginTop: 6 }}
                />
              ) : null}
            </AccordionSection>
          ) : null}
          <ConsultationCard navigation={navigation} />
        </>
      )}
    </Page>
  );
}

export default MedicationDetailScreen;
