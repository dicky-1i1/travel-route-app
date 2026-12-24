// 카카오 로컬 API 프록시
// - REST API 키는 서버 환경변수(KAKAO_REST_KEY)에만 두고 앱에는 노출하지 않습니다.
// - 응답은 저장하지 않고 그대로 전달만 합니다 (Cache-Control: no-store).
// - 허용된 카테고리(FD6 음식점, CE7 카페)와 반경 범위만 받습니다.

const ALLOWED_CATEGORIES = new Set(['FD6', 'CE7', 'AT4', 'CT1', 'PK6']); // 음식점, 카페, 관광명소, 문화시설(전시·박물관·영화), 주차장

const json = (statusCode, obj) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  },
  body: JSON.stringify(obj),
});

exports.handler = async (event) => {
  const key = process.env.KAKAO_REST_KEY;
  if (!key) return json(500, { error: 'server_not_configured' });

  const p = event.queryStringParameters || {};
  const query = (p.query || '').trim().slice(0, 100);
  const category = p.category || '';
  const hasXY = p.x !== undefined && p.y !== undefined;

  if (!query && !category) return json(400, { error: 'query_or_category_required' });
  if (category && !ALLOWED_CATEGORIES.has(category)) return json(400, { error: 'bad_category' });

  const params = new URLSearchParams();
  if (hasXY) {
    const x = Number(p.x);
    const y = Number(p.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return json(400, { error: 'bad_coords' });
    params.set('x', String(x));
    params.set('y', String(y));
    const radius = Math.min(Math.max(Number(p.radius) || 500, 0), 2000);
    params.set('radius', String(radius));
    params.set('sort', 'distance');
  }

  let endpoint;
  if (query) {
    endpoint = 'keyword';
    params.set('query', query);
    if (category) params.set('category_group_code', category);
  } else {
    endpoint = 'category';
    params.set('category_group_code', category);
  }

  const r = await fetch(
    `https://dapi.kakao.com/v2/local/search/${endpoint}.json?${params.toString()}`,
    { headers: { Authorization: `KakaoAK ${key}` } }
  );
  if (!r.ok) {
    // 카카오가 거절한 이유를 그대로 보여 줍니다 (키 값은 응답에 포함되지 않음)
    const detail = await r.text();
    return json(r.status === 429 ? 429 : 502, {
      error: 'upstream_error',
      upstream_status: r.status,
      detail: detail.slice(0, 300),
    });
  }

  const data = await r.json();
  // 필요한 필드만 전달
  const documents = (data.documents || []).map((d) => ({
    id: d.id,
    place_name: d.place_name,
    category_name: d.category_name,
    road_address_name: d.road_address_name,
    address_name: d.address_name,
    x: d.x,
    y: d.y,
    place_url: d.place_url,
    distance: d.distance,
  }));
  return json(200, { documents });
};
