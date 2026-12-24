"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export interface HubCardSpec {
  key?: string;
  title: string;
  href: string;
  icon: LucideIcon;
}

// "스튜디오 인덱스" 스타일의 정적(편집 불가) 카드 그리드 — 회계/콘텐츠관리 등
// 하위 허브 화면에서 공통으로 쓴다. 아이콘은 미니멀 톤(얇은 선, 단색 액센트)만
// 쓰고 그라데이션/색상 타일은 쓰지 않아 기존 "스튜디오 인덱스" 방향을 유지한다.
export function HubCardGrid({
  cards,
  getTitle,
}: {
  cards: HubCardSpec[];
  getTitle?: (key: string, fallback: string) => string;
}) {
  return (
    <div className="w-full max-w-2xl grid grid-cols-2 sm:grid-cols-3 gap-5">
      {cards.map((card, i) => {
        const Icon = card.icon;
        const label = card.key && getTitle ? getTitle(card.key, card.title) : card.title;
        return (
          <Link
            key={card.href}
            href={card.href}
            prefetch
            className="group bg-white dark:bg-[#252525] rounded-[2px] p-6 min-h-[152px] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-[transform,box-shadow,background-color,border-color] duration-200 hover:border-[#1d4f46] dark:hover:border-[#6fb8a8] hover:bg-[#f6faf9] dark:hover:bg-[#1a2420] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(29,79,70,0.35)] dark:hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5)] flex flex-col items-start gap-4"
          >
            <Icon size={30} strokeWidth={1.5} className="text-[#1d4f46] dark:text-[#6fb8a8]" />
            <span className="font-display-en italic text-[15px] leading-none w-7 pt-2 border-t-2 border-[#1d4f46] dark:border-[#6fb8a8] text-[#1d4f46] dark:text-[#6fb8a8] transition-[width] duration-200 group-hover:w-10">
              {String(i + 1).padStart(2, "0")}
            </span>
            <p className="font-display-kr font-semibold text-[15px] text-[#37352f] dark:text-[#e6e6e4] group-hover:underline decoration-[#1d4f46] dark:decoration-[#6fb8a8] underline-offset-[3px]">
              {label}
            </p>
          </Link>
        );
      })}
    </div>
  );
}
