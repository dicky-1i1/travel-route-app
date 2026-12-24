import React, { useState } from 'react';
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

type Cuisine = { label: string; q: string };

type Group = { label: string; children?: Cuisine[] };

// 큰 분류를 누르면 세부 메뉴가 펼쳐짐. 세부 메뉴가 없는 분류는 바로 추천.
const GROUPS: Group[] = [
  {
    label: '한식',
    children: [
      { label: '국밥·해장국', q: '국밥' },
      { label: '찌개·백반', q: '백반 찌개' },
      { label: '고기·구이', q: '고기구이' },
      { label: '족발·보쌈', q: '족발 보쌈' },
    ],
  },
  {
    label: '중식',
    children: [
      { label: '중식', q: '중식' },
      { label: '마라·훠궈', q: '마라탕 훠궈' },
    ],
  },
  {
    label: '일식',
    children: [
      { label: '일식', q: '일식' },
      { label: '초밥', q: '초밥' },
      { label: '라멘·돈카츠', q: '라멘 돈카츠' },
      { label: '샤브샤브', q: '샤브샤브' },
    ],
  },
  {
    label: '양식',
    children: [
      { label: '양식', q: '양식' },
      { label: '파스타·피자', q: '파스타 피자' },
      { label: '스테이크', q: '스테이크' },
      { label: '버거', q: '수제버거' },
    ],
  },
  {
    label: '동남아',
    children: [
      { label: '베트남', q: '쌀국수' },
      { label: '태국', q: '태국 음식' },
    ],
  },
  { label: '치킨', children: [{ label: '치킨', q: '치킨' }] },
  { label: '분식', children: [{ label: '분식', q: '분식' }] },
  { label: '해산물', children: [{ label: '해산물', q: '해산물' }] },
  { label: '멕시코', children: [{ label: '멕시코', q: '멕시코 음식' }] },
  { label: '인도·중동', children: [{ label: '인도·중동', q: '인도 음식' }] },
  { label: '지중해', children: [{ label: '지중해', q: '지중해 음식' }] },
  { label: '술집', children: [{ label: '술집', q: '술집' }] },
];

// 추첨·추천에 쓰는 전체 세부 메뉴 목록
const CUISINES: Cuisine[] = GROUPS.flatMap((g) => g.children ?? []);

type Kind = 'food' | 'cafe' | 'spot';
type Slot = { kind: Kind; pool: Place[]; idx: number };
type Route = { id: number; slots: Slot[] };

const KIND_LABEL: Record<Kind, string> = { food: '식당', cafe: '카페', spot: '볼거리' };

const cur = (s: Slot): Place => s.pool[s.idx];

// 이미 쓰고 있는 장소 id 모음
const usedIds = (routes: Route[]) =>
  new Set(routes.flatMap((r) => r.slots.map((s) => cur(s).id)));

// taken에 없는 후보 인덱스를 start부터 돌려가며 찾음 (없으면 -1)
const pickIndex = (pool: Place[], taken: Set<string>, start = 0) => {
  for (let k = 0; k < pool.length; k++) {
    const i = (start + k) % pool.length;
    if (!taken.has(pool[i].id)) return i;
  }
  return -1;
};

const uniq = (list: Place[]) => Array.from(new Map(list.map((p) => [p.id, p])).values());

const MAX_ROUTES = 10;
const RADIUS_CAR = { cafe: 1000, spot: 2000 };
const RADIUS_WALK = { cafe: 500, spot: 800 };

// 볼거리: 관광명소, 문화시설(전시·박물관·영화), 백화점, 방탈출·볼링 등 놀거리
const SPOT_KEYWORDS = ['백화점', '방탈출', '볼링'];

const LADDER_ROWS = 8;
const LADDER_COLS = 4;

type Ladder = {
  bars: boolean[][]; // bars[row][j]: 열 j와 j+1 사이 가로줄
  ends: Cuisine[];   // 아래 칸마다 음식 종류
  start: number;     // 출발 열
  trail: number[];   // 각 줄마다 점이 머문 열
};

