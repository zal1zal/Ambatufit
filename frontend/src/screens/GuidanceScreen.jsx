import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import {
  AccordionSection,
  Card,
  FormattedText,
  GuidanceCard,
  PrimaryButton,
  SafetyNotice,
  SecondaryButton,
  ServiceStatusNotice,
  TextField,
  uiStyles as styles,
} from '../components/UI';
import { records, getError, useRemote, guidanceReadiness, DataState, Page } from './screenHelpers';

export function GuidanceScreen({ navigation }) {
  const r = useRemote(() => ApiService.guidance.get(), [], navigation);
  const items = records(r.data);
  const readiness = guidanceReadiness(r.data);
  const status = r.data?.provider_status || {};
  const [liveMoveStatus, setLiveMoveStatus] = useState(null);
  const [liveNourishStatus, setLiveNourishStatus] = useState(null);
  const [askQuery, setAskQuery] = useState(''),
    [askBusy, setAskBusy] = useState(false),
    [askError, setAskError] = useState(''),
    [askResult, setAskResult] = useState(null);

  useEffect(() => {
    let alive = true;
    ApiService.move
      ?.facilities?.()
      ?.then(() => {
        if (alive) setLiveMoveStatus('available');
      })
      ?.catch(() => {
        if (alive) setLiveMoveStatus('unavailable');
      });
    if (ApiService.nourish?.isConfigured?.() && ApiService.nourish?.linkStatus) {
      ApiService.nourish
        .linkStatus()
        .then(() => {
          if (alive) setLiveNourishStatus('available');
        })
        .catch((err) => {
          if (alive) setLiveNourishStatus(err?.status === 401 ? 'available' : 'unavailable');
        });
    }
    return () => {
      alive = false;
    };
  }, []);

  const resolvedNourishStatus = liveNourishStatus || status.ambatunoutrish || 'not_configured';
  const resolvedMoveStatus = liveMoveStatus || status.ambatumove || 'not_configured';

  const askRag = async () => {
    if (!askQuery.trim()) {
      setAskError('Tulis pertanyaan kesehatan atau kebugaran Anda terlebih dahulu.');
      return;
    }
    setAskBusy(true);
    setAskError('');
    try {
      const res = await ApiService.guidance.ask({ query: askQuery.trim() });
      setAskResult(res);
    } catch (e) {
      setAskError(getError(e));
    } finally {
      setAskBusy(false);
    }
  };

  return (
    <Page
      navigation={navigation}
      route={{ name: 'Guidance' }}
      title="Panduan Personal"
    >
      {readiness === 'needs_review' && (
        <>
          <SafetyNotice
            level="review_recommended"
            title="Perlu Tinjauan Profesional"
            message="Aktivitas fisik berat ditunda sementara sampai keluhan ditinjau dokter."
          />
          <PrimaryButton
            title="Konsultasi Dokter / Ahli Gizi"
            onPress={() => navigation.navigate(ROUTES.Professionals, { specialty: 'doctor' })}
          />
        </>
      )}
      <Card dark>
        <Text style={[styles.cardTitle, { color: tokens.color.textOnDark }]}>
          Tanya Asisten Kesehatan
        </Text>
        <TextField
          dark
          label="Pertanyaan Anda"
          value={askQuery}
          onChangeText={setAskQuery}
          multiline
          placeholder="Contoh: Menu atau olahraga aman saat pemulihan batuk?"
        />
        {askError ? <Text style={styles.error}>{askError}</Text> : null}
        <PrimaryButton title="Tanyakan Sekarang" onPress={askRag} loading={askBusy} />
        {askResult ? (
          <View style={{ marginTop: 10, gap: 6 }}>
            <FormattedText text={askResult.answer || ''} dark />
            {(askResult.retrieved_sources || [])
              .filter((src) => String(src.reference_id || '').startsWith('https://'))
              .map((src, idx) => (
                <Text
                  key={src.doc_id || src.reference_id || idx}
                  style={[styles.bodySmall, { color: tokens.color.mutedOnDark }]}
                >
                  • {src.title}
                </Text>
              ))}
          </View>
        ) : null}
      </Card>
      <DataState loading={r.loading} error={r.error} reload={r.reload} />
      {!r.loading &&
        !r.error &&
        items.map((x, i) => <GuidanceCard key={x.id || i} item={x} status={x.readiness} />)}
      <Card compact>
        <PrimaryButton
          title="Kelola Rencana Personal"
          onPress={() => navigation.navigate(ROUTES.PersonalizedPlan)}
        />
        <SecondaryButton
          title="Buka Percakapan Asisten AI"
          onPress={() => navigation.navigate(ROUTES.AssistantChat)}
        />
        {readiness === 'ready' ? (
          <SecondaryButton
            title="Lokasi & fasilitas gym"
            onPress={() => navigation.navigate(ROUTES.Gyms)}
          />
        ) : null}
      </Card>
      <AccordionSection title="Status Layanan Mitra" summary="AmbatuNourish · AmbatuMove">
        <ServiceStatusNotice provider="AmbatuNourish" status={resolvedNourishStatus} />
        <ServiceStatusNotice provider="AmbatuMove" status={resolvedMoveStatus} />
        <SecondaryButton
          title="Lihat Status Layanan Lengkap"
          onPress={() => navigation.navigate(ROUTES.ServiceStatus)}
        />
      </AccordionSection>
    </Page>
  );
}


export default GuidanceScreen;
