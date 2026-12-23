"use client";

import { ContentLedgerView } from "@/components/ContentLedgerView";

export default function EbookLedgerPage() {
  return (
    <ContentLedgerView
      scope="ebook"
      titleKey="content_ledger_title"
      defaultTitle="현금흐름표"
      backHref="/statfordegree/content/ebook"
      backLabel="전자책"
    />
  );
}
