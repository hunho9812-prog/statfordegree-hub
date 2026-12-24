"use client";

import Link from "next/link";
import { ArrowLeft, BarChart3, Wallet, HandCoins, NotebookText, Receipt } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePageTitles } from "@/hooks/usePageTitles";
import { EditableTitle } from "@/components/EditableTitle";
import { HubCardGrid } from "@/components/HubCardGrid";

const PAGE_TITLE_KEY = "accounting_title";
const DEFAULT_PAGE_TITLE = "회계";

const CARDS = [
  { key: "accounting_stats_title", title: "통계",      href: "/accounting/stats", icon: BarChart3 },
  { key: "accounting_transfer_title", title: "비용관리",   href: "/accounting/transfer", icon: Wallet },
  { key: "accounting_payroll_title", title: "인건비",    href: "/accounting/payroll", icon: HandCoins },
  { key: "accounting_ledger_title", title: "장부",      href: "/accounting/ledger", icon: NotebookText },
  { key: "accounting_cash_receipts_title", title: "현금영수증", href: "/accounting/cash-receipts", icon: Receipt },
];

export default function AccountingPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const { getTitle, setTitle } = usePageTitles();

  return (
    <div className="flex-1 overflow-y-auto bg-[#f5f5f7] dark:bg-[#191919] font-body-kr">
      <div className="px-8 pt-6">
        <div className="flex items-center gap-4 mb-6">
          <Link
            href="/statfordegree"
            prefetch
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-[#9b9a97] dark:text-[#6b6b6b] hover:bg-white dark:hover:bg-[#252525] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-colors"
          >
            <ArrowLeft size={14} /> 스탯포디그리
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
