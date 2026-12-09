import React, { useState } from 'react';
import { Alert, Platform, Text } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import {
  Card,
  EmptyStateIllustration,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  SuccessNotice,
  formatSlotDateParts,
  uiStyles as styles,
} from '../components/UI';
import { useAuth } from '../state/AuthContext';
import { humanizeBookingStatus, records, getError, useRemote, DataState, Page } from './screenHelpers';

let pendingBookingNotice = '';
export function setBookingSuccessNotice(msg) {
  pendingBookingNotice = msg || '';
}

export function MyBookingsScreen({ navigation, route }) {
  const { user } = useAuth();
  const r = useRemote(() => ApiService.bookings.list(), [], navigation);
  const [revokingId, setRevokingId] = useState(null);
  const [notice, setNotice] = useState(() => {
    const initial = route?.params?.successMessage || pendingBookingNotice || '';
    pendingBookingNotice = '';
    return initial;
  });
  const items = records(r.data);
  const isProfessional = user?.role === 'professional';
  return (
    <Page
      navigation={navigation}
      route={route}
      title="Riwayat Konsultasi"
    >
      <SuccessNotice message={notice} onDismiss={() => setNotice('')} />
      {!r.loading && !r.error && !items.length ? (
        <EmptyStateIllustration kind="bookings" size={124} />
      ) : null}
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={items.length ? '' : 'Belum ada pemesanan konsultasi.'}
      />
      {items.map((x) => {
        const rawStart = x.starts_at || x.scheduled_at;
        const slotParts = rawStart ? formatSlotDateParts(rawStart, x.ends_at) : null;
        const st = String(x.status || '').toLowerCase();
        const badgeVariant =
          st === 'cancelled'
            ? 'urgent'
            : st === 'pending'
              ? 'warning'
              : st === 'completed'
                ? 'info'
                : 'active';
        return (
          <Card key={x.id}>
            <StatusBadge
              label={humanizeBookingStatus(x.status)}
              variant={badgeVariant}
            />
            <Text style={styles.cardTitle}>{x.professional_name || 'Tenaga Profesional'}</Text>
            <Text style={styles.body}>
              {slotParts
                ? `${slotParts.day}, ${slotParts.date} · ${slotParts.time}`
                : 'Jadwal tersimpan'}
            </Text>
            {x.consent_id ? (
              <>
                <Text style={styles.bodySmall}>Izin berbagi ringkasan penilaian aktif.</Text>
                <SecondaryButton
                  title={revokingId === x.consent_id ? 'Mencabut izin...' : 'Cabut izin berbagi'}
                  disabled={revokingId === x.consent_id}
                  onPress={() => {
                    const doRevoke = async () => {
                      setRevokingId(x.consent_id);
                      try {
                        await ApiService.consents.revokeAssessmentSharing(x.consent_id);
                        setNotice('Izin berbagi ringkasan penilaian berhasil dicabut.');
                        r.reload();
                      } catch (e) {
                        const msg = getError(e);
                        if (Platform.OS === 'web' && globalThis.alert) globalThis.alert(msg);
                        else Alert.alert('Izin belum dicabut', msg);
                      } finally {
                        setRevokingId(null);
                      }
                    };
                    if (Platform.OS === 'web') {
                      if (!globalThis.confirm || globalThis.confirm('Cabut izin berbagi ringkasan penilaian ini?')) {
                        doRevoke();
                      }
                      return;
                    }
                    Alert.alert(
                      'Cabut izin berbagi?',
                      'Profesional tidak lagi dapat mengakses ringkasan penilaian ini.',
                      [
                        { text: 'Batal', style: 'cancel' },
                        { text: 'Cabut Izin', style: 'destructive', onPress: doRevoke },
                      ],
                    );
                  }}
                />
              </>
            ) : null}
            {isProfessional ? (
              <PrimaryButton
                title="Lihat Ringkasan Pra-Konsultasi"
                onPress={() =>
                  navigation.navigate(ROUTES.ProfessionalSharedAssessment, {
                    booking_id: x.id,
                  })
                }
              />
            ) : null}
          </Card>
        );
      })}
    </Page>
  );
}

export default MyBookingsScreen;
