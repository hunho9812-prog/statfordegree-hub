"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, RefreshCw, Settings2, Check, X,
  Plus, GripVertical,
  Wallet, BookOpen, Users, Search, FolderOpen, ClipboardList, UserCog, LayoutGrid,
  type LucideIcon,
} from "lucide-react";
import { useWorkspaceStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { HUB_ACCENT_COLORS, getHubAccentColor, getHubGridCols } from "@/lib/hub-colors";

// 카드 id → 아이콘. 미니멀("스튜디오 인덱스") 톤을 유지하기 위해 얇은 선 아이콘만
// 쓰고 색상 타일/그라데이션은 쓰지 않는다. 매핑이 없는(사용자가 직접 추가한) 카드는
// DEFAULT_ICON으로 대체.
const ICON_MAP: Record<string, LucideIcon> = {
  accounting: Wallet,
  manual: BookOpen,
  crm: Users,
  keywords: Search,
  content: FolderOpen,
  tasks: ClipboardList,
  admin: UserCog,
};
const DEFAULT_ICON: LucideIcon = LayoutGrid;

// 카드 id → 색(lib/hub-colors의 검증된 따뜻한 팔레트). 드래그로 순서가 바뀌어도
// 같은 카드는 같은 색을 유지하도록 위치가 아니라 id로 고정 배정한다. 매핑이
// 없는(사용자가 직접 추가한) 카드는 그룹 내 위치 기준으로 순환 배정.
const CARD_COLOR_MAP: Record<string, string> = {
  accounting: HUB_ACCENT_COLORS[0],
  manual: HUB_ACCENT_COLORS[1],
  crm: HUB_ACCENT_COLORS[2],
  keywords: HUB_ACCENT_COLORS[3],
  content: HUB_ACCENT_COLORS[4],
  tasks: HUB_ACCENT_COLORS[0],
  admin: HUB_ACCENT_COLORS[1],
};
function getCardAccent(card: DashCard, posInGroup: number): string {
  return CARD_COLOR_MAP[card.id] ?? getHubAccentColor(posInGroup);
}

// 서비스별(스탯포디그리/플루엔토 등) 진입 허브 — 카드 목록/순서/이름은
// storageKey로 구분된 localStorage에 저장되어 서비스끼리 서로 영향을 주지 않음.
//
// group 필드는 선택사항: defaultCards 중 하나라도 group을 가지면 그룹 헤더가 있는
// 섹션형 레이아웃으로 렌더링되고, 하나도 없으면 기존처럼 평평한 그리드로 렌더링된다
// (group을 쓰지 않는 기존 서비스는 동작이 전혀 바뀌지 않음).
//
// "스튜디오 인덱스" 방향: 카드마다 색/이모지 타일을 고르는 대신, 그룹 내 순서를
// 그대로 번호로 보여준다 — 드래그로 정렬한 순서 자체가 그 번호의 의미다.

export interface DashCard {
  id: string;
  title: string;
  href: string;
  group?: string;
  /** 이전 버전(이모지+그라데이션 타일)에서 저장된 값 — 더 이상 렌더링하지 않지만
   * 기존 localStorage 데이터와의 호환을 위해 필드만 남겨둔다. */
  emoji?: string;
  iconBg?: string;
}

function loadCards(storageKey: string, defaultCards: DashCard[]): DashCard[] {
  if (typeof window === "undefined") return defaultCards;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const saved = JSON.parse(raw) as DashCard[];
      const hasGroups = defaultCards.some((c) => c.group);
      if (!hasGroups) return saved;
      // 그룹 필드가 새로 추가된 경우: 기존에 저장된(그룹 정보 없는) 카드에
      // id 매칭으로 그룹을 보강해서, 사용자가 커스터마이징한 이름/순서는
      // 그대로 유지하면서 새 그룹 구조에 자연스럽게 편입시킨다.
      const defaultById = new Map(defaultCards.map((c) => [c.id, c]));
      const fallbackGroup = defaultCards[0]?.group;
      return saved.map((c) =>
        c.group ? c : { ...c, group: defaultById.get(c.id)?.group ?? fallbackGroup }
      );
    }
  } catch { /* ignore */ }
  return defaultCards;
}

function saveCards(storageKey: string, cards: DashCard[]) {
  localStorage.setItem(storageKey, JSON.stringify(cards));
}

