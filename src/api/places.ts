import { API_BASE } from '../config';

export type Category = 'FD6' | 'CE7' | 'AT4' | 'CT1' | 'PK6'; // 음식점, 카페, 관광명소, 문화시설, 주차장

export type Place = {
  id: string;
  name: string;
  category: string;
  address: string;
  lat: number;
  lng: number;
  placeUrl: string; // 카카오맵 상세 페이지 (평점/리뷰는 여기서 확인)
  distance: number; // 기준점으로부터 미터 (없으면 0)
};

type SearchParams = {
  query?: string;
  category?: Category;
  lat?: number;
  lng?: number;
  radius?: number;
};

// 결과는 호출한 화면에서만 쓰고 저장하지 않습니다 (카카오 약관).
export async function searchPlaces(params: SearchParams): Promise<Place[]> {
  const q = new URLSearchParams();
  if (params.query) q.set('query', params.query);
  if (params.category) q.set('category', params.category);
  if (params.lat !== undefined && params.lng !== undefined) {
    q.set('y', String(params.lat));
    q.set('x', String(params.lng));
    q.set('radius', String(params.radius ?? 500));
  }

  const res = await fetch(`${API_BASE}/places?${q.toString()}`);
  if (!res.ok) throw new Error(`places_${res.status}`);

  const data = (await res.json()) as { documents: any[] };
  return data.documents.map((d) => ({
    id: String(d.id),
    name: d.place_name,
    category: d.category_name ?? '',
    address: d.road_address_name || d.address_name || '',
    lat: Number(d.y),
    lng: Number(d.x),
    placeUrl: d.place_url,
    distance: Number(d.distance) || 0,
  }));
}
