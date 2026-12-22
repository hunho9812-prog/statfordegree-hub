"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useWorkspaceStore } from "@/lib/store";
import { Users } from "lucide-react";

// 담당자는 3명 고정 (고객관리양식_대시보드.md 0-4)
const FIXED_ASSIGNEES = ["김은호", "김현호", "김세윤"];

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

export default function CRMDashboard({ idPrefix }: { idPrefix: string }) {
  const customers = useWorkspaceStore((s) => s.customers);

  // 접속 시점의 현재 연-월로 계산 (하드코딩 금지). Date의 getMonth()/getFullYear()가
  // 12월→1월 전환 시 연도도 함께 넘겨주므로 별도 보정 불필요.
  const { label, monthPageId } = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    return {
      label: `${y}년 ${m}월`,
      monthPageId: `${idPrefix}-month-${y}-${pad2(m)}`,
    };
  }, [idPrefix]);

  // 제출완료 건은 대시보드 현황에서 제외 (진행 중인 작업만 보여줌)
  const monthCustomers = useMemo(
    () => customers.filter((c) => c.monthPageId === monthPageId && !isCompleted(c.status)),
    [customers, monthPageId]
  );

  const [selected, setSelected] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, { analyzing: number; as: number }> = {};
    for (const name of FIXED_ASSIGNEES) map[name] = { analyzing: 0, as: 0 };
    for (const c of monthCustomers) {
      if (!map[c.assignee]) continue;
      if (isAnalyzing(c.status)) map[c.assignee].analyzing++;
      if (isAS(c.status)) map[c.assignee].as++;
    }
    return map;
  }, [monthCustomers]);

  const filtered = useMemo(
    () => (selected ? monthCustomers.filter((c) => c.assignee === selected) : monthCustomers),
    [monthCustomers, selected]
  );

  return (
    <div className="mb-8 rounded-xl border border-[#e9e9e7] dark:border-[#3a3a3a] overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-3 bg-[#fafaf9] dark:bg-[#1e1e1e] border-b border-[#e9e9e7] dark:border-[#3a3a3a]">
        <Users size={15} className="text-[#9b9a97]" />
        <span className="text-sm font-semibold text-[#37352f] dark:text-[#e6e6e4]">{label} 현황</span>
        <span className="text-xs text-[#9b9a97]">{monthCustomers.length}건</span>
      </div>

      <div className="flex flex-wrap gap-2 p-4 bg-white dark:bg-[#191919]">
        <button
          onClick={() => setSelected(null)}
          className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
            selected === null
              ? "bg-[#37352f] dark:bg-[#e6e6e4] text-white dark:text-[#191919] border-transparent"
              : "border-[#e9e9e7] dark:border-[#3f3f3f] text-[#37352f] dark:text-[#e6e6e4] hover:bg-[#f1f1ef] dark:hover:bg-[#252525]"
          }`}
        >
          전체 ({monthCustomers.length})
        </button>
        {FIXED_ASSIGNEES.map((name) => {
          const c = counts[name];
          const active = selected === name;
          return (
            <button
              key={name}
              onClick={() => setSelected((prev) => (prev === name ? null : name))}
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

      {filtered.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-[#9b9a97] dark:text-[#6b6b6b] border-t border-[#e9e9e7] dark:border-[#3a3a3a]">
          표시할 고객이 없습니다.
        </div>
      ) : (
        <div className="overflow-x-auto border-t border-[#e9e9e7] dark:border-[#3a3a3a]">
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
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-[#f1f1ef] dark:border-[#2a2a2a] last:border-0 hover:bg-[#fafaf9] dark:hover:bg-[#1e1e1e]"
                >
                  <td className="px-4 py-2 text-[#37352f] dark:text-[#e6e6e4]">
                    <Link href={`/p/${monthPageId}`} className="hover:underline">
                      {c.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-[#37352f] dark:text-[#e6e6e4]">{c.assignee || "—"}</td>
                  <td className="px-4 py-2 text-[#37352f] dark:text-[#e6e6e4]">{c.status || "—"}</td>
                  <td className="px-4 py-2 text-[#9b9a97] truncate max-w-[240px]">{c.memo || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
