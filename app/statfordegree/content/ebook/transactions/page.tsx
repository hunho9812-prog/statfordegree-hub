"use client";

import { ContentTransactionsView } from "@/components/ContentTransactionsView";

export default function EbookTransactionsPage() {
  return (
    <ContentTransactionsView
      scope="ebook"
      titleKey="content_transactions_title"
      defaultTitle="거래 기록"
      backHref="/statfordegree/content/ebook"
      backLabel="전자책"
    />
  );
}
