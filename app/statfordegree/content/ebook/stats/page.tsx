"use client";

import dynamic from "next/dynamic";

const ContentStatsPage = dynamic(() => import("@/components/ContentStatsPage"), { ssr: false });

export default function EbookStatsPage() {
  return (
    <ContentStatsPage
      scope="ebook"
      titleKey="content_ebook_stats_title"
      backHref="/statfordegree/content/ebook"
      backLabel="전자책"
      ledgerHref="/statfordegree/content/ebook/ledger"
    />
  );
}
