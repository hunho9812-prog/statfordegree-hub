"use client";

import DashboardHub, { type DashCard } from "@/components/DashboardHub";

const DEFAULT_CARDS: DashCard[] = [
  { id: "accounting", emoji: "🧾", iconBg: "bg-[#e6ebf1] dark:bg-[#232b33]", title: "회계",      href: "/accounting",              group: "통계 분석" },
  { id: "manual",     emoji: "📋", iconBg: "bg-[#eeede9] dark:bg-[#2a2a27]", title: "메뉴얼",    href: "/manual",                  group: "통계 분석" },
  { id: "crm",        emoji: "👥", iconBg: "bg-[#f1e8e0] dark:bg-[#332a23]", title: "고객관리",  href: "/crm",                     group: "통계 분석" },
  { id: "keywords",   emoji: "🔑", iconBg: "bg-[#e7ece6] dark:bg-[#26302a]", title: "키워드 관리", href: "/statfordegree/keywords", group: "통계 분석" },
  { id: "content",    emoji: "🗂️", iconBg: "bg-[#f0e6e5] dark:bg-[#312625]", title: "콘텐츠 관리", href: "/statfordegree/content",  group: "콘텐츠 관리" },
];

// 추가할 수 있는 미리 정의된 링크 목록
const PRESET_LINKS: DashCard[] = [
  { id: "tasks",    emoji: "✅", iconBg: "bg-[#e2e9e0] dark:bg-[#222b23]", title: "업무 보드", href: "/tasks" },
  { id: "admin",    emoji: "⚙️", iconBg: "bg-[#e7eaec] dark:bg-[#262a2d]", title: "팀원관리",  href: "/admin" },
];

const STORAGE_KEY = "statfordegree_dash_cards_v2";

export default function StatfordegreePage() {
  return (
    <DashboardHub
      title="스탯포디그리"
      storageKey={STORAGE_KEY}
      defaultCards={DEFAULT_CARDS}
      presetLinks={PRESET_LINKS}
    />
  );
}
