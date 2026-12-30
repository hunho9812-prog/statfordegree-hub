"use client";

import Link from "next/link";
import { ArrowLeft, BarChart3, LineChart, ListOrdered } from "lucide-react";
import { usePageTitles } from "@/hooks/usePageTitles";
import { useAuth } from "@/components/AuthProvider";
import { EditableTitle } from "@/components/EditableTitle";
import { HubCardGrid } from "@/components/HubCardGrid";

const PAGE_TITLE_KEY = "content_ebook_title";
const DEFAULT_PAGE_TITLE = "전자책";

const CARDS = [
  { key: "content_ledger_title", title: "현금흐름표", href: "/statfordegree/content/ebook/ledger", icon: LineChart },
  { key: "content_transactions_title", title: "거래 기록", href: "/statfordegree/content/ebook/transactions", icon: ListOrdered },
  { key: "content_ebook_stats_title", title: "통계", href: "/statfordegree/content/ebook/stats", icon: BarChart3 },
];

export default function ContentEbookPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const { getTitle, setTitle } = usePageTitles();
  return (
    <div className="flex-1 overflow-y-auto bg-[#f5f5f7] dark:bg-[#191919] font-body-kr">
      <div className="px-8 pt-6">
        <div className="flex items-center gap-4 mb-6">
          <Link
            href="/statfordegree/content"
            prefetch
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-[#9b9a97] dark:text-[#6b6b6b] hover:bg-white dark:hover:bg-[#252525] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-colors"
          >
            <ArrowLeft size={14} /> 콘텐츠 관리
          </Link>
          <EditableTitle
            value={getTitle(PAGE_TITLE_KEY, DEFAULT_PAGE_TITLE)}
            isAdmin={isAdmin}
            onSave={(next) => setTitle(PAGE_TITLE_KEY, next)}
            className="font-display-kr text-xl font-bold text-[#37352f] dark:text-[#e6e6e4]"
          />
        </div>
      </div>

      <div className="flex items-center justify-center px-8 py-8">
        <HubCardGrid cards={CARDS} getTitle={getTitle} />
      </div>
    </div>
  );
}
