import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Image, Linking, Platform, Text, View, Pressable } from 'react-native';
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
  AccordionSection,
  Card,
  FormattedText,
  PrimaryButton,
  ScreenState,
  SecondaryButton,
  StatusBadge,
  SuccessNotice,
  TextField,
  TechnicalLabel,
  cleanWebCitations,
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
  const initialPromptParam = route?.params?.initialPrompt || '';
  const convList = useRemote(() => ApiService.conversations.list(), [], navigation);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState('');
  const [input, setInput] = useState(initialPromptParam);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const skipFetchForConv = useRef(null);

  useEffect(() => {
    if (route?.params?.initialPrompt) {
      setInput(route.params.initialPrompt);
    }
  }, [route?.params?.initialPrompt]);

  const convs = records(convList.data);

  useEffect(() => {
    if (!activeConvId && convs.length > 0) {
      setActiveConvId(convs[0].id);
    }
  }, [convs.length, activeConvId]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      setMessagesLoading(false);
      setMessagesError('');
      return;
    }
    if (skipFetchForConv.current === activeConvId) {
      skipFetchForConv.current = null;
      return;
    }
    let mounted = true;
    setMessagesLoading(true);
    setMessagesError('');
    ApiService.conversations
      .messages(activeConvId)
      .then((res) => {
        if (mounted) setMessages(res.items || []);
      })
      .catch((e) => {
        if (mounted) setMessagesError(getError(e));
      })
      .finally(() => {
        if (mounted) setMessagesLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeConvId]);

  const startNew = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await ApiService.conversations.create();
      skipFetchForConv.current = created.id;
      setActiveConvId(created.id);
      setMessages([]);
      setNotice('Percakapan baru siap digunakan.');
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
      const assistantWithEntities = {
        ...turn.assistant_message,
        suggested_entities:
          Array.isArray(turn.assistant_message?.suggested_entities) &&
          turn.assistant_message.suggested_entities.length > 0
            ? turn.assistant_message.suggested_entities
            : turn.suggested_entities || [],
      };
      setMessages((prev) => [...prev, turn.user_message, assistantWithEntities]);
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
    setNotice('');
    try {
      await ApiService.conversations.remove(idToRemove);
      if (activeConvId === idToRemove) {
        const nextConv = convs.find((c) => c.id !== idToRemove) || null;
        setActiveConvId(nextConv ? nextConv.id : null);
        if (!nextConv) setMessages([]);
      }
      setNotice('Percakapan berhasil dihapus.');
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
      title="Asisten Kesehatan"
    >
      <SuccessNotice message={notice} onDismiss={() => setNotice('')} />
      <AccordionSection
        title={`Riwayat Percakapan (${convs.length})`}
        summary="Buka atau buat percakapan baru"
      >
        <SecondaryButton
          title="+ Percakapan Baru"
          disabled={!canStartNew}
          onPress={startNew}
        />
        <View style={{ gap: 8, marginTop: 4 }}>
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
                <Pressable
                  onPress={() => setActiveConvId(c.id)}
                  style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
                >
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
                  onPress={() => {
                    if (Platform.OS === 'web') {
                      if (!globalThis.confirm || globalThis.confirm(`Hapus percakapan "${c.title}"?`)) {
                        removeConversation(c.id);
                      }
                      return;
                    }
                    Alert.alert('Hapus percakapan?', `Percakapan "${c.title}" akan dihapus.`, [
                      { text: 'Batal', style: 'cancel' },
                      { text: 'Hapus', style: 'destructive', onPress: () => removeConversation(c.id) },
                    ]);
                  }}
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    paddingVertical: 8,
                    paddingHorizontal: 12,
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
      </AccordionSection>

      <DataState loading={convList.loading} error={convList.error} reload={convList.reload} />
      {messagesLoading ? (
        <Text style={styles.bodySmall}>Memuat pesan percakapan...</Text>
      ) : null}
      {messagesError ? <Text style={styles.error}>{messagesError}</Text> : null}

      {!messagesLoading && !messagesError && messages.length === 0 ? (
        <ScreenState
          title="Mulai percakapan"
          message="Tanyakan gejala, obat, atau gaya hidup sehat."
        />
      ) : null}

      {messages.map((m) => {
        const webRefs = cleanWebCitations(m.citations);
        const isUser = m.role === 'user';
        const isSafetyAlert = Boolean(m.safety_alert);
        const suggestedEntities = Array.isArray(m.suggested_entities) ? m.suggested_entities : [];
        return (
          <View
            key={m.id}
            style={[
              {
                borderRadius: tokens.radius.md,
                padding: 14,
                gap: 8,
                elevation: 0,
              },
              isUser
                ? {
                    backgroundColor: tokens.color.surfaceDark,
                    marginLeft: 24,
                  }
                : isSafetyAlert
                  ? {
                      backgroundColor: tokens.color.dangerBackground,
                      borderLeftWidth: tokens.borderWidth.safetyRail,
                      borderLeftColor: tokens.color.danger,
                      borderTopWidth: 0,
                      borderRightWidth: 0,
                      borderBottomWidth: 0,
                      marginRight: 12,
                    }
                  : {
                      backgroundColor: tokens.color.surface,
                      borderWidth: 1,
                      borderColor: tokens.color.border,
                      marginRight: 12,
                    },
            ]}
          >
            {isSafetyAlert ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <TechnicalLabel style={{ color: tokens.color.danger }}>
                  Peringatan Keamanan
                </TechnicalLabel>
                <StatusBadge label="Darurat" variant="urgent" />
              </View>
            ) : null}
            <FormattedText text={m.content} dark={isUser} />
            {isSafetyAlert ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                <SecondaryButton
                  title="Cek Gejala Terstruktur"
                  onPress={() => navigation.navigate(ROUTES.SymptomAssessment)}
                  style={{ flex: 1, width: undefined, minHeight: 44, paddingHorizontal: 10 }}
                />
                <SecondaryButton
                  title="Konsultasi Dokter"
                  onPress={() => navigation.navigate(ROUTES.Professionals, { specialty: 'doctor' })}
                  style={{ flex: 1, width: undefined, minHeight: 44, paddingHorizontal: 10 }}
                />
              </View>
            ) : null}
            {webRefs.length > 0 && (
              <View style={{ marginTop: 4, gap: 6 }}>
                {webRefs.map((cit, idx) => (
                  <Pressable
                    key={`${m.id}-c${idx}`}
                    accessibilityRole="link"
                    onPress={() => {
                      if (cit.url) Linking.openURL(cit.url).catch(() => {});
                    }}
                    style={{
                      minHeight: 44,
                      justifyContent: 'center',
                      paddingVertical: 8,
                      paddingHorizontal: 12,
                      borderRadius: tokens.radius.sm,
                      backgroundColor: tokens.color.accentBackground,
                    }}
                  >
                    <Text style={[styles.bodySmall, { color: tokens.color.accent, marginTop: 0, fontFamily: fontFamilies.bodySemiBold }]}>
                      {cit.title} ↗
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {suggestedEntities.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {suggestedEntities.map((ent, idx) => {
                  const label =
                    typeof ent === 'string'
                      ? ent
                      : ent?.label || ent?.name || ent?.indonesian_name || ent?.canonical_name || '';
                  if (!label) return null;
                  return (
                    <StatusBadge
                      key={`${m.id}-e${idx}`}
                      label={label}
                      variant="suggested"
                      onPress={() => {
                        if (ent?.type === 'disease' && ent?.id) {
                          navigation.navigate(ROUTES.DiseaseDetail, { disease_id: ent.id });
                        } else if (ent?.type === 'medication' && ent?.id) {
                          navigation.navigate(ROUTES.MedicationDetail, { medication_id: ent.id });
                        } else {
                          setInput(`Jelaskan lebih lanjut tentang ${label}`);
                        }
                      }}
                    />
                  );
                })}
              </View>
            )}
          </View>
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
