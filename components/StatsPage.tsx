"use client";

import { StatsView } from "@/components/StatsView";
import { useLedger } from "@/hooks/useLedger";

export default function StatsPage() {
  const { entries, loading } = useLedger();
  return (
    <StatsView
      entries={entries}
      loading={loading}
      titleKey="accounting_stats_title"
      defaultTitle="통계"
      backHref="/statfordegree"
      backLabel="대시보드"
      ledgerHref="/ledger"
      ledgerLabel="장부"
    />
  );
}
