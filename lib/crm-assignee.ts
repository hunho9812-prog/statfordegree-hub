import type { Customer, CustomColumnDef, CustomColumnType } from "./types";

// ─── 담당자(assignee) 값이 실제로 어느 열에 저장돼 있는지 찾아내는 공용 로직 ───
//
// CRM 테이블은 기본 제공 "_assignee" 열 대신, 사용자가 만든 커스텀 열(type: assignee)을
// "담당자"로 쓰고 "_assignee" 열은 숨겨두는 워크스페이스가 있다. 이 경우 실제 담당자 값은
// customer.custom_fields[커스텀열id]에 들어있고, customer.assignee(기본 필드)는 항상
// 최초 생성 시의 기본값("김은호")으로 남아있는다.
//
// CRMPage의 테이블/필터는 이를 감안해 "현재 활성화된 담당자 유형 열"을 찾아서 읽지만,
// 대시보드·현금영수증 등 다른 화면이 customer.assignee를 직접 읽으면 전부 잘못된 값을
// 보게 된다. 그런 화면이 새로 생길 때마다 같은 버그를 반복하지 않도록, 이 판별 로직을
// 한 곳에만 두고 모든 화면이 가져다 쓰게 한다.

export const BUILTIN_ASSIGNEE_DEFAULT_TYPE: Record<string, CustomColumnType> = {
  _name: "text",
  _assignee: "assignee",
  _route: "text",
  _alba: "assignee",
  _settlement: "number",
  _total: "number",
  _balance: "number",
  _submit_date: "date",
  _status: "status",
  _memo: "text",
};

export const DEFAULT_CRM_COL_ORDER: string[] = [
  "_name", "_assignee", "_route", "_alba", "_settlement", "_total", "_balance",
  "_submit_date", "_status", "_memo",
];

const BUILTIN_FIELD: Record<string, keyof Customer> = {
  _name: "name",
  _assignee: "assignee",
  _route: "route",
  _alba: "alba",
  _settlement: "settlement_amount",
  _total: "total_amount",
  _balance: "balance",
  _submit_date: "submit_date",
  _status: "status",
  _memo: "memo",
};

/**
 * 현재 워크스페이스 설정 기준으로 "담당자" 역할을 하는 열의 id를 찾는다.
 * CRMPage의 열 순서/숨김/유형 오버라이드 규칙과 동일하게 계산해야
 * 테이블에서 보이는 담당자와 다른 화면이 읽는 담당자가 항상 일치한다.
 */
export function resolveAssigneeColId(
  customColumns: CustomColumnDef[],
  crmColOrder: string[] | null,
  crmHiddenCols: string[],
  crmColTypes: Record<string, CustomColumnType>
): string {
  const hiddenSet = new Set(crmHiddenCols);
  const sortedCustomCols = [...customColumns].sort((a, b) => a.order - b.order);

  let order: string[];
  if (crmColOrder) {
    const inOrder = new Set(crmColOrder);
    const newCustomIds = sortedCustomCols.filter((c) => !inOrder.has(c.id)).map((c) => c.id);
    if (newCustomIds.length > 0) {
      const merged = [...crmColOrder];
      const insertAt = merged.indexOf("_submit_date");
      merged.splice(insertAt === -1 ? merged.length : insertAt, 0, ...newCustomIds);
      order = merged;
    } else {
      order = crmColOrder;
    }
  } else {
    order = [
      ...DEFAULT_CRM_COL_ORDER.slice(0, 7),
      ...sortedCustomCols.map((c) => c.id),
      ...DEFAULT_CRM_COL_ORDER.slice(7),
    ];
  }

  const customById = Object.fromEntries(sortedCustomCols.map((c) => [c.id, c]));

  for (const id of order) {
    if (id !== "_name" && hiddenSet.has(id)) continue;
    const isBuiltin = BUILTIN_ASSIGNEE_DEFAULT_TYPE[id] !== undefined;
    const effectiveType = isBuiltin
      ? crmColTypes[id] ?? BUILTIN_ASSIGNEE_DEFAULT_TYPE[id]
      : crmColTypes[id] ?? customById[id]?.type;
    if (effectiveType === "assignee") return id;
  }
  return "_assignee";
}

/** 주어진 담당자 열 id를 기준으로, 해당 고객의 실제 담당자 값을 읽는다. */
export function getCustomerAssigneeValue(customer: Customer, assigneeColId: string): string {
  const field = BUILTIN_FIELD[assigneeColId];
  if (field) {
    const v = customer[field];
    return v === null || v === undefined ? "" : String(v);
  }
  const v = customer.custom_fields?.[assigneeColId];
  return v === null || v === undefined ? "" : String(v);
}

// 담당자 값 비교용 정규화 — 과거 데이터에 섞여 들어간 앞뒤 공백이나
// 자모 분리(NFD) 인코딩 때문에 화면엔 똑같이 보여도 "===" 비교가 깨지는 걸 방지한다.
export function normalizeOwnerName(v: string | null | undefined): string {
  return (v ?? "").normalize("NFC").trim();
}
