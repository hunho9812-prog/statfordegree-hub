"use client";

import { ContentTransactionsView } from "@/components/ContentTransactionsView";

export default function LectureTransactionsPage() {
  return (
    <ContentTransactionsView
      scope="lecture"
      titleKey="content_lecture_transactions_title"
      defaultTitle="거래 기록"
      backHref="/statfordegree/content/lecture"
      backLabel="동영상 강의"
    />
  );
}
