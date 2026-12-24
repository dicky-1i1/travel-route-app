import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { searchPlaces, Place } from '../api/places';
import { loadVisits, saveVisits, Visit } from '../storage/visits';

const RADIUS = 500; // 카페 검색 반경(m), 거리순 정렬

const CUISINES = [
  { label: '한식', q: '한식' },
  { label: '중식', q: '중식' },
  { label: '양식', q: '양식' },
  { label: '일식', q: '일식' },
  { label: '멕시코', q: '멕시코 음식' },
  { label: '동남아', q: '쌀국수' },
];

export default function FoodRouteScreen() {
  const [area, setArea] = useState('마곡');
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [carOwned, setCarOwned] = useState(true);
  const [needParking, setNeedParking] = useState(false);

  const [results, setResults] = useState<Place[]>([]);
  const [label, setLabel] = useState('지역과 음식 종류를 골라 보세요');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 이번 세션에서 "웨이팅 길어요"로 빼 둔 곳 (메모리에만 보관)
  const [longWait, setLongWait] = useState<Set<string>>(new Set());

  const [visits, setVisits] = useState<Visit[]>([]);
  const [pending, setPending] = useState<Place | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftMemo, setDraftMemo] = useState('');

  const [route, setRoute] = useState<Place[]>([]);

  useEffect(() => {
    setVisits(loadVisits());
  }, []);

  const run = async (
    fetcher: () => Promise<Place[]>,
    newLabel: string,
    exclude: Set<string> = longWait
  ) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetcher();
      const visited = new Set(visits.map((v) => v.placeId));
      setResults(list.filter((p) => !exclude.has(p.id) && !visited.has(p.id)));
      setLabel(newLabel);
    } catch {
      setResults([]);
      setError('불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  const onCuisine = (c: { label: string; q: string }) => {
    const a = area.trim();
    if (!a) {
      setError('지역을 먼저 입력해 주세요.');
      return;
    }
    setCuisine(c.label);
    run(
      () => searchPlaces({ query: `${a} ${c.q}`, category: 'FD6' }),
      `${a} ${c.label} 맛집`
    );
  };

  const onCafe = (p: Place) => {
    run(
      () => searchPlaces({ category: 'CE7', lat: p.lat, lng: p.lng, radius: RADIUS }),
      `${p.name} 근처 카페 (거리순, ${RADIUS}m)`
    );
  };

  const onLongWait = (p: Place) => {
    const next = new Set(longWait).add(p.id);
    setLongWait(next);
    run(
      () => searchPlaces({ category: 'FD6', lat: p.lat, lng: p.lng, radius: RADIUS }),
      `${p.name} 근처 대안 (${RADIUS}m)`,
      next
    );
  };

  const addToRoute = (p: Place) => {
    setRoute((prev) => (prev.some((r) => r.id === p.id) ? prev : [...prev, p]));
  };

  const startVisit = (p: Place) => {
    setPending(p);
    setDraftName('');
    setDraftMemo('');
  };

  const saveVisit = () => {
    if (!pending) return;
    if (!draftName.trim()) {
      setError('가게 이름을 직접 입력해 주세요.');
      return;
    }
    const v: Visit = {
      placeId: pending.id,
      placeUrl: pending.placeUrl,
      name: draftName.trim(),
      memo: draftMemo.trim(),
      date: new Date().toISOString().slice(0, 10),
    };
    const next = [v, ...visits.filter((x) => x.placeId !== v.placeId)];
    setVisits(next);
    saveVisits(next);
    setResults((r) => r.filter((x) => x.id !== v.placeId));
    setPending(null);
    setError(null);
  };

  const removeVisit = (placeId: string) => {
    const next = visits.filter((v) => v.placeId !== placeId);
    setVisits(next);
    saveVisits(next);
  };

  const Chip = ({
    text,
    active,
    onPress,
  }: {
    text: string;
    active?: boolean;
    onPress: () => void;
  }) => (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{text}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Text style={styles.header}>먹부림 루트</Text>

        <Text style={styles.sectionTitle}>1. 어디로 갈까요?</Text>
        <TextInput
          style={styles.input}
          value={area}
          onChangeText={setArea}
          placeholder="지역 (예: 마곡)"
        />

        <Text style={styles.sectionTitle}>2. 무엇을 먹을까요?</Text>
        <View style={styles.row}>
          {CUISINES.map((c) => (
            <Chip
              key={c.label}
              text={c.label}
              active={cuisine === c.label}
              onPress={() => onCuisine(c)}
            />
          ))}
        </View>

        <Text style={styles.sectionTitle}>3. 조건</Text>
        <View style={styles.row}>
          <Chip
            text={carOwned ? '차량 있음 ✓' : '차량 없음'}
            active={carOwned}
            onPress={() => setCarOwned(!carOwned)}
          />
          <Chip
            text={needParking ? '주차 필요 ✓' : '주차 불필요'}
            active={needParking}
            onPress={() => setNeedParking(!needParking)}
          />
          <Chip text="카페 우선순위: 거리" active onPress={() => {}} />
        </View>
        <Text style={styles.note}>
          커피 맛과 분위기 기준은 데이터가 없어서 아직 거리 기준만 동작해요.
        </Text>

        <Text style={styles.sectionTitle}>추천 결과</Text>
        <Text style={styles.label}>{label}</Text>
        {loading ? <ActivityIndicator style={{ marginVertical: 12 }} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!loading && !error && results.length === 0 ? (
          <Text style={styles.empty}>아직 결과가 없어요</Text>
        ) : null}

        {results.map((p) => (
          <View key={p.id} style={styles.card}>
            <Text style={styles.cardTitle}>{p.name}</Text>
            <Text style={styles.cardSub}>
              {p.category}
              {p.distance ? `  ·  ${p.distance}m` : ''}
            </Text>
            <Text style={styles.cardSub}>{p.address}</Text>
            <View style={styles.row}>
              <Chip text="가봤어요" onPress={() => startVisit(p)} />
              <Chip text="웨이팅 길어요" onPress={() => onLongWait(p)} />
              <Chip text="근처 카페" onPress={() => onCafe(p)} />
              <Chip text="담기" onPress={() => addToRoute(p)} />
              <Chip text="영업시간 확인" onPress={() => Linking.openURL(p.placeUrl)} />
            </View>
          </View>
        ))}

        {pending ? (
          <View style={styles.editor}>
            <Text style={styles.sectionTitle}>가봤던 곳 기록</Text>
            <TextInput
              style={styles.input}
              placeholder="가게 이름 (직접 입력)"
              value={draftName}
              onChangeText={setDraftName}
            />
            <TextInput
              style={styles.input}
              placeholder="메모 (예: 웨이팅 30분, 국물 진함)"
              value={draftMemo}
              onChangeText={setDraftMemo}
            />
            <View style={styles.row}>
              <Chip text="저장" active onPress={saveVisit} />
              <Chip text="취소" onPress={() => setPending(null)} />
            </View>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>가봤던 곳 ({visits.length})</Text>
        {visits.length === 0 ? (
          <Text style={styles.empty}>아직 기록이 없어요</Text>
        ) : (
          visits.map((v) => (
            <View key={v.placeId} style={styles.card}>
              <Text style={styles.cardTitle}>{v.name}</Text>
              <Text style={styles.cardSub}>{v.date}</Text>
              {v.memo ? <Text style={styles.cardSub}>{v.memo}</Text> : null}
              <View style={styles.row}>
                <Chip text="카카오맵" onPress={() => Linking.openURL(v.placeUrl)} />
                <Chip text="삭제" onPress={() => removeVisit(v.placeId)} />
              </View>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>내 루트 ({route.length})</Text>
        {route.length === 0 ? (
          <Text style={styles.empty}>담은 곳이 여기에 보여요</Text>
        ) : (
          route.map((r, i) => (
            <Text key={r.id} style={styles.routeLine}>
              {i + 1}. {r.name}
            </Text>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAF7', padding: 16 },
  header: { fontSize: 26, fontWeight: '700', marginBottom: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  label: { fontSize: 13, color: '#555', marginBottom: 4 },
  note: { fontSize: 12, color: '#888', marginTop: 6 },
  error: { color: '#C0392B', marginVertical: 6 },
  empty: { color: '#999', paddingVertical: 8 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e2e2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 8,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#d9d9d9',
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 6,
    marginBottom: 6,
  },
  chipActive: { backgroundColor: '#2F6FED', borderColor: '#2F6FED' },
  chipText: { color: '#333', fontSize: 14 },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 8 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  cardSub: { fontSize: 13, color: '#888', marginTop: 2 },
  editor: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginTop: 8 },
  routeLine: { fontSize: 15, paddingVertical: 3 },
});
