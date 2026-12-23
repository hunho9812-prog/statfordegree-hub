"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useWorkspaceStore } from "@/lib/store";
import { resolveAssigneeColId, getCustomerAssigneeValue, normalizeOwnerName } from "@/lib/crm-assignee";
import { Users } from "lucide-react";

// "전체" 필터를 가리키는 내부 키 (실제 담당자 이름과 겹치지 않는 값)
const ALL_FILTER = "__all__";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

// Status 라벨이 운영 중 바뀔 수 있어 정확한 문자열이 아니라 포함 여부로 매칭
// (기본값: "외주or분석중" → 분석중, "A/S중" → AS중)
function isAnalyzing(status: string): boolean {
  return status.includes("분석중");
}
function isAS(status: string): boolean {
  return status.includes("A/S") || status.includes("AS");
}
function isCompleted(status: string): boolean {
  return status.includes("제출완료");
}

type Tone = "neutral" | "blue" | "orange";

// 기존 Status 배지에 쓰이는 색(외주or분석중=파랑, A/S중=주황)과 통일 — 배경에 자연스럽게 어울림
const TILE_TONE: Record<Tone, string> = {
  neutral: "bg-[#f7f6f3] dark:bg-[#232323] border-[#e9e9e7] dark:border-[#3a3a3a] text-[#37352f] dark:text-[#e6e6e4]",
  blue: "bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400",
  orange: "bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800 text-orange-600 dark:text-orange-400",
};

function StatTile({ label, value, tone }: { label: string; value: number; tone: Tone }) {
  return (
    <div className={`flex-1 min-w-[150px] rounded-xl border px-4 py-3 ${TILE_TONE[tone]}`}>
      <p className="text-xs font-medium opacity-80">{label}</p>
      <p className="text-3xl font-bold mt-1 leading-none">{value.toLocaleString()}</p>
    </div>
  );
}

