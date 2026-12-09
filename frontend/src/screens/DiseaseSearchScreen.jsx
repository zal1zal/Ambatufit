import React, { useEffect, useState } from 'react';
import { Text, View, Pressable } from 'react-native';
import { ApiService } from '../services/ApiService';
import { ROUTES } from '../navigation/routeNames';
import { tokens } from '../theme/tokens';
import { fontFamilies } from '../theme/fonts';
import {
  Card,
  SecondaryButton,
  StatusBadge,
  TextField,
  uiStyles as styles,
} from '../components/UI';
import { getError, DataState, Page } from './screenHelpers';

export function DiseaseSearchScreen({ navigation, route }) {
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const runSearch = async (q = query) => {
    setLoading(true);
    setError('');
    try {
      const res = await ApiService.diseases.search(q.trim(), 15, 0);
      setData(res);
    } catch (e) {
      setError(getError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => runSearch(query), 280);
    return () => clearTimeout(timer);
  }, [query]);

  const items = data?.items || [];

  return (
    <Page
      navigation={navigation}
      route={route || { name: ROUTES.DiseaseSearch }}
      title="Pencarian Penyakit"
    >
      <TextField
        label="Cari penyakit atau kode ICD-10"
        value={query}
        onChangeText={setQuery}
        placeholder="Contoh: asma, darah tinggi, maag, J45"
      />
      <SecondaryButton title="Cari Penyakit" onPress={() => runSearch()} />
      {data?.corrected_query ? (
        <Text style={styles.bodySmall}>Hasil terdekat: {data.corrected_query}</Text>
      ) : null}
      {data?.ambiguous && (data?.suggestions || []).length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {data.suggestions.map((s, idx) => (
            <StatusBadge
              key={`sug-${idx}`}
              label={s}
              variant="suggested"
              onPress={() => setQuery(s)}
            />
          ))}
        </View>
      ) : null}
      <DataState
        loading={loading}
        error={error}
        reload={() => runSearch()}
        empty={!loading && !items.length ? 'Belum ada entri penyakit yang cocok.' : ''}
      />
      {items.map((d) => (
        <Pressable
          key={d.id}
          accessibilityRole="button"
          onPress={() => navigation.navigate(ROUTES.DiseaseDetail, { disease_id: d.id })}
        >
          <Card compact>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <StatusBadge
                label={d.icd_code ? `ICD-10 ${d.icd_code}` : 'Referensi'}
                variant="info"
              />
              <Text style={{ fontSize: 18, color: tokens.color.accent, fontFamily: fontFamilies.bodySemiBold }}>
                ›
              </Text>
            </View>
            <Text style={[styles.cardTitle, { marginTop: 0 }]}>{d.indonesian_name || d.canonical_name}</Text>
            <Text style={[styles.bodySmall, { marginTop: 0 }]} numberOfLines={2}>
              {d.short_description || d.english_name}
            </Text>
            {(d.matched_aliases || []).length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                {d.matched_aliases.slice(0, 3).map((alias, idx) => (
                  <StatusBadge key={`${d.id}-a${idx}`} label={alias} variant="suggested" />
                ))}
              </View>
            )}
          </Card>
        </Pressable>
      ))}
    </Page>
  );
}

export default DiseaseSearchScreen;
