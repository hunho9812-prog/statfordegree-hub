"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePageTitles } from "@/hooks/usePageTitles";
import { EditableTitle } from "@/components/EditableTitle";

const PAGE_TITLE_KEY = "accounting_title";
const DEFAULT_PAGE_TITLE = "회계";

const CARDS = [
  { key: "accounting_stats_title", title: "통계",      href: "/accounting/stats" },
  { key: "accounting_transfer_title", title: "비용관리",   href: "/accounting/transfer" },
  { key: "accounting_payroll_title", title: "인건비",    href: "/accounting/payroll" },
  { key: "accounting_ledger_title", title: "장부",      href: "/accounting/ledger" },
  { key: "accounting_cash_receipts_title", title: "현금영수증", href: "/accounting/cash-receipts" },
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
        <div className="w-full max-w-2xl grid grid-cols-2 sm:grid-cols-3 gap-4">
          {CARDS.map((card, i) => (
            <Link
              key={card.href}
              href={card.href}
              prefetch
              className="group bg-white dark:bg-[#252525] rounded-[2px] p-4 border border-[#e9e9e7] dark:border-[#2f2f2f] transition-[transform,box-shadow,background-color,border-color] duration-200 hover:border-[#1d4f46] dark:hover:border-[#6fb8a8] hover:bg-[#f6faf9] dark:hover:bg-[#1a2420] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(29,79,70,0.35)] dark:hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5)] flex flex-col items-start gap-3"
            >
              <span className="font-display-en italic text-[15px] leading-none w-7 pt-2 border-t-2 border-[#1d4f46] dark:border-[#6fb8a8] text-[#1d4f46] dark:text-[#6fb8a8] transition-[width] duration-200 group-hover:w-10">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p className="font-display-kr font-semibold text-[14px] text-[#37352f] dark:text-[#e6e6e4] group-hover:underline decoration-[#1d4f46] dark:decoration-[#6fb8a8] underline-offset-[3px]">
                {card.key ? getTitle(card.key, card.title) : card.title}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
