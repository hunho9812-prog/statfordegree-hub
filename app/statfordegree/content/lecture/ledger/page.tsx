"use client";

import { ContentLedgerView } from "@/components/ContentLedgerView";

export default function LectureLedgerPage() {
  return (
    <ContentLedgerView
      scope="lecture"
      titleKey="content_lecture_ledger_title"
      defaultTitle="현금흐름표"
      backHref="/statfordegree/content/lecture"
      backLabel="동영상 강의"
    />
  );
}
