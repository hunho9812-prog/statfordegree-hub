"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, RefreshCw, Settings2, Check, X,
  Plus, Trash2, GripVertical, Pencil,
} from "lucide-react";
import { useWorkspaceStore } from "@/lib/store";
import { cn } from "@/lib/utils";

// 서비스별(스탯포디그리/플루엔토 등) 진입 허브 — 카드 목록/순서/이름/색상은
// storageKey로 구분된 localStorage에 저장되어 서비스끼리 서로 영향을 주지 않음.
//
// group 필드는 선택사항: defaultCards 중 하나라도 group을 가지면 그룹 헤더가 있는
// 섹션형 레이아웃으로 렌더링되고, 하나도 없으면 기존처럼 평평한 그리드로 렌더링된다
// (group을 쓰지 않는 기존 서비스는 동작이 전혀 바뀌지 않음).

export interface DashCard {
  id: string;
  emoji: string;
  iconBg: string;
  title: string;
  href: string;
  group?: string;
}

// 카드 아이콘 타일 배경 — 채도 높은 2색 그라데이션 대신, 홈 화면과 같은 계열의
// 차분한 단색 틴트 8종. 명도·채도를 맞춰서 어떤 조합이어도 튀지 않는다.
const TILE_OPTIONS = [
  "bg-[#e7ece6] dark:bg-[#26302a]", // sage
  "bg-[#eeede9] dark:bg-[#2a2a27]", // stone
  "bg-[#e6ebf1] dark:bg-[#232b33]", // dust
  "bg-[#f1e8e0] dark:bg-[#332a23]", // clay
  "bg-[#e2e9e0] dark:bg-[#222b23]", // moss
  "bg-[#f1ecdd] dark:bg-[#322d20]", // sand
  "bg-[#f0e6e5] dark:bg-[#312625]", // rose
  "bg-[#e7eaec] dark:bg-[#262a2d]", // slate
];

// 이전(그라데이션) 버전에서 저장된 카드를 위한 호환 처리 — "from-"로 시작하는
// 옛 값이 발견되면 카드 id를 해시해 새 TILE_OPTIONS 중 하나로 결정적으로 치환한다.
// (한 사용자가 직접 커스터마이징해 localStorage에 저장해둔 색상이 업데이트 후
// 사라지거나 깨져 보이지 않도록 하기 위함 — 완전히 같은 색은 아니어도 카드마다
// 다른 톤을 유지한다.)
function normalizeIconBg(iconBg: string, id: string): string {
  if (iconBg.startsWith("bg-[")) return iconBg;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TILE_OPTIONS[h % TILE_OPTIONS.length];
}

const QUICK_EMOJIS = ["📊","🔄","👷","📒","📋","👥","✅","⚙️","🏠","📁","📝","🎯","💡","🔑","📅","💼","🗂️","📌","⭐","🔧","📈","💰","🏷️","🖼️"];

