"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import { getHubAccentColor, getHubGridCols } from "@/lib/hub-colors";

export interface HubCardSpec {
  key?: string;
  title: string;
  href: string;
  icon: LucideIcon;
}

// "스튜디오 인덱스" 스타일의 정적(편집 불가) 카드 그리드 — 회계/콘텐츠관리 등
// 하위 허브 화면에서 공통으로 쓴다. 카드마다 lib/hub-colors의 검증된 따뜻한
// 색을 하나씩 배정해(--accent CSS 변수) 아이콘/인덱스/호버에 쓴다 — 그라데이션
// 타일 대신 얇은 선 아이콘 + 단색이라 "스튜디오 인덱스" 미니멀 톤은 유지하면서
// 카드마다 다른 색으로 생기를 준다.
export function HubCardGrid({
  cards,
  getTitle,
}: {
  cards: HubCardSpec[];
  getTitle?: (key: string, fallback: string) => string;
}) {
  return (
    <div className={`w-full max-w-6xl grid ${getHubGridCols(cards.length)} gap-5`}>
      {cards.map((card, i) => {
        const Icon = card.icon;
        const label = card.key && getTitle ? getTitle(card.key, card.title) : card.title;
        const accentStyle = { "--accent": getHubAccentColor(i) } as CSSProperties;
        return (
          <Link
            key={card.href}
            href={card.href}
            prefetch
            style={accentStyle}
            className="group bg-white dark:bg-[#252525] rounded-[2px] p-6 min-h-[clamp(180px,22vh,240px)] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-[transform,box-shadow,background-color,border-color] duration-200 hover:border-[var(--accent)] hover:bg-[#f6faf9] dark:hover:bg-[#1a2420] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.25)] dark:hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5)] flex flex-col items-start gap-4"
          >
            <Icon size={30} strokeWidth={1.5} className="text-[var(--accent)]" />
            <span className="font-display-en italic text-[15px] leading-none w-7 pt-2 border-t-2 border-[var(--accent)] text-[var(--accent)] transition-[width] duration-200 group-hover:w-10">
              {String(i + 1).padStart(2, "0")}
            </span>
            <p className="font-display-kr font-semibold text-[15px] text-[#37352f] dark:text-[#e6e6e4] group-hover:underline decoration-[var(--accent)] underline-offset-[3px]">
              {label}
            </p>
          </Link>
        );
      })}
    </div>
  );
}
