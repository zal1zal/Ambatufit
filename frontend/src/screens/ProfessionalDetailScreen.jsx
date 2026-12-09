import React, { useState } from 'react';
import { Text, View, Pressable } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  Card,
  PrimaryButton,
  ProfessionalAvatar,
  formatSlotDateParts,
  uiStyles as styles,
} from '../components/UI';
import { humanizeSpecialty, records, useRemote, DataState, Page } from './screenHelpers';

export function ProfessionalDetailScreen({ navigation, route }) {
  const id = route?.params?.professional_id;
  const professionalName = route?.params?.professional_name;
  const professionalSpecialty = route?.params?.professional_specialty;
  const r = useRemote(
    () =>
      id
        ? ApiService.professionals.slots(id)
        : Promise.reject(new Error('ID profesional tidak tersedia.')),
    [id],
    navigation,
  );
  const slots = records(r.data).filter((s) => s.is_available !== false);
  const [chosen, setChosen] = useState(null);
  return (
    <Page
      navigation={navigation}
      route={route}
      title="Detail Konsultasi"
    >
      {professionalName ? (
        <Card compact>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <ProfessionalAvatar specialty={professionalSpecialty} size={52} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[styles.cardTitle, { marginTop: 0 }]}>{professionalName}</Text>
              <Text style={[styles.bodySmall, { marginTop: 0 }]}>
                {professionalSpecialty ? humanizeSpecialty(professionalSpecialty) : 'Tenaga Kesehatan'}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={slots.length ? '' : 'Tidak ada jadwal yang tersedia saat ini.'}
      />
      {slots.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {slots.map((x) => {
            const parts = formatSlotDateParts(x.starts_at || x.start_time, x.ends_at || x.end_time);
            const isSelected = chosen?.id === x.id;
            return (
              <Pressable
                key={x.id}
                onPress={() => setChosen(x)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={{
                  width: '48%',
                  minHeight: 112,
                  borderRadius: tokens.radius.md,
                  borderWidth: isSelected ? 2 : 1,
                  borderColor: isSelected ? tokens.color.text : tokens.color.border,
                  backgroundColor: isSelected ? tokens.color.primary : tokens.color.surface,
                  padding: 12,
                  justifyContent: 'space-between',
                  gap: 4,
                }}
              >
                <Text
                  style={{
                    fontFamily: fontFamilies.bodySemiBold,
                    fontSize: 13,
                    lineHeight: 18,
                    letterSpacing: 0.4,
                    color: isSelected ? tokens.color.text : tokens.color.accent,
                  }}
                >
                  {parts.day}
                </Text>
                <Text style={{ fontFamily: fontFamilies.bodySemiBold, fontSize: 16, lineHeight: 22, color: tokens.color.text }}>
                  {parts.date}
                </Text>
                <Text style={{ fontFamily: fontFamilies.bodyMedium, fontSize: 14, lineHeight: 20, color: isSelected ? tokens.color.text : tokens.color.textMuted }}>
                  {parts.time || x.label || 'Jadwal tersedia'}
                </Text>
                <Text
                  style={{
                    fontFamily: fontFamilies.bodySemiBold,
                    fontSize: 13,
                    lineHeight: 18,
                    color: tokens.color.text,
                    marginTop: 2,
                  }}
                >
                  {isSelected ? '✓ Dipilih' : 'Tersedia'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <PrimaryButton
        title="Lanjutkan pemesanan"
        disabled={!chosen || r.loading || !!r.error || !slots.some((slot) => slot.id === chosen.id)}
        onPress={() =>
          navigation.navigate(ROUTES.Booking, {
            professional_id: id,
            professional_name: professionalName,
            professional_specialty: professionalSpecialty,
            slot_id: chosen?.id,
            slot_starts_at: chosen?.starts_at || chosen?.start_time,
            slot_ends_at: chosen?.ends_at || chosen?.end_time,
            assessment_id: route.params?.assessment_id,
          })
        }
      />
    </Page>
  );
}

export default ProfessionalDetailScreen;
