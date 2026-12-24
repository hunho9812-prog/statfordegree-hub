// 허브 카드(아이콘/인덱스 번호)에 쓰는 따뜻한 카테고리 컬러.
//
// dataviz 스킬의 방법론을 따라 구성: 고정된 순서로만 배정하고(카드 위치가
// 바뀌어도 같은 색 유지하려면 호출부에서 같은 index를 써야 함), 라이트/다크
// 서페이스 양쪽에서 scripts/validate_palette.js 전체 체크(명도 밴드, 채도
// 하한, 색약 인접쌍 분리, 정상 시각 인접쌍 분리, 대비)를 통과한 값만 썼다.
// 같은 5개 hex가 라이트/다크 모두 통과해서 별도 다크 스텝이 필요 없었다.
//
// 대비 체크는 WARN(2.5~3:1 근처)이 남아있는데, 이 색은 텍스트가 아니라
// 아이콘/인덱스 장식에만 쓰고 카드 제목은 항상 일반 잉크색 텍스트로 남아있어
// (색만으로 의미를 전달하지 않음) 완화 규칙을 충족한다.
export const HUB_ACCENT_COLORS = [
  "#b23535", // 베리 레드
  "#c08300", // 앰버
  "#8d4169", // 플럼
  "#d4765d", // 코럴
  "#9a441a", // 러스트
] as const;

export function getHubAccentColor(index: number): string {
  return HUB_ACCENT_COLORS[index % HUB_ACCENT_COLORS.length];
}

// 카드 수에 맞는 허브 그리드 열 수 — 2개/4개는 2열로 채워 빈 칸을 없앤다.
export function getHubGridCols(count: number): string {
  return count === 2 || count === 4 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3";
}
