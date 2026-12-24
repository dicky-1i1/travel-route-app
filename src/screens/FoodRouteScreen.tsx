import React, { useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Linking,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { searchPlaces, Place } from '../api/places';

const RADIUS = 500; // 대안·디저트 검색 반경(m)

export default function FoodRouteScreen() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [label, setLabel] = useState('검색해서 맛집을 찾아보세요');
  const [loading, setLoading] = useState(false);
  const [route, setRoute] = useState<Place[]>([]);
  // 이번 세션에서 "웨이팅 길어요"로 표시한 곳 (메모리에만 보관)
  const [longWait, setLongWait] = useState<Set<string>>(new Set());

  const run = async (
    fetcher: () => Promise<Place[]>,
    newLabel: string,
    extraWait?: string
  ) => {
    setLoading(true);
    try {
      const list = await fetcher();
      setResults(
        list.filter((p) => !longWait.has(p.id) && p.id !== extraWait)
      );
      setLabel(newLabel);
    } catch {
      Alert.alert('불러오지 못했어요', '잠시 후 다시 시도해 주세요');
    } finally {
      setLoading(false);
    }
  };

  const onSearch = () => {
    const q = query.trim();
    if (!q) return;
    run(() => searchPlaces({ query: q, category: 'FD6' }), `"${q}" 검색 결과`);
  };

  const onLongWait = (p: Place) => {
    const next = new Set(longWait).add(p.id);
    setLongWait(next);
    run(
      () => searchPlaces({ category: 'FD6', lat: p.lat, lng: p.lng, radius: RADIUS }),
      `${p.name} 근처 대안 (${RADIUS}m)`,
      p.id
    );
  };

  const onDessert = (p: Place) => {
    run(
      () => searchPlaces({ category: 'CE7', lat: p.lat, lng: p.lng, radius: RADIUS }),
      `${p.name} 근처 디저트 (${RADIUS}m)`
    );
  };

  const addToRoute = (p: Place) => {
    setRoute((prev) => (prev.some((r) => r.id === p.id) ? prev : [...prev, p]));
  };

  const moveRoute = (index: number, dir: -1 | 1) => {
    const t = index + dir;
    if (t < 0 || t >= route.length) return;
    const next = [...route];
    [next[index], next[t]] = [next[t], next[index]];
    setRoute(next);
  };

  const removeRoute = (id: string) => setRoute((prev) => prev.filter((r) => r.id !== id));

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <Text style={styles.header}>먹부림 루트</Text>

      <View style={styles.searchRow}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          placeholder="지역이나 가게 이름 (예: 성수 맛집)"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={onSearch}
          returnKeyType="search"
        />
        <TouchableOpacity style={styles.searchBtn} onPress={onSearch}>
          <Text style={styles.btnText}>검색</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>{label}</Text>
      {loading ? <ActivityIndicator style={{ marginVertical: 12 }} /> : null}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        style={{ flex: 1 }}
        ListEmptyComponent={
          !loading ? <Text style={styles.empty}>결과가 없어요</Text> : undefined
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{item.name}</Text>
            <Text style={styles.cardSub}>
              {item.category}
              {item.distance ? `  ·  ${item.distance}m` : ''}
            </Text>
            <Text style={styles.cardSub}>{item.address}</Text>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.chip} onPress={() => addToRoute(item)}>
                <Text style={styles.chipText}>담기</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.chip} onPress={() => onLongWait(item)}>
                <Text style={styles.chipText}>웨이팅 길어요</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.chip} onPress={() => onDessert(item)}>
                <Text style={styles.chipText}>근처 디저트</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.chip} onPress={() => Linking.openURL(item.placeUrl)}>
                <Text style={styles.chipText}>카카오맵</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      <Text style={styles.sectionTitle}>내 루트 ({route.length})</Text>
      <View style={styles.routeBox}>
        {route.length === 0 ? (
          <Text style={styles.empty}>담은 곳이 여기에 순서대로 보여요</Text>
        ) : (
          route.map((r, i) => (
            <View key={r.id} style={styles.routeRow}>
              <Text style={styles.order}>{i + 1}</Text>
              <Text style={[styles.cardTitle, { flex: 1, fontSize: 15 }]} numberOfLines={1}>
                {r.name}
              </Text>
              <TouchableOpacity onPress={() => moveRoute(i, -1)} style={styles.mini}>
                <Text>▲</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => moveRoute(i, 1)} style={styles.mini}>
                <Text>▼</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => removeRoute(r.id)} style={styles.mini}>
                <Text>✕</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAF7', padding: 16 },
  header: { fontSize: 26, fontWeight: '700', marginBottom: 12 },
  searchRow: { flexDirection: 'row', marginBottom: 8 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e2e2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  searchBtn: {
    backgroundColor: '#2F6FED',
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    marginLeft: 8,
  },
  btnText: { color: '#fff', fontWeight: '600' },
  sectionTitle: { fontSize: 14, color: '#666', marginVertical: 6 },
  empty: { color: '#999', paddingVertical: 10, textAlign: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 8 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  cardSub: { fontSize: 13, color: '#888', marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  chip: {
    backgroundColor: '#EEF3FF',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 6,
    marginTop: 4,
  },
  chipText: { color: '#2F6FED', fontSize: 13, fontWeight: '500' },
  routeBox: { backgroundColor: '#fff', borderRadius: 10, padding: 10, minHeight: 56 },
  routeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  order: { fontSize: 16, fontWeight: '700', color: '#2F6FED', width: 24 },
  mini: { paddingHorizontal: 6, paddingVertical: 4 },
});