const makeLadder = (): Ladder => {
  const ends = [...CUISINES].sort(() => Math.random() - 0.5).slice(0, LADDER_COLS);
  const bars: boolean[][] = [];
  for (let r = 0; r < LADDER_ROWS; r++) {
    const row = [false, false, false];
    for (let j = 0; j < 3; j++) {
      if (j > 0 && row[j - 1]) continue; // 가로줄끼리 붙지 않게
      row[j] = Math.random() < 0.5;
    }
    bars.push(row);
  }
  const start = Math.floor(Math.random() * LADDER_COLS);
  const trail: number[] = [];
  let c = start;
  for (let r = 0; r < LADDER_ROWS; r++) {
    if (c < LADDER_COLS - 1 && bars[r][c]) c += 1;
    else if (c > 0 && bars[r][c - 1]) c -= 1;
    trail.push(c);
  }
  return { bars, ends, start, trail };
};

const Chip = ({
  text,
  active,
  disabled,
  onPress,
}: {
  text: string;
  active?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    style={[styles.chip, active && styles.chipActive, disabled && styles.chipDisabled]}
  >
    <Text
      style={[
        styles.chipText,
        active && styles.chipTextActive,
        disabled && styles.chipTextDisabled,
      ]}
    >
      {text}
    </Text>
  </TouchableOpacity>
);

export default function FoodRouteScreen() {
  const [area, setArea] = useState('마곡');
  const [cuisine, setCuisine] = useState<Cuisine | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [car, setCar] = useState(true);

  const [foodPool, setFoodPool] = useState<Place[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [ladder, setLadder] = useState<Ladder | null>(null);
  const [step, setStep] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<Cuisine | null>(null);

  const [visits, setVisits] = useState<Visit[]>(() => loadVisits());
  const [pending, setPending] = useState<Place | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftMemo, setDraftMemo] = useState('');

  const visitedIds = () => new Set(visits.map((v) => v.placeId));

  // 음식점 기준 주변 카페와 볼거리 후보
  const nearby = async (p: Place, withCar: boolean) => {
    const r = withCar ? RADIUS_CAR : RADIUS_WALK;
    const base = { lat: p.lat, lng: p.lng };
    const [cafes, ...rest] = await Promise.all([
      searchPlaces({ category: 'CE7', ...base, radius: r.cafe }),
      searchPlaces({ category: 'AT4', ...base, radius: r.spot }),
      searchPlaces({ category: 'CT1', ...base, radius: r.spot }),
      ...SPOT_KEYWORDS.map((k) => searchPlaces({ query: k, ...base, radius: r.spot })),
    ]);
    // 관광명소·문화시설·키워드 결과를 한 줄로 섞어서 종류가 골고루 나오게 함
    const groups = rest;
    const spots: Place[] = [];
    const max = Math.max(...groups.map((g) => g.length), 0);
    for (let i = 0; i < max; i++) {
      for (const g of groups) if (g[i]) spots.push(g[i]);
    }
    return { cafes, spots: uniq(spots) };
  };

  const hasParking = (p: Place) =>
    searchPlaces({ category: 'PK6', lat: p.lat, lng: p.lng, radius: 300 })
      .then((list) => list.length > 0)
      .catch(() => true); // 확인 실패 시 후보에서 빼지 않음

  const makeRoute = async (
    food: Place,
    id: number,
    withCar: boolean,
    taken: Set<string>,
    visited: Set<string>
  ): Promise<Route | null> => {
    const { cafes, spots } = await nearby(food, withCar);
    const ok = (list: Place[]) => list.filter((p) => p.id !== food.id && !visited.has(p.id));
    const cafePool = uniq(ok(cafes));
    const spotPool = uniq(ok(spots));
    // 다른 루트와 겹치지 않는 곳을 우선, 없으면 겹쳐도 채움
    const ci = pickIndex(cafePool, taken);
    const si = pickIndex(spotPool, taken);
    const cafeIdx = ci >= 0 ? ci : 0;
    const spotIdx = si >= 0 ? si : 0;
    if (cafePool.length === 0 || spotPool.length === 0) return null;
    return {
      id,
      slots: [
        { kind: 'food', pool: [food], idx: 0 },
        { kind: 'cafe', pool: cafePool, idx: cafeIdx },
        { kind: 'spot', pool: spotPool, idx: spotIdx },
      ],
    };
  };

  const buildRoutes = async (c: Cuisine, a: string, withCar: boolean) => {
    const area0 = a.trim();
    if (!area0) {
      setError('지역을 먼저 입력해 주세요.');
      return;
    }
    setLoading(true);
    setError(null);
    setRoutes([]);
    try {
      const visited = visitedIds();
      let foods = (
        await searchPlaces({ query: `${area0} ${c.q}`, category: 'FD6' })
      ).filter((p) => !visited.has(p.id));

      // 차량이 있으면 근처 주차장이 확인되는 곳만 안내
      if (withCar) {
        const top = foods.slice(0, 10);
        const ok = await Promise.all(top.map(hasParking));
        foods = top.filter((_, i) => ok[i]);
      }

      foods = foods.slice(0, MAX_ROUTES);
      setFoodPool(foods);
      if (foods.length === 0) {
        setError('조건에 맞는 식당이 없어요. 지역이나 조건을 바꿔 보세요.');
        return;
      }

      const built: Route[] = [];
      const taken = new Set<string>();
      for (const food of foods) {
        if (built.length >= MAX_ROUTES) break;
        const r = await makeRoute(food, built.length + 1, withCar, taken, visited);
        if (r) {
          built.push(r);
          r.slots.forEach((s) => taken.add(cur(s).id));
        }
      }
      if (built.length === 0) {
        setError('근처에 카페와 볼거리가 함께 있는 곳을 못 찾았어요. 지역을 넓혀 보세요.');
        return;
      }
      setRoutes(built);
    } catch {
      setError('불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  const onGroup = (g: Group) => {
    const kids = g.children ?? [];
    if (kids.length === 1) {
      onCuisine(kids[0]); // 세부 메뉴가 하나뿐이면 바로 고름
      return;
    }
    setExpanded(expanded === g.label ? null : g.label);
  };

  // 고르기만 함 (검색은 추천 버튼에서)
  const onCuisine = (c: Cuisine) => {
    setCuisine(c);
    setRoutes([]);
    setError(null);
  };

  const changeCar = (v: boolean) => {
    setCar(v);
    setRoutes([]);
  };

  // 랜덤 뽑기: 음식 종류를 무작위로 골라서 바로 추천
  const randomPick = () => {
    if (spinning) return;
    const L = makeLadder();
    setLadder(L);
    setStep(0);
    setWinner(null);
    setSpinning(true);
    setRoutes([]);
    setError(null);
    let i = 0;
    const tick = () => {
      i += 1;
      setStep(i);
      if (i < LADDER_ROWS) {
        setTimeout(tick, 260);
        return;
      }
      const w = L.ends[L.trail[LADDER_ROWS - 1]];
      setWinner(w);
      setSpinning(false);
      setCuisine(w);
      buildRoutes(w, area, car);
    };
    setTimeout(tick, 260);
  };

  const recommend = () => {
    if (!cuisine) {
      setError('음식 종류를 먼저 골라 주세요.');
      return;
    }
    buildRoutes(cuisine, area, car);
  };

  // 한 칸 바꾸기: 식당을 바꾸면 카페와 볼거리를 새 식당 주변으로 다시 찾음
  const swap = async (routeId: number, slotIdx: number) => {
    const route = routes.find((r) => r.id === routeId);
    if (!route) return;
    const slot = route.slots[slotIdx];
    const taken = usedIds(routes);
    taken.delete(cur(slot).id);

    if (slot.kind !== 'food') {
      const next = pickIndex(slot.pool, taken, slot.idx + 1);
      if (next < 0 || next === slot.idx) {
        setError('바꿀 수 있는 곳이 더 없어요.');
        return;
      }
      setRoutes((prev) =>
        prev.map((r) =>
          r.id !== routeId
            ? r
            : { ...r, slots: r.slots.map((s, i) => (i === slotIdx ? { ...s, idx: next } : s)) }
        )
      );
      return;
    }

    const fi = pickIndex(foodPool, taken, slot.idx + 1);
    if (fi < 0) {
      setError('바꿀 식당이 더 없어요.');
      return;
    }
    const food = foodPool[fi];
    setLoading(true);
    try {
      const visited = visitedIds();
      const rebuilt = await makeRoute(food, routeId, car, taken, visited);
      if (!rebuilt) {
        setError('이 식당 근처에는 카페와 볼거리가 부족해요. 다른 식당을 눌러 보세요.');
        return;
      }
      setRoutes((prev) => prev.map((r) => (r.id === routeId ? rebuilt : r)));
    } catch {
      setError('불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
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
    setPending(null);
    setError(null);
  };

  const removeVisit = (placeId: string) => {
    const next = visits.filter((v) => v.placeId !== placeId);
    setVisits(next);
    saveVisits(next);
  };

  const hasResult = routes.length > 0 || loading || !!error;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={
          hasResult
            ? { paddingBottom: 40 }
            : { flexGrow: 1, justifyContent: 'center', paddingBottom: 40 }
        }
      >
        <View style={styles.searchBox}>
          <Text style={styles.hero}>오늘 뭐하지?</Text>
          <TextInput
            style={styles.bigInput}
            value={area}
            onChangeText={setArea}
            placeholder="지역 (예: 마곡)"
            returnKeyType="search"
            onSubmitEditing={recommend}
          />

          <Text style={styles.labelCenter}>음식 종류</Text>
          <View style={styles.rowCenter}>
            {GROUPS.map((g) => (
              <Chip
                key={g.label}
                text={g.children && g.children.length > 1 ? `${g.label} ›` : g.label}
                active={
                  expanded === g.label || (!!cuisine && !!g.children?.some((c) => c.label === cuisine.label))
                }
                onPress={() => onGroup(g)}
              />
            ))}
          </View>
          {expanded ? (
            <View style={styles.rowCenter}>
              {(GROUPS.find((g) => g.label === expanded)?.children ?? []).map((c) => (
                <Chip
                  key={c.label}
                  text={c.label}
                  active={cuisine?.label === c.label}
                  onPress={() => {
                    // 세부 메뉴를 고르면 바로 추천, 펼친 줄은 그대로 둬서 다시 고를 수 있음
                    setCuisine(c);
                    buildRoutes(c, area, car);
                  }}
                />
              ))}
            </View>
          ) : null}

          <Text style={styles.labelCenter}>조건</Text>
          <View style={styles.rowCenter}>
            <Chip text="차량 있음" active={car} onPress={() => changeCar(true)} />
            <Chip text="차량 없음" active={!car} onPress={() => changeCar(false)} />
            {car ? (
              <>
              </>
            ) : null}
          </View>

          <Text style={styles.labelCenter}>카페 기준</Text>
          <View style={styles.rowCenter}>
            <Chip text="거리" active />
            <Chip text="맛 (준비 중)" disabled />
            <Chip text="분위기 (준비 중)" disabled />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, (!cuisine || loading) && styles.primaryBtnOff]}
            onPress={recommend}
            disabled={!cuisine || loading}
          >
            <Text style={styles.primaryBtnText}>추천 루트 받기</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.secondaryBtn, spinning && styles.primaryBtnOff]}
            onPress={randomPick}
            disabled={loading || spinning}
          >
            <Text style={styles.secondaryBtnText}>랜덤추첨</Text>
          </TouchableOpacity>

          {ladder ? (
            <View style={styles.ladderBox}>
              {Array.from({ length: LADDER_ROWS }).map((_, r) => (
                <View key={r} style={styles.ladderRow}>
                  {Array.from({ length: LADDER_COLS }).map((__, c) => {
                    const hit = step - 1 === r && ladder.trail[r] === c;
                    return (
                      <React.Fragment key={c}>
                        <View style={styles.colCell}>
                          <View style={styles.vLine} />
                          {hit ? <View style={styles.dot} /> : null}
                        </View>
                        {c < LADDER_COLS - 1 ? (
                          <View style={styles.gapCell}>
                            {ladder.bars[r][c] ? <View style={styles.hLine} /> : null}
                          </View>
                        ) : null}
                      </React.Fragment>
                    );
                  })}
                </View>
              ))}
              <View style={styles.ladderRow}>
                {ladder.ends.map((e, c) => (
                  <React.Fragment key={c}>
                    <View style={styles.labelCell}>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.labelText,
                          winner?.label === e.label && styles.labelWinner,
                        ]}
                      >
                        {e.label}
                      </Text>
                    </View>
                    {c < LADDER_COLS - 1 ? <View style={styles.gapCell} /> : null}
                  </React.Fragment>
                ))}
              </View>
              {winner ? <Text style={styles.winnerText}>짠! {winner.label}</Text> : null}
            </View>
          ) : null}
        </View>

        {loading ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {routes.length > 0 ? (
          <Text style={styles.sectionTitle}>추천 루트 {routes.length}개</Text>
        ) : null}
        {routes.map((route) => (
          <View key={route.id} style={styles.routeCard}>
            <Text style={styles.routeTitle}>루트 {route.id}</Text>
            {route.slots.map((s, i) => {
              const p = cur(s);
              return (
                <View key={`${route.id}-${i}`} style={styles.stepRow}>
                  <Text style={styles.stepKind}>{KIND_LABEL[s.kind]}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{p.name}</Text>
                    <Text style={styles.cardSub}>
                      {p.category}
                      {p.distance ? `  ·  ${p.distance}m` : ''}
                    </Text>
                    <Text style={styles.cardSub}>{p.address}</Text>
                    <View style={styles.row}>
                      <Chip text="바꾸기" onPress={() => swap(route.id, i)} />
                      <Chip text="매장 정보" onPress={() => Linking.openURL(p.placeUrl)} />
                      <Chip text="가봤어요" onPress={() => startVisit(p)} />
                    </View>
                  </View>
                </View>
              );
            })}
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAF7', padding: 16 },
  searchBox: { paddingVertical: 8 },
  hero: { fontSize: 24, fontWeight: '700', marginBottom: 14, textAlign: 'center' },
  bigInput: {
    backgroundColor: '#fff',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#e2e2e2',
    paddingHorizontal: 20,
    paddingVertical: 14,
    fontSize: 17,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 18, marginBottom: 8 },
  label: { fontSize: 13, color: '#777', marginTop: 10, marginBottom: 6 },
  error: { color: '#C0392B', marginVertical: 8 },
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
  rowCenter: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  labelCenter: { fontSize: 13, color: '#777', marginTop: 10, marginBottom: 6, textAlign: 'center' },
  secondaryBtn: {
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#2F6FED',
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 10,
    backgroundColor: '#fff',
  },
  secondaryBtnText: { color: '#2F6FED', fontSize: 15, fontWeight: '600' },
  ladderBox: { alignItems: 'center', marginTop: 14 },
  ladderRow: { flexDirection: 'row', height: 26, alignItems: 'center' },
  colCell: { width: 56, height: 26, alignItems: 'center', justifyContent: 'center' },
  vLine: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#bbb' },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#2F6FED' },
  gapCell: { width: 30, height: 26, justifyContent: 'center' },
  hLine: { height: 2, backgroundColor: '#bbb' },
  labelCell: { width: 56, alignItems: 'center' },
  labelText: { fontSize: 11, color: '#555', textAlign: 'center' },
  labelWinner: { color: '#2F6FED', fontWeight: '600' },
  winnerText: { marginTop: 8, fontSize: 15, fontWeight: '500', color: '#2F6FED' },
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
  chipDisabled: { backgroundColor: '#f2f2f2', borderColor: '#eee' },
  chipText: { color: '#333', fontSize: 14 },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  chipTextDisabled: { color: '#aaa' },
  primaryBtn: {
    backgroundColor: '#2F6FED',
    borderRadius: 28,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  primaryBtnOff: { backgroundColor: '#b9c9ee' },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  routeCard: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 10 },
  routeTitle: { fontSize: 14, fontWeight: '700', color: '#2F6FED', marginBottom: 6 },
  stepRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  stepKind: { width: 56, fontSize: 13, color: '#555', fontWeight: '600', marginTop: 2 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 8 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  cardSub: { fontSize: 13, color: '#888', marginTop: 2 },
  editor: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginTop: 8 },
});
