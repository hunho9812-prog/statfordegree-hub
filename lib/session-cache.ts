// 화면을 열자마자 이전 데이터를 보여주고 뒤에서 최신화(stale-while-revalidate)하기 위한 캐시.
// 메모리 + sessionStorage에 두므로 페이지 이동·새로고침에는 유지되고, 탭을 닫거나
// 로그아웃하면 사라진다. (팀원 이메일 등이 공용 PC에 남지 않도록 localStorage는 쓰지 않음)

const PREFIX = "stathub-cache:";
const memory = new Map<string, unknown>();
let generation = 0;

export function readCache<T>(key: string): T | null {
  if (memory.has(key)) return memory.get(key) as T;
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (raw === null) return null;
    const value = JSON.parse(raw) as T;
    memory.set(key, value);
    return value;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, value: T) {
  memory.set(key, value);
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // 용량 초과 등 — 메모리 캐시만으로 동작
  }
}

/** 로그아웃 시 호출. 진행 중이던 요청이 뒤늦게 캐시를 다시 채우지 않도록 세대도 올린다. */
export function clearCache() {
  generation++;
  memory.clear();
  try {
    for (const k of Object.keys(sessionStorage)) {
      if (k.startsWith(PREFIX)) sessionStorage.removeItem(k);
    }
  } catch {
    // sessionStorage 접근 불가 환경
  }
}

const inflight = new Map<string, { gen: number; promise: Promise<unknown> }>();

/** 조회 후 캐시에 저장. 같은 key의 요청이 진행 중이면 합친다. fetcher가 null이면 실패로 보고 캐시를 유지한다. */
export function loadCached<T>(key: string, fetcher: () => Promise<T | null>): Promise<T | null> {
  const running = inflight.get(key);
  if (running && running.gen === generation) return running.promise as Promise<T | null>;
  const gen = generation;
  const promise = (async () => {
    try {
      const value = await fetcher();
      if (gen !== generation) return null;
      if (value !== null) writeCache(key, value);
      return value;
    } catch (e) {
      console.error(`[cache] ${key} 조회 실패`, e);
      return null;
    }
  })();
  inflight.set(key, { gen, promise });
  void promise.finally(() => {
    if (inflight.get(key)?.promise === promise) inflight.delete(key);
  });
  return promise;
}