function loadCards(storageKey: string, defaultCards: DashCard[]): DashCard[] {
  if (typeof window === "undefined") return defaultCards;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const saved = (JSON.parse(raw) as DashCard[]).map((c) => ({
        ...c,
        iconBg: normalizeIconBg(c.iconBg, c.id),
      }));
      const hasGroups = defaultCards.some((c) => c.group);
      if (!hasGroups) return saved;
      // 그룹 필드가 새로 추가된 경우: 기존에 저장된(그룹 정보 없는) 카드에
      // id 매칭으로 그룹을 보강해서, 사용자가 커스터마이징한 이름/순서/이모지는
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

  const updateEmoji = (id: string, emoji: string) => {
    commit(cards.map((c) => c.id === id ? { ...c, emoji } : c));
  };

  const updateGradient = (id: string, iconBg: string) => {
    commit(cards.map((c) => c.id === id ? { ...c, iconBg } : c));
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

  const renderGrid = (groupCards: { card: DashCard; idx: number }[], group?: string) => (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
      {groupCards.map(({ card, idx }) => (
        <DashCardItem
          key={card.id}
          card={card}
          editMode={editMode}
          titleValue={editTitles[card.id] ?? card.title}
          onTitleChange={(v) => setEditTitles((prev) => ({ ...prev, [card.id]: v }))}
          onDelete={() => deleteCard(card.id)}
          onEmojiChange={(emoji) => updateEmoji(card.id, emoji)}
          onGradientChange={(g) => updateGradient(card.id, g)}
          onDragStart={() => onDragStart(idx)}
          onDragOver={(e) => onDragOver(e, idx)}
        />
      ))}

      {editMode && (
        <button
          onClick={() => openAddModal(group)}
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#d9d9d7] dark:border-[#3f3f3f] bg-transparent hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 transition-all min-h-[140px] text-[#9b9a97] dark:text-[#6b6b6b] hover:text-blue-500"
        >
          <Plus size={24} />
          <span className="text-sm font-medium">카드 추가</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto bg-[#f5f5f7] dark:bg-[#191919]">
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
            <h1 className="text-xl font-bold text-[#37352f] dark:text-[#e6e6e4]">{title}</h1>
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
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm bg-blue-500 text-white hover:bg-blue-600 transition-colors"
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
        <div className="w-full max-w-2xl flex flex-col gap-8">
          {hasGroups ? (
            groupOrder.map((group) => {
              const groupCards = cards
                .map((card, idx) => ({ card, idx }))
                .filter(({ card }) => (card.group ?? groupOrder[0]) === group);
              return (
                <div key={group}>
                  <p className="text-xs font-semibold text-[#9b9a97] mb-3 px-1">
                    {group}
                  </p>
                  {renderGrid(groupCards, group)}
                </div>
              );
            })
          ) : (
            renderGrid(cards.map((card, idx) => ({ card, idx })))
          )}

          {editMode && (
            <p className="text-xs text-[#9b9a97] text-center">
              카드를 드래그하여 순서를 변경하거나, 이모지·색상·이름을 수정할 수 있습니다.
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

function DashCardItem({
  card, editMode, titleValue,
  onTitleChange, onDelete, onEmojiChange, onGradientChange,
  onDragStart, onDragOver,
}: {
  card: DashCard;
  editMode: boolean;
  titleValue: string;
  onTitleChange: (v: string) => void;
  onDelete: () => void;
  onEmojiChange: (emoji: string) => void;
  onGradientChange: (g: string) => void;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
}) {
  const [showEmojiPop, setShowEmojiPop] = useState(false);
  const [showGradPop, setShowGradPop] = useState(false);
  const emojiRef = useRef<HTMLDivElement>(null);
  const gradRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function h(e: MouseEvent) {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) setShowEmojiPop(false);
      if (gradRef.current && !gradRef.current.contains(e.target as Node)) setShowGradPop(false);
    }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  if (editMode) {
    return (
      <div
        draggable
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        className="relative group bg-white dark:bg-[#252525] rounded-2xl p-4 border-2 border-blue-300 dark:border-blue-700 shadow-sm flex flex-col items-center gap-2 text-center cursor-grab active:cursor-grabbing"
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

        {/* 아이콘 영역 — 이모지 + 색상 변경 */}
        <div className="flex flex-col items-center gap-1">
          <div className="relative" ref={emojiRef}>
            <button
              onClick={() => { setShowEmojiPop((v) => !v); setShowGradPop(false); }}
              className={`w-[60px] h-[60px] rounded-[16px] ${card.iconBg} flex items-center justify-center text-2xl hover:scale-105 transition-transform`}
              title="이모지 변경"
            >
              {card.emoji}
            </button>
            {showEmojiPop && (
              <div className="absolute left-1/2 -translate-x-1/2 top-[68px] z-50 bg-white dark:bg-[#2f2f2f] border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-xl shadow-xl p-2 w-52">
                <p className="text-[10px] text-[#9b9a97] mb-1.5 px-1 font-medium">이모지</p>
                <div className="grid grid-cols-8 gap-0.5">
                  {QUICK_EMOJIS.map((em) => (
                    <button key={em} onClick={() => { onEmojiChange(em); setShowEmojiPop(false); }}
                      className="w-6 h-6 flex items-center justify-center text-base rounded hover:bg-[rgba(55,53,47,0.08)]">
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 색상 변경 */}
          <div className="relative" ref={gradRef}>
            <button
              onClick={() => { setShowGradPop((v) => !v); setShowEmojiPop(false); }}
              className="flex items-center gap-1 text-[10px] text-[#9b9a97] hover:text-[#37352f] dark:hover:text-[#e6e6e4] px-1.5 py-0.5 rounded border border-[#e9e9e7] dark:border-[#3f3f3f] hover:border-blue-400 transition-colors"
              title="색상 변경"
            >
              <Pencil size={9} /> 색상
            </button>
            {showGradPop && (
              <div className="absolute left-1/2 -translate-x-1/2 top-7 z-50 bg-white dark:bg-[#2f2f2f] border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-xl shadow-xl p-2 w-44">
                <p className="text-[10px] text-[#9b9a97] mb-1.5 px-1 font-medium">배경 색상</p>
                <div className="grid grid-cols-4 gap-1">
                  {TILE_OPTIONS.map((g) => (
                    <button key={g} onClick={() => { onGradientChange(g); setShowGradPop(false); }}
                      className={cn(`w-8 h-8 rounded-lg ${g} hover:scale-110 transition-transform`,
                        card.iconBg === g && "ring-2 ring-blue-400 ring-offset-1"
                      )} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 이름 변경 input */}
        <input
          value={titleValue}
          onChange={(e) => onTitleChange(e.target.value)}
          className="w-full text-center text-sm font-medium bg-transparent border-b border-blue-300 dark:border-blue-600 outline-none text-[#37352f] dark:text-[#e6e6e4] pb-0.5"
          placeholder="카드 이름"
        />

        <p className="text-[10px] text-[#9b9a97] truncate w-full text-center">{card.href}</p>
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
      className="group bg-white dark:bg-[#252525] rounded-2xl p-5 border border-[#e9e9e7] dark:border-[#2f2f2f] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-1 flex flex-col items-center gap-3 text-center"
    >
      <div className={`w-[68px] h-[68px] rounded-[18px] ${card.iconBg} flex items-center justify-center text-3xl`}>
        {card.emoji}
      </div>
      <p className="font-medium text-sm text-[#37352f] dark:text-[#e6e6e4]">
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
  const [customEmoji, setCustomEmoji] = useState("📄");
  const [customGrad, setCustomGrad] = useState(TILE_OPTIONS[0]);
  const [selectedGroup, setSelectedGroup] = useState<string | undefined>(defaultGroup);
  const [showEmojiPop, setShowEmojiPop] = useState(false);

  const availablePresets = presetLinks.filter((p) => !existingIds.includes(p.id));

  const withGroup = (card: DashCard): DashCard =>
    groups.length ? { ...card, group: selectedGroup ?? groups[0] } : card;

  const handleAddCustom = () => {
    if (!customTitle.trim()) return;
    onAdd(withGroup({
      id: `custom-${Date.now()}`,
      emoji: customEmoji,
      iconBg: customGrad,
      title: customTitle.trim(),
      href: customHref,
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-[#252525] rounded-2xl border border-[#e9e9e7] dark:border-[#3f3f3f] shadow-2xl w-96 mx-4 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e9e9e7] dark:border-[#2f2f2f]">
          <h2 className="font-bold text-sm text-[#37352f] dark:text-[#e6e6e4]">카드 추가</h2>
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
                    "px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors",
                    (selectedGroup ?? groups[0]) === g
                      ? "bg-blue-500 text-white border-blue-500"
                      : "bg-transparent text-[#9b9a97] border-[#e9e9e7] dark:border-[#3f3f3f] hover:border-blue-400"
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
                  ? "text-blue-500 border-b-2 border-blue-500"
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
                    className="flex items-center gap-3 px-4 py-3 rounded-xl border border-[#e9e9e7] dark:border-[#3f3f3f] hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 transition-all text-left"
                  >
                    <div className={`w-10 h-10 rounded-xl ${p.iconBg} flex items-center justify-center text-xl flex-shrink-0`}>
                      {p.emoji}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#37352f] dark:text-[#e6e6e4]">{p.title}</p>
                      <p className="text-xs text-[#9b9a97]">{p.href}</p>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="flex flex-col gap-3">
              {/* 이모지 + 색상 */}
              <div className="flex items-center gap-3">
                <div className="relative">
                  <button
                    onClick={() => setShowEmojiPop((v) => !v)}
                    className={`w-12 h-12 rounded-xl ${customGrad} flex items-center justify-center text-2xl hover:scale-105 transition-transform`}
                  >
                    {customEmoji}
                  </button>
                  {showEmojiPop && (
                    <div className="absolute left-0 top-14 z-50 bg-white dark:bg-[#2f2f2f] border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-xl shadow-xl p-2 w-52">
                      <div className="grid grid-cols-8 gap-0.5 mb-2">
                        {QUICK_EMOJIS.map((em) => (
                          <button key={em} onClick={() => { setCustomEmoji(em); setShowEmojiPop(false); }}
                            className="w-6 h-6 flex items-center justify-center text-base rounded hover:bg-[rgba(55,53,47,0.08)]">
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <p className="text-xs text-[#9b9a97] mb-1 font-medium">배경 색상</p>
                  <div className="grid grid-cols-6 gap-1">
                    {TILE_OPTIONS.map((g) => (
                      <button key={g} onClick={() => setCustomGrad(g)}
                        className={cn(`w-6 h-6 rounded-md ${g} hover:scale-110 transition-transform`,
                          customGrad === g && "ring-2 ring-blue-400 ring-offset-1"
                        )} />
                    ))}
                  </div>
                </div>
              </div>

              {/* 이름 */}
              <div>
                <label className="text-xs font-medium text-[#9b9a97] block mb-1">카드 이름</label>
                <input
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="예: 급여명세서"
                  className="w-full px-3 py-2 text-sm border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-lg bg-[#f7f6f3] dark:bg-[#2f2f2f] text-[#37352f] dark:text-[#e6e6e4] outline-none focus:border-blue-400 transition-colors"
                />
              </div>

              {/* 링크 */}
              <div>
                <label className="text-xs font-medium text-[#9b9a97] block mb-1">링크 경로</label>
                <input
                  value={customHref}
                  onChange={(e) => setCustomHref(e.target.value)}
                  placeholder="예: /payroll 또는 /p/페이지ID"
                  className="w-full px-3 py-2 text-sm border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-lg bg-[#f7f6f3] dark:bg-[#2f2f2f] text-[#37352f] dark:text-[#e6e6e4] outline-none focus:border-blue-400 transition-colors font-mono"
                />
              </div>

              <button
                onClick={handleAddCustom}
                disabled={!customTitle.trim()}
                className="w-full py-2.5 rounded-xl bg-blue-500 text-white text-sm font-semibold hover:bg-blue-600 disabled:opacity-40 transition-colors"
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
