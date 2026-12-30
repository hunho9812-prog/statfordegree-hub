"use client";

import { StatsView } from "@/components/StatsView";
import { useContentLedger } from "@/hooks/useContentLedger";

export default function ContentStatsPage({
  scope, titleKey, backHref, backLabel, ledgerHref,
}: {
  scope: string;
  titleKey: string;
  backHref: string;
  backLabel: string;
  ledgerHref: string;
}) {
  const { entries, loading } = useContentLedger(scope);
  return (
    <StatsView
      entries={entries}
      loading={loading}
      titleKey={titleKey}
      defaultTitle="통계"
      backHref={backHref}
      backLabel={backLabel}
      ledgerHref={ledgerHref}
      ledgerLabel="현금흐름표"
      useSavedProfit
      profitNote="순이익은 현금흐름표에 저장된 값으로, 부가세와 영업외수익이 반영된 금액입니다."
    />
  );
}