const ACCENT = "text-[#1d4f46] dark:text-[#6fb8a8]";
const ACCENT_BORDER = "border-[#1d4f46] dark:border-[#6fb8a8]";
const ACCENT_BTN = "bg-[#1d4f46] dark:bg-[#6fb8a8] text-white dark:text-[#0d1a17] hover:bg-[#163f38] dark:hover:bg-[#8cc9ba]";

// ── Main hub ─────────────────────────────────────────────────────────────────

export default function DashboardHub({
  title,
  storageKey,
  defaultCards,
  presetLinks = [],
}: {
  title: string;
  storageKey: string;
  defaultCards: DashCard[];
  presetLinks?: DashCard[];
}) {
  const router = useRouter();
  const loadFromSupabase = useWorkspaceStore((s) => s.loadFromSupabase);
  const isRefreshing = useWorkspaceStore((s) => s.isRefreshing);

  const [cards, setCards] = useState<DashCard[]>(defaultCards);
  const [editMode, setEditMode] = useState(false);
  const [addTargetGroup, setAddTargetGroup] = useState<string | undefined>(undefined);
  const [showAddModal, setShowAddModal] = useState(false);

  // 편집 중 임시 이름
  const [editTitles, setEditTitles] = useState<Record<string, string>>({});

  // 드래그 순서 변경
  const dragIdxRef = useRef<number | null>(null);

  useEffect(() => {
    setCards(loadCards(storageKey, defaultCards));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  // 그룹 목록: defaultCards에 등장하는 순서를 기준으로 삼는다.
  const groupOrder: string[] = [];
  defaultCards.forEach((c) => { if (c.group && !groupOrder.includes(c.group)) groupOrder.push(c.group); });
  const hasGroups = groupOrder.length > 0;

  const commit = (next: DashCard[]) => {
    setCards(next);
    saveCards(storageKey, next);
  };

  const enterEdit = () => {
    const titles: Record<string, string> = {};
    cards.forEach((c) => { titles[c.id] = c.title; });
    setEditTitles(titles);
    setEditMode(true);
  };

  const exitEdit = (save: boolean) => {
    if (save) {
      const next = cards.map((c) => ({ ...c, title: (editTitles[c.id] ?? c.title).trim() || c.title }));
      commit(next);
    }
    setEditMode(false);
    setShowAddModal(false);
  };

  const deleteCard = (id: string) => {
    commit(cards.filter((c) => c.id !== id));
    const newTitles = { ...editTitles };
    delete newTitles[id];
    setEditTitles(newTitles);
  };

  const addCard = (card: DashCard) => {
    const next = [...cards, card];
    commit(next);
    setEditTitles((prev) => ({ ...prev, [card.id]: card.title }));
    setShowAddModal(false);
  };

  // drag-and-drop reorder — 그룹이 있는 경우 같은 그룹 내에서만 순서 변경 허용
  const onDragStart = (idx: number) => { dragIdxRef.current = idx; };
  const onDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    const from = dragIdxRef.current;
    if (from === null || from === idx) return;
    if (hasGroups && (cards[from]?.group ?? "기타") !== (cards[idx]?.group ?? "기타")) return;
    const next = [...cards];
    const [item] = next.splice(from, 1);
    next.splice(idx, 0, item);
    dragIdxRef.current = idx;
    commit(next);
  };

  const openAddModal = (group?: string) => {
    setAddTargetGroup(group);
    setShowAddModal(true);
  };

  // 그룹끼리 열이 어긋나지 않도록 가장 큰 그룹의 카드 수로 열 수를 정한다.
  const gridCols = getHubGridCols(
    hasGroups
      ? Math.max(...groupOrder.map((g) => cards.filter((c) => (c.group ?? groupOrder[0]) === g).length))
      : cards.length
  );

  const renderGrid = (groupCards: { card: DashCard; idx: number }[], group?: string) => (
    <div className={cn("grid gap-5", gridCols)}>
      {groupCards.map(({ card, idx }, posInGroup) => (
        <DashCardItem
          key={card.id}
          card={card}
          index={posInGroup + 1}
          accent={getCardAccent(card, posInGroup)}
          editMode={editMode}
          titleValue={editTitles[card.id] ?? card.title}
          onTitleChange={(v) => setEditTitles((prev) => ({ ...prev, [card.id]: v }))}
          onDelete={() => deleteCard(card.id)}
          onDragStart={() => onDragStart(idx)}
          onDragOver={(e) => onDragOver(e, idx)}
        />
      ))}

      {editMode && (
        <button
          onClick={() => openAddModal(group)}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-[2px] border-2 border-dashed border-[#d9d9d7] dark:border-[#3f3f3f] bg-transparent transition-colors min-h-[clamp(180px,22vh,240px)] text-[#9b9a97] dark:text-[#6b6b6b]",
            "hover:border-[#1d4f46] dark:hover:border-[#6fb8a8] hover:bg-[#1d4f46]/5 dark:hover:bg-[#6fb8a8]/10 hover:text-[#1d4f46] dark:hover:text-[#6fb8a8]"
          )}
        >
          <Plus size={20} />
          <span className="text-sm font-medium font-body-kr">카드 추가</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto bg-[#f5f5f7] dark:bg-[#191919] font-body-kr">
      {/* Header — always at top */}
      <div className="px-8 pt-6 pb-0">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push("/")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-[#9b9a97] dark:text-[#6b6b6b] hover:bg-white dark:hover:bg-[#252525] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-colors"
            >
              <ArrowLeft size={14} /> 홈
            </button>
            <h1 className="font-display-kr text-[22px] font-bold text-[#37352f] dark:text-[#e6e6e4]">{title}</h1>
          </div>
          <div className="flex items-center gap-2">
            {!editMode ? (
              <>
                <button
                  onClick={() => loadFromSupabase()}
                  disabled={isRefreshing}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-[#9b9a97] dark:text-[#6b6b6b] hover:bg-white dark:hover:bg-[#252525] border border-[#e9e9e7] dark:border-[#2f2f2f] disabled:opacity-50 transition-colors"
                >
                  <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
                </button>
                <button
                  onClick={enterEdit}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-[#9b9a97] dark:text-[#6b6b6b] hover:bg-white dark:hover:bg-[#252525] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-colors"
                >
                  <Settings2 size={14} /> 편집
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => exitEdit(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-[#9b9a97] hover:bg-white dark:hover:bg-[#252525] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-colors"
                >
                  <X size={14} /> 취소
                </button>
                <button
                  onClick={() => exitEdit(true)}
                  className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors", ACCENT_BTN)}
                >
                  <Check size={14} /> 저장
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Cards — centered */}
      <div className="flex flex-col items-center justify-center px-8 py-8">
        <div className="w-full max-w-6xl flex flex-col gap-8">
          {hasGroups ? (
            groupOrder.map((group, groupIdx) => {
              const groupCards = cards
                .map((card, idx) => ({ card, idx }))
                .filter(({ card }) => (card.group ?? groupOrder[0]) === group);
              return (
                <div key={group}>
                  <p className="flex items-baseline gap-2 mb-3 px-1">
                    <span className={cn("font-mono-data text-[11px]", ACCENT)}>{String(groupIdx + 1).padStart(2, "0")}</span>
                    <span className="font-display-kr text-[13px] font-semibold text-[#37352f] dark:text-[#e6e6e4]">
                      {group}
                    </span>
                  </p>
                  {renderGrid(groupCards, group)}
                </div>
              );
            })
          ) : (
            renderGrid(cards.map((card, idx) => ({ card, idx })))
          )}

          {editMode && (
            <p className="text-xs text-[#9b9a97] text-center font-body-kr">
              카드를 드래그하여 순서를 변경하거나, 이름을 수정할 수 있습니다.
            </p>
          )}
        </div>
      </div>

      {/* Add card modal */}
      {showAddModal && (
        <AddCardModal
          existingIds={cards.map((c) => c.id)}
          presetLinks={presetLinks}
          groups={groupOrder}
          defaultGroup={addTargetGroup ?? groupOrder[0]}
          onAdd={addCard}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </div>
  );
}

// ── DashCardItem ──────────────────────────────────────────────────────────────

function IndexMark({ index, interactive, color }: { index: number; interactive?: boolean; color?: string }) {
  return (
    <span
      style={color ? { borderColor: color, color } : undefined}
      className={cn(
        "font-display-en italic text-[15px] leading-none w-7 pt-2 border-t-2",
        !color && [ACCENT_BORDER, ACCENT],
        interactive && "transition-[width] duration-200 group-hover:w-10"
      )}
    >
      {String(index).padStart(2, "0")}
    </span>
  );
}

function DashCardItem({
  card, index, accent, editMode, titleValue,
  onTitleChange, onDelete,
  onDragStart, onDragOver,
}: {
  card: DashCard;
  index: number;
  accent: string;
  editMode: boolean;
  titleValue: string;
  onTitleChange: (v: string) => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
}) {
  const Icon = ICON_MAP[card.id] ?? DEFAULT_ICON;

  if (editMode) {
    return (
      <div
        draggable
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        className={cn(
          "relative group bg-white dark:bg-[#252525] rounded-[2px] p-6 min-h-[clamp(180px,22vh,240px)] border-2 flex flex-col items-start gap-3 cursor-grab active:cursor-grabbing",
          ACCENT_BORDER
        )}
      >
        {/* 드래그 핸들 */}
        <div className="absolute top-2 left-2 text-[#9b9a97] opacity-50">
          <GripVertical size={14} />
        </div>

        {/* 삭제 버튼 */}
        <button
          onClick={onDelete}
          className="absolute top-2 right-2 w-5 h-5 flex items-center justify-center rounded-full bg-red-100 dark:bg-red-900/40 text-red-500 hover:bg-red-200 dark:hover:bg-red-800/50 transition-colors"
        >
          <X size={11} />
        </button>

        <div className="w-full pt-5 flex items-center justify-between">
          <IndexMark index={index} color={accent} />
          <Icon size={26} strokeWidth={1.5} style={{ color: accent }} />
        </div>

        {/* 이름 변경 input */}
        <input
          value={titleValue}
          onChange={(e) => onTitleChange(e.target.value)}
          className={cn("w-full text-sm font-medium font-body-kr bg-transparent border-b outline-none text-[#37352f] dark:text-[#e6e6e4] pb-0.5", ACCENT_BORDER)}
          placeholder="카드 이름"
        />

        <p className="font-mono-data text-[10px] text-[#9b9a97] truncate w-full">{card.href}</p>
      </div>
    );
  }

  // 일반 모드 — router.push 버튼이 아니라 <Link>로 렌더한다.
  // 버튼은 클릭한 뒤에야 RSC 페이로드/청크를 받기 시작하지만, Link는 카드가 화면에
  // 보이는 시점에 미리 받아두기 때문에 클릭이 즉시 반응한다.
  return (
    <Link
      href={card.href}
      prefetch
      style={{ "--accent": accent } as React.CSSProperties}
      className="group bg-white dark:bg-[#252525] rounded-[2px] p-6 min-h-[clamp(180px,22vh,240px)] border border-[#e9e9e7] dark:border-[#2f2f2f] transition-[transform,box-shadow,background-color,border-color] duration-200 hover:border-[var(--accent)] hover:bg-[#f6faf9] dark:hover:bg-[#1a2420] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.25)] dark:hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5)] flex flex-col items-start gap-4"
    >
      <Icon size={30} strokeWidth={1.5} style={{ color: accent }} />
      <IndexMark index={index} interactive color={accent} />
      <p className="font-display-kr font-semibold text-[15px] text-[#37352f] dark:text-[#e6e6e4] group-hover:underline decoration-[var(--accent)] underline-offset-[3px]">
        {card.title}
      </p>
    </Link>
  );
}

// ── AddCardModal ──────────────────────────────────────────────────────────────

function AddCardModal({ existingIds, presetLinks, groups, defaultGroup, onAdd, onClose }: {
  existingIds: string[];
  presetLinks: DashCard[];
  groups: string[];
  defaultGroup?: string;
  onAdd: (card: DashCard) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"preset" | "custom">("preset");
  const [customTitle, setCustomTitle] = useState("");
  const [customHref, setCustomHref] = useState("/");
  const [selectedGroup, setSelectedGroup] = useState<string | undefined>(defaultGroup);

  const availablePresets = presetLinks.filter((p) => !existingIds.includes(p.id));

  const withGroup = (card: DashCard): DashCard =>
    groups.length ? { ...card, group: selectedGroup ?? groups[0] } : card;

  const handleAddCustom = () => {
    if (!customTitle.trim()) return;
    onAdd(withGroup({
      id: `custom-${Date.now()}`,
      title: customTitle.trim(),
      href: customHref,
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-[#252525] rounded-[2px] border border-[#e9e9e7] dark:border-[#3f3f3f] shadow-2xl w-96 mx-4 overflow-hidden font-body-kr" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e9e9e7] dark:border-[#2f2f2f]">
          <h2 className="font-display-kr font-bold text-sm text-[#37352f] dark:text-[#e6e6e4]">카드 추가</h2>
          <button onClick={onClose} className="text-[#9b9a97] hover:text-[#37352f] dark:hover:text-[#e6e6e4]">
            <X size={16} />
          </button>
        </div>

        {/* 그룹 선택 */}
        {groups.length > 0 && (
          <div className="px-5 pt-4 pb-1">
            <p className="text-xs font-medium text-[#9b9a97] mb-1.5">추가할 그룹</p>
            <div className="flex flex-wrap gap-1.5">
              {groups.map((g) => (
                <button
                  key={g}
                  onClick={() => setSelectedGroup(g)}
                  className={cn(
                    "px-2.5 py-1 rounded-[2px] text-xs font-semibold border transition-colors",
                    (selectedGroup ?? groups[0]) === g
                      ? "bg-[#1d4f46] dark:bg-[#6fb8a8] text-white dark:text-[#0d1a17] border-[#1d4f46] dark:border-[#6fb8a8]"
                      : "bg-transparent text-[#9b9a97] border-[#e9e9e7] dark:border-[#3f3f3f] hover:border-[#1d4f46] dark:hover:border-[#6fb8a8]"
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-[#e9e9e7] dark:border-[#2f2f2f] mt-2">
          {(["preset", "custom"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "flex-1 py-2.5 text-sm font-medium transition-colors",
                tab === t
                  ? "text-[#1d4f46] dark:text-[#6fb8a8] border-b-2 border-[#1d4f46] dark:border-[#6fb8a8]"
                  : "text-[#9b9a97] hover:text-[#37352f] dark:hover:text-[#e6e6e4]"
              )}
            >
              {t === "preset" ? "기존 메뉴" : "직접 입력"}
            </button>
          ))}
        </div>

        <div className="p-5">
          {tab === "preset" ? (
            availablePresets.length === 0 ? (
              <p className="text-sm text-[#9b9a97] text-center py-6">추가 가능한 기본 메뉴가 없습니다.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {availablePresets.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onAdd(withGroup(p))}
                    className="flex items-center justify-between px-4 py-3 rounded-[2px] border border-[#e9e9e7] dark:border-[#3f3f3f] hover:border-[#1d4f46] dark:hover:border-[#6fb8a8] transition-colors text-left"
                  >
                    <p className="font-display-kr text-sm font-medium text-[#37352f] dark:text-[#e6e6e4]">{p.title}</p>
                    <p className="font-mono-data text-xs text-[#9b9a97]">{p.href}</p>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="flex flex-col gap-3">
              {/* 이름 */}
              <div>
                <label className="text-xs font-medium text-[#9b9a97] block mb-1">카드 이름</label>
                <input
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="예: 급여명세서"
                  className="w-full px-3 py-2 text-sm border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-[2px] bg-[#f7f6f3] dark:bg-[#2f2f2f] text-[#37352f] dark:text-[#e6e6e4] outline-none focus:border-[#1d4f46] dark:focus:border-[#6fb8a8] transition-colors"
                />
              </div>

              {/* 링크 */}
              <div>
                <label className="text-xs font-medium text-[#9b9a97] block mb-1">링크 경로</label>
                <input
                  value={customHref}
                  onChange={(e) => setCustomHref(e.target.value)}
                  placeholder="예: /payroll 또는 /p/페이지ID"
                  className="w-full px-3 py-2 text-sm border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-[2px] bg-[#f7f6f3] dark:bg-[#2f2f2f] text-[#37352f] dark:text-[#e6e6e4] outline-none focus:border-[#1d4f46] dark:focus:border-[#6fb8a8] transition-colors font-mono-data"
                />
              </div>

              <button
                onClick={handleAddCustom}
                disabled={!customTitle.trim()}
                className={cn("w-full py-2.5 rounded-[2px] text-sm font-semibold disabled:opacity-40 transition-colors", ACCENT_BTN)}
              >
                <Plus size={14} className="inline mr-1.5" />
                카드 추가
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
