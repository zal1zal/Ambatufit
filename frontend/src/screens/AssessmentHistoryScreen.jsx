import React from 'react';
import { Text, View, Pressable } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { t } from '../theme/copy';
import {
  Card,
  EmptyStateIllustration,
  StatusBadge,
  formatIndonesianDate,
  uiStyles as styles,
} from '../components/UI';
import { records, useRemote, DataState, Page } from './screenHelpers';

export function AssessmentHistoryScreen({ navigation }) {
  const r = useRemote(() => ApiService.assessments.list(), [], navigation);
  const items = records(r.data);
  return (
    <Page
      navigation={navigation}
      route={{ name: ROUTES.AssessmentHistory }}
      title="Riwayat Penilaian"
    >
      {!r.loading && !r.error && !items.length ? (
        <EmptyStateIllustration kind="history" size={124} />
      ) : null}
      <DataState
        loading={r.loading}
        error={r.error}
        reload={r.reload}
        empty={items.length ? '' : t('empty.assessments')}
      />
      {items.map((x) => {
        const isUrgent = x.status === 'safety_alert' || x.safety_level === 'urgent';
        const isReview = x.safety_level === 'review_recommended';
        const badgeLabel = isUrgent ? 'Darurat' : isReview ? 'Perlu Tinjauan' : 'Tersimpan';
        const badgeVariant = isUrgent ? 'urgent' : isReview ? 'review' : 'info';
        return (
          <Pressable
            key={x.id}
            accessibilityRole="button"
            onPress={() => navigation.navigate(ROUTES.AssessmentResult, { assessment_id: x.id })}
          >
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={styles.bodySmall}>
                  {formatIndonesianDate(x.created_at) || 'Tanggal belum tercatat'}
                </Text>
                <StatusBadge label={badgeLabel} variant={badgeVariant} />
              </View>
              <Text style={styles.cardTitle}>
                {isUrgent
                  ? 'Perlu perhatian medis'
                  : x.status === 'model_unavailable'
                    ? 'Analisis AI tidak tersedia'
                    : 'Ringkasan penilaian awal'}
              </Text>
              <Text style={styles.bodySmall} numberOfLines={2}>
                {x.summary || 'Buka untuk melihat rincian.'}
              </Text>
            </Card>
          </Pressable>
        );
      })}
    </Page>
  );
}

export default AssessmentHistoryScreen;
