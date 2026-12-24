"use client";

import DashboardHub, { type DashCard } from "@/components/DashboardHub";

const DEFAULT_CARDS: DashCard[] = [
  { id: "accounting", title: "회계",      href: "/accounting",              group: "통계 분석" },
  { id: "manual",     title: "메뉴얼",    href: "/manual",                  group: "통계 분석" },
  { id: "crm",        title: "고객관리",  href: "/crm",                     group: "통계 분석" },
  { id: "keywords",   title: "키워드 관리", href: "/statfordegree/keywords", group: "통계 분석" },
  { id: "content",    title: "콘텐츠 관리", href: "/statfordegree/content",  group: "콘텐츠 관리" },
];

// 추가할 수 있는 미리 정의된 링크 목록
const PRESET_LINKS: DashCard[] = [
  { id: "tasks",    title: "업무 보드", href: "/tasks" },
  { id: "admin",    title: "팀원관리",  href: "/admin" },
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
