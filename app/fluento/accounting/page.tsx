"use client";

import Link from "next/link";
import { ArrowLeft, NotebookText, Calculator } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePageTitles } from "@/hooks/usePageTitles";
import { EditableTitle } from "@/components/EditableTitle";
import { HubCardGrid } from "@/components/HubCardGrid";

const PAGE_TITLE_KEY = "fluento_accounting_title";
const DEFAULT_PAGE_TITLE = "회계";

const CARDS = [
  { key: "fluento_ledger_title", title: "장부",   href: "/fluento/ledger", icon: NotebookText },
  { key: "fluento_calculator_title", title: "계산기", href: "/fluento/calculator", icon: Calculator },
];

export default function FluentoAccountingPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";
  const { getTitle, setTitle } = usePageTitles();

  return (
    <div className="flex-1 overflow-y-auto bg-[#f5f5f7] dark:bg-[#191919] font-body-kr">
      <div className="px-8 pt-6">
        <div className="flex items-center gap-4 mb-6">
          <Link
            href="/fluento"
            prefetch
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-[#9b9a97] dark:text-[#6b6b6b] hover:bg-white dark:hover:bg-[#252525] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-colors"
          >
            <ArrowLeft size={14} /> 플루엔토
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