export default function CRMDashboard({ idPrefix }: { idPrefix: string }) {
  const customers = useWorkspaceStore((s) => s.customers);
  const customColumns = useWorkspaceStore((s) => s.customColumns);
  const crmColOrder = useWorkspaceStore((s) => s.crmColOrder);
  const crmHiddenCols = useWorkspaceStore((s) => s.crmHiddenCols);
  const crmColTypes = useWorkspaceStore((s) => s.crmColTypes);
  const crmAssignees = useWorkspaceStore((s) => s.crmAssignees);

  // 실제 "담당자" 열 — 기본 _assignee 열이 숨겨지고 커스텀 열(type: assignee)로 대체된
  // 워크스페이스에서도 c.assignee를 직접 읽지 않고 항상 실제로 쓰이는 열의 값을 읽는다.
  // (CRM 테이블과 동일한 규칙을 lib/crm-assignee.ts에서 공유해서, 여기서 다르게 읽는
  // 버그 — 예: 전부 "김은호"로 보이던 문제 — 가 재발하지 않게 한다.)
  const assigneeColId = useMemo(
    () => resolveAssigneeColId(customColumns, crmColOrder, crmHiddenCols, crmColTypes),
    [customColumns, crmColOrder, crmHiddenCols, crmColTypes]
  );

  // 접속 시점의 현재 연-월로 계산 (하드코딩 금지). Date의 getMonth()/getFullYear()가
  // 12월→1월 전환 시 연도도 함께 넘겨주므로 별도 보정 불필요.
  const { month, label, monthPageId } = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    return {
      month: m,
      label: `${y}년 ${m}월`,
      monthPageId: `${idPrefix}-month-${y}-${pad2(m)}`,
    };
  }, [idPrefix]);

  // "총 의뢰 수" 타일은 제출완료 포함 전체 건수를 보여준다
  const allMonthCustomers = useMemo(
    () => customers.filter((c) => c.monthPageId === monthPageId),
    [customers, monthPageId]
  );

  // 분석중/AS중 집계·목록은 제출완료 건을 제외 (진행 중인 작업만 보여줌)
  const monthCustomers = useMemo(
    () => allMonthCustomers.filter((c) => !isCompleted(c.status)),
    [allMonthCustomers]
  );

  const analyzingTotal = useMemo(() => monthCustomers.filter((c) => isAnalyzing(c.status)).length, [monthCustomers]);
  const asTotal = useMemo(() => monthCustomers.filter((c) => isAS(c.status)).length, [monthCustomers]);

  const counts = useMemo(() => {
    const map: Record<string, { analyzing: number; as: number }> = {};
    for (const name of crmAssignees) map[name] = { analyzing: 0, as: 0 };
    for (const c of monthCustomers) {
      const owner = normalizeOwnerName(getCustomerAssigneeValue(c, assigneeColId));
      if (!map[owner]) continue;
      if (isAnalyzing(c.status)) map[owner].analyzing++;
      if (isAS(c.status)) map[owner].as++;
    }
    return map;
  }, [monthCustomers, crmAssignees, assigneeColId]);

  // 버튼을 하나도 누르지 않은 기본 상태(null)에서는 고객 목록을 숨긴다
  const [selected, setSelected] = useState<string | null>(null);
  const toggle = (key: string) => setSelected((prev) => (prev === key ? null : key));

  // 목록에는 선택된 담당자(또는 전체) 중 분석중·AS중 상태인 고객만 노출
  const tableRows = useMemo(() => {
    if (selected === null) return [];
    const base = selected === ALL_FILTER
      ? monthCustomers
      : monthCustomers.filter((c) => normalizeOwnerName(getCustomerAssigneeValue(c, assigneeColId)) === selected);
    return base.filter((c) => isAnalyzing(c.status) || isAS(c.status));
  }, [monthCustomers, selected, assigneeColId]);

  return (
    <div className="mb-8 rounded-xl border border-[#e9e9e7] dark:border-[#3a3a3a] overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-3 bg-[#fafaf9] dark:bg-[#1e1e1e] border-b border-[#e9e9e7] dark:border-[#3a3a3a]">
        <Users size={15} className="text-[#9b9a97]" />
        <span className="text-sm font-semibold text-[#37352f] dark:text-[#e6e6e4]">{label} 현황</span>
      </div>

      <div className="p-4 bg-white dark:bg-[#191919] space-y-4">
        {/* KPI 타일 */}
        <div className="flex flex-wrap gap-3">
          <StatTile label={`${month}월 총 의뢰 수`} value={allMonthCustomers.length} tone="neutral" />
          <StatTile label="분석 중인 의뢰 수" value={analyzingTotal} tone="blue" />
          <StatTile label="AS 진행 중인 의뢰 수" value={asTotal} tone="orange" />
        </div>

        {/* 담당자 필터 */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => toggle(ALL_FILTER)}
            className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
              selected === ALL_FILTER
                ? "bg-[#37352f] dark:bg-[#e6e6e4] text-white dark:text-[#191919] border-transparent"
                : "border-[#e9e9e7] dark:border-[#3f3f3f] text-[#37352f] dark:text-[#e6e6e4] hover:bg-[#f1f1ef] dark:hover:bg-[#252525]"
            }`}
          >
            전체 — 분석중 {analyzingTotal} · AS중 {asTotal}
          </button>
          {crmAssignees.map((name) => {
            const c = counts[name];
            const active = selected === name;
            return (
              <button
                key={name}
                onClick={() => toggle(name)}
                className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  active
                    ? "bg-blue-500 text-white border-transparent"
                    : "border-[#e9e9e7] dark:border-[#3f3f3f] text-[#37352f] dark:text-[#e6e6e4] hover:bg-[#f1f1ef] dark:hover:bg-[#252525]"
                }`}
              >
                {name} — 분석중 {c.analyzing} · AS중 {c.as}
              </button>
            );
          })}
        </div>

        {/* 고객 목록: 담당자 버튼을 누르기 전에는 숨김 */}
        {selected === null ? (
          <p className="text-xs text-[#9b9a97] dark:text-[#6b6b6b] px-1">
            담당자 버튼을 누르면 분석중·AS중 고객 목록이 표시됩니다.
          </p>
        ) : tableRows.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-[#9b9a97] dark:text-[#6b6b6b] rounded-lg border border-dashed border-[#e9e9e7] dark:border-[#3a3a3a]">
            표시할 고객이 없습니다.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#e9e9e7] dark:border-[#3a3a3a]">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-[#9b9a97] border-b border-[#e9e9e7] dark:border-[#3a3a3a]">
                  <th className="text-left font-medium px-4 py-2">이름</th>
                  <th className="text-left font-medium px-4 py-2">담당자</th>
                  <th className="text-left font-medium px-4 py-2">상태</th>
                  <th className="text-left font-medium px-4 py-2">메모</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((c) => (
                  <tr
                    key={c.id}
                    className="border-b border-[#f1f1ef] dark:border-[#2a2a2a] last:border-0 hover:bg-[#fafaf9] dark:hover:bg-[#1e1e1e]"
                  >
                    <td className="px-4 py-2 text-[#37352f] dark:text-[#e6e6e4]">
                      <Link href={`/p/${monthPageId}`} className="hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-[#37352f] dark:text-[#e6e6e4]">{normalizeOwnerName(getCustomerAssigneeValue(c, assigneeColId)) || "—"}</td>
                    <td className="px-4 py-2 text-[#37352f] dark:text-[#e6e6e4]">{c.status || "—"}</td>
                    <td className="px-4 py-2 text-[#9b9a97] truncate max-w-[240px]">{c.memo || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
