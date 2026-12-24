// 가봤던 곳 기록 (웹: 브라우저 localStorage)
// 저장하는 것: 장소 ID, 카카오맵 링크, 사용자가 직접 입력한 이름/메모/날짜
// 저장하지 않는 것: 카카오 API에서 받은 장소명·주소·좌표

export type Visit = {
  placeId: string;
  placeUrl: string;
  name: string; // 사용자가 직접 입력
  memo: string; // 사용자가 직접 입력
  date: string; // YYYY-MM-DD
};

const KEY = 'visits_v1';

export function loadVisits(): Visit[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Visit[]) : [];
  } catch {
    return [];
  }
}

export function saveVisits(list: Visit[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY, JSON.stringify(list));
    }
  } catch {
    // 저장 실패 시 화면 상태만 유지
  }
}
