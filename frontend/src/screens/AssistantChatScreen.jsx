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
  CameraBarcodeScanner,
  Card,
  ConsentToggle,
  EvidenceInput,
  FormattedText,
  GuidanceCard,
  MedicationInformationCard,
  MedicationSafetyNotice,
  MedicationSourceAttribution,
  PageTitle,
  PrimaryButton,
  ProviderAttribution,
  ProfessionalCard,
  SafetyNotice,
  ScreenShell,
  ScreenState,
  SecondaryButton,
  ServiceStatusNotice,
  SimpleTable,
  TextField,
  TechnicalLabel,
  cleanWebCitations,
  formatIndonesianDate,
  formatSlotDateParts,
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

export function AssistantChatScreen({ navigation, route }) {
  const convList = useRemote(() => ApiService.conversations.list(), [], navigation);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const skipFetchForConv = useRef(null);

  const convs = records(convList.data);

  useEffect(() => {
    if (!activeConvId && convs.length > 0) {
      setActiveConvId(convs[0].id);
    }
  }, [convs.length, activeConvId]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    if (skipFetchForConv.current === activeConvId) {
      skipFetchForConv.current = null;
      return;
    }
    let mounted = true;
    ApiService.conversations
      .messages(activeConvId)
      .then((res) => {
        if (mounted) setMessages(res.items || []);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [activeConvId]);

  const startNew = async () => {
    setBusy(true);
    setError('');
    try {
      const created = await ApiService.conversations.create();
      skipFetchForConv.current = created.id;
      setActiveConvId(created.id);
      setMessages([]);
      convList.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text) return;
    setBusy(true);
    setError('');
    try {
      let cid = activeConvId;
      if (!cid) {
        const created = await ApiService.conversations.create();
        cid = created.id;
        skipFetchForConv.current = cid;
        setActiveConvId(cid);
      }
      const turn = await ApiService.conversations.sendMessage(cid, text);
      setInput('');
      setMessages((prev) => [...prev, turn.user_message, turn.assistant_message]);
      convList.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  const canStartNew = convs.length > 0 && messages.length > 0 && !busy;

  const removeConversation = async (idToRemove) => {
    setBusy(true);
    setError('');
    try {
      await ApiService.conversations.remove(idToRemove);
      if (activeConvId === idToRemove) {
        const nextConv = convs.find((c) => c.id !== idToRemove) || null;
        setActiveConvId(nextConv ? nextConv.id : null);
        if (!nextConv) setMessages([]);
      }
      convList.reload();
    } catch (e) {
      setError(getError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.AssistantChat }}
      eyebrow="AMBATUFIT / ASISTEN KESEHATAN"
      title="ASISTEN KESEHATAN"
      subtitle="Tanya jawab kesehatan dengan bahasa yang jelas dan mudah dibaca"
    >
      <Card>
        <TechnicalLabel>RIWAYAT PERCAKAPAN ({convs.length})</TechnicalLabel>
        <SecondaryButton
          title="+ Buat Percakapan Baru"
          disabled={!canStartNew}
          onPress={startNew}
        />
        {!canStartNew && (
          <Text style={styles.bodySmall}>
            Percakapan baru hanya dapat dibuat setelah Anda mengirim minimal satu pesan pada percakapan saat ini.
          </Text>
        )}
        <View style={{ gap: 8, marginTop: 8 }}>
          {convs.map((c) => {
            const isSelected = c.id === activeConvId;
            return (
              <View
                key={c.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  padding: 10,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: isSelected ? tokens.color.text : tokens.color.border,
                  backgroundColor: isSelected ? tokens.color.warningBackground : tokens.color.surface,
                }}
              >
                <Pressable onPress={() => setActiveConvId(c.id)} style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: isSelected ? fontFamilies.bodySemiBold : fontFamilies.body,
                      fontSize: 15,
                      color: tokens.color.text,
                    }}
                  >
                    {isSelected ? `✓ ${c.title}` : c.title}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Hapus ${c.title}`}
                  onPress={() => removeConversation(c.id)}
                  style={{
                    paddingVertical: 6,
                    paddingHorizontal: 10,
                    borderRadius: tokens.radius.sm,
                    borderWidth: 1,
                    borderColor: tokens.color.danger,
                    backgroundColor: tokens.color.dangerBackground,
                  }}
                >
                  <Text style={{ fontSize: 13, color: tokens.color.danger, fontFamily: fontFamilies.bodySemiBold }}>
                    Hapus
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </Card>

      {messages.length === 0 ? (
        <ScreenState
          title="Mulai percakapan kesehatan"
          message="Contoh: 'Apa itu diabetes melitus?', lalu lanjutkan dengan 'Apa penyebabnya?', 'Jelaskan lebih sederhana', atau tanyakan obat dan gaya hidup sehat."
        />
      ) : null}

      {messages.map((m) => {
        const webRefs = cleanWebCitations(m.citations);
        return (
          <Card key={m.id} dark={m.role === 'user'}>
            <TechnicalLabel dark={m.role === 'user'}>
              {m.role === 'user' ? 'PERTANYAAN ANDA' : 'JAWABAN ASISTEN'}
            </TechnicalLabel>
            {m.safety_alert ? (
              <SafetyNotice level="urgent" message={m.content} />
            ) : (
              <FormattedText text={m.content} dark={m.role === 'user'} />
            )}
            {webRefs.length > 0 && (
              <View style={{ marginTop: 10, gap: 4 }}>
                <TechnicalLabel dark={m.role === 'user'}>REFERENSI INTERNET</TechnicalLabel>
                {webRefs.map((cit, idx) => (
                  <Text key={`${m.id}-c${idx}`} style={styles.bodySmall}>
                    • Sumber Internet: {cit.title} — {cit.url}
                  </Text>
                ))}
              </View>
            )}
          </Card>
        );
      })}

      <Card>
        <TextField
          label="Tulis pesan atau pertanyaan lanjutan"
          value={input}
          onChangeText={setInput}
          multiline
          placeholder="Tanya tentang penyakit, arti istilah medis, obat, atau keluhan lanjutan..."
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton title="Kirim Pesan" onPress={send} loading={busy} />
      </Card>
    </Page>
  );
}


export default AssistantChatScreen;
