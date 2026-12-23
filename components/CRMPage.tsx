"use client";

import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo, memo } from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useWorkspaceStore } from "@/lib/store";
import { useShallow } from "zustand/react/shallow";
import type { Customer, CustomerRoute, StatusOption, StatusCategory, CustomColumnDef, CustomColumnType, CrmTag } from "@/lib/types";
import { resolveAssigneeColId, normalizeOwnerName } from "@/lib/crm-assignee";
import { v4 as uuidv4 } from "uuid";
import {
  Plus, Trash2, Settings, X, Check, GripVertical, ArrowRightLeft,
  Filter, ChevronUp, ChevronDown, Pencil,
  ChevronLeft, ChevronRight, Receipt,
} from "lucide-react";

// 담당자 아바타 색상 팔레트 (인덱스 순환)
const ASSIGNEE_PALETTE = [
  { bg: "#fde68a", text: "#78350f" },
  { bg: "#ddd6fe", text: "#5b21b6" },
  { bg: "#a7f3d0", text: "#065f46" },
  { bg: "#fecaca", text: "#991b1b" },
  { bg: "#bfdbfe", text: "#1e40af" },
  { bg: "#fcd34d", text: "#92400e" },
  { bg: "#d9f99d", text: "#3f6212" },
  { bg: "#fbcfe8", text: "#9d174d" },
];

function getAssigneeStyle(name: string, assignees: string[]) {
  const idx = assignees.indexOf(name);
  return ASSIGNEE_PALETTE[idx >= 0 ? idx % ASSIGNEE_PALETTE.length : 0];
}

// 담당자 필터 버튼 목록은 crmAssignees(store, 담당자 옵션 편집으로 관리)를 그대로 따른다.
// 과거엔 여기 별도로 고정 배열을 두었는데, crmAssignees에 담당자가 추가돼도 필터 버튼엔
// 반영되지 않는 불일치가 생겼다 — 단일 소스(crmAssignees)만 쓰도록 통일.

const TAG_COLOR_PRESETS: CrmTag[] = [
  { label: "", bg: "#eef2ff", text: "#4338ca" },
  { label: "", bg: "#eff6ff", text: "#1d4ed8" },
  { label: "", bg: "#f0fdf4", text: "#166534" },
  { label: "", bg: "#fff7ed", text: "#9a3412" },
  { label: "", bg: "#fef9c3", text: "#854d0e" },
  { label: "", bg: "#fdf2f8", text: "#9d174d" },
  { label: "", bg: "#fef2f2", text: "#991b1b" },
  { label: "", bg: "#f9fafb", text: "#374151" },
];

// ─── Custom column type metadata ─────────────────────────────────────────────

const COL_TYPE_OPTIONS: { value: CustomColumnType; label: string; icon: string }[] = [
  { value: "checkbox",  label: "체크박스", icon: "☑" },
  { value: "text",      label: "텍스트",   icon: "T" },
  { value: "number",    label: "숫자",     icon: "#" },
  { value: "date",      label: "날짜",     icon: "📅" },
  { value: "assignee",  label: "담당자",   icon: "👤" },
  { value: "status",    label: "Status",   icon: "●" },
];

// ─── Built-in (fixed) column specs ───────────────────────────────────────────

interface BuiltinColSpec {
  id: string;
  defaultLabel: string;
  field: keyof Customer;
  deletable: boolean;
}

const BUILTIN_COLS: BuiltinColSpec[] = [
  { id: "_name",        defaultLabel: "이름",    field: "name",              deletable: false },
  { id: "_assignee",    defaultLabel: "담당자",   field: "assignee",          deletable: true  },
  { id: "_route",       defaultLabel: "Tags",    field: "route",             deletable: true  },
  { id: "_alba",        defaultLabel: "알바",    field: "alba",              deletable: true  },
  { id: "_settlement",  defaultLabel: "정산금액", field: "settlement_amount", deletable: true  },
  { id: "_total",       defaultLabel: "전체금액", field: "total_amount",      deletable: true  },
  { id: "_balance",     defaultLabel: "잔금",    field: "balance",           deletable: true  },
  { id: "_submit_date", defaultLabel: "제출날짜", field: "submit_date",       deletable: true  },
  { id: "_status",      defaultLabel: "Status",  field: "status",            deletable: true  },
  { id: "_memo",        defaultLabel: "메모",    field: "memo",              deletable: true  },
];

const BUILTIN_BY_ID = Object.fromEntries(BUILTIN_COLS.map((c) => [c.id, c]));

const DEFAULT_COL_ORDER: string[] = [
  "_name", "_assignee", "_route", "_alba", "_settlement", "_total", "_balance",
  // custom cols go here (dynamic)
  "_submit_date", "_status", "_memo",
];

// Unified column descriptor used throughout the component
interface AnyCol {
  id: string;
  label: string;
  kind: "builtin" | "checkbox"; // builtin = fixed field, checkbox = custom
  field?: keyof Customer;        // set for builtin
  colDef?: CustomColumnDef;      // set for checkbox
  deletable: boolean;
  effectiveType: CustomColumnType; // actual rendering type (may be overridden)
}

// default type per builtin column id
const BUILTIN_DEFAULT_TYPE: Record<string, CustomColumnType> = {
  _name: "text",
  _assignee: "assignee",
  _route: "text",
  _alba: "assignee",
  _settlement: "number",
  _total: "number",
  _balance: "number",
  _submit_date: "date",
  _status: "status",
  _memo: "text",
};

// ─── Portal dropdown ──────────────────────────────────────────────────────────

function AnchoredDropdown({
  open,
  anchorRef,
  onClose,
  width = 176,
  children,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  width?: number;
  children: React.ReactNode;
}) {
  const [style, setStyle] = useState<React.CSSProperties>({});
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const spaceBelow = viewportH - rect.bottom;
    const spaceAbove = rect.top;
    const desiredMaxH = 320;
    const openUp = spaceBelow < desiredMaxH && spaceAbove > spaceBelow;
    let left = rect.left;
    if (left + width > viewportW - 8) left = Math.max(8, viewportW - width - 8);
    setStyle({
      position: "fixed",
      left,
      width,
      ...(openUp
        ? { bottom: viewportH - rect.top + 4, maxHeight: Math.max(80, spaceAbove - 12) }
        : { top: rect.bottom + 4, maxHeight: Math.max(80, spaceBelow - 12) }),
    });
  }, [open, anchorRef, width]);

  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (
        menuRef.current && !menuRef.current.contains(e.target as Node) &&
        anchorRef.current && !anchorRef.current.contains(e.target as Node)
      ) { onClose(); }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open, onClose, anchorRef]);

  if (!open) return null;
  return createPortal(
    <div
      ref={menuRef}
      style={style}
      className="z-50 bg-white dark:bg-[#2f2f2f] border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-lg shadow-lg py-1 overflow-y-auto"
    >
      {children}
    </div>,
    document.body
  );
}

// ─── Column filter types ──────────────────────────────────────────────────────

export type ColFilterMulti    = { kind: "multiselect"; selected: string[] };
export type ColFilterCheckbox = { kind: "checkbox";    value: "checked" | "unchecked" | null };
export type ColFilterText     = { kind: "text";        value: string };
export type ColFilter = ColFilterMulti | ColFilterCheckbox | ColFilterText;

// ─── Filter chips ─────────────────────────────────────────────────────────────

const CHIP_BTN = "flex items-center gap-1 pl-2 pr-1 py-1 text-xs rounded-l border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50 transition-colors";
const CHIP_X   = "px-1.5 py-1 text-xs rounded-r border border-l-0 border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/30 text-blue-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors";

/* Multi-select chip: shows searchable checklist (담당자, Tags, Status…) */
function FilterChipMulti({ colLabel, values, filter, onChange, onRemove }: {
  colLabel: string;
  values: { key: string; display: React.ReactNode }[];
  filter: ColFilterMulti;
  onChange: (f: ColFilterMulti) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const btnRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { selected } = filter;
  const total = values.length;
  const allSelected = selected.length === total;

  const toggle = (key: string) => {
    const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
    onChange({ ...filter, selected: next });
  };

  const visibleValues = search
    ? values.filter((v) => String(v.key).toLowerCase().includes(search.toLowerCase()))
    : values;

  const summary = selected.length === 0
    ? "없음"
    : selected.length === total
    ? "전체"
    : selected.slice(0, 2).join(", ") + (selected.length > 2 ? ` 외 ${selected.length - 2}` : "");

  return (
    <div className="flex items-center">
      <button ref={btnRef} onClick={() => { setOpen((o) => !o); setTimeout(() => inputRef.current?.focus(), 50); }}
        className={CHIP_BTN}>
        <Filter size={10} />
        <span className="font-medium">{colLabel}:</span>
        <span className="max-w-[120px] truncate">{summary}</span>
        <ChevronDown size={10} className="ml-0.5 flex-shrink-0" />
      </button>
      <button onClick={onRemove} className={CHIP_X}><X size={10} /></button>
      <AnchoredDropdown open={open} anchorRef={btnRef} onClose={() => { setOpen(false); setSearch(""); }} width={220}>
        <div className="p-2">
          {/* Search input */}
          <div className="flex items-center gap-1 px-2 py-1 mb-1 border border-[#e9e9e7] dark:border-[#3f3f3f] rounded text-xs bg-white dark:bg-[#2f2f2f]">
            <Filter size={10} className="text-gray-400 flex-shrink-0" />
            <input ref={inputRef} value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="검색..." className="flex-1 outline-none bg-transparent text-xs" />
            {search && <button onClick={() => setSearch("")}><X size={10} className="text-gray-400" /></button>}
          </div>
          {/* Select all / clear */}
          <div className="flex items-center justify-between px-1 pb-1.5 mb-1 border-b border-[#e9e9e7] dark:border-[#3f3f3f]">
            <button onClick={() => onChange({ ...filter, selected: values.map((v) => v.key) })} className="text-[10px] text-blue-500 hover:underline">전체 선택</button>
            <button onClick={() => onChange({ ...filter, selected: [] })} className="text-[10px] text-gray-400 hover:underline">선택 해제</button>
          </div>
          {/* List */}
          <div className="max-h-48 overflow-y-auto">
            {visibleValues.length === 0 && <p className="px-1 py-1 text-xs text-gray-300">결과 없음</p>}
            {visibleValues.map(({ key, display }) => (
              <label key={key} className="flex items-center gap-2 px-1 py-1 text-xs cursor-pointer hover:bg-gray-50 dark:hover:bg-[#3a3a3a] rounded font-normal">
                <input type="checkbox" checked={selected.includes(key)} onChange={() => toggle(key)} className="w-3.5 h-3.5 accent-blue-500 flex-shrink-0" />
                <span className="flex-1 min-w-0">{display}</span>
                {selected.includes(key) && !allSelected && <Check size={10} className="text-blue-500 flex-shrink-0" />}
              </label>
            ))}
          </div>
        </div>
      </AnchoredDropdown>
    </div>
  );
}

/* Checkbox filter chip: 체크됨 / 체크 안됨 */
function FilterChipCheckbox({ colLabel, filter, onChange, onRemove }: {
  colLabel: string;
  filter: ColFilterCheckbox;
  onChange: (f: ColFilterCheckbox) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const label = filter.value === "checked" ? "체크됨" : filter.value === "unchecked" ? "체크 안됨" : "전체";
  return (
    <div className="flex items-center">
      <button ref={btnRef} onClick={() => setOpen((o) => !o)} className={CHIP_BTN}>
        <Filter size={10} />
        <span className="font-medium">{colLabel}:</span>
        <span>{label}</span>
        <ChevronDown size={10} className="ml-0.5 flex-shrink-0" />
      </button>
      <button onClick={onRemove} className={CHIP_X}><X size={10} /></button>
      <AnchoredDropdown open={open} anchorRef={btnRef} onClose={() => setOpen(false)} width={160}>
        <div className="py-1">
          {([null, "checked", "unchecked"] as const).map((v) => (
            <button key={String(v)} onClick={() => { onChange({ ...filter, value: v }); setOpen(false); }}
              className="w-full flex items-center gap-2 text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-[#3a3a3a]">
              {filter.value === v && <Check size={10} className="text-blue-500" />}
              {filter.value !== v && <span className="w-[10px]" />}
              {v === null ? "전체 (필터 없음)" : v === "checked" ? "✓ 체크됨" : "□ 체크 안됨"}
            </button>
          ))}
        </div>
      </AnchoredDropdown>
    </div>
  );
}

/* Text filter chip: 포함 텍스트 입력 */
function FilterChipText({ colLabel, filter, onChange, onRemove }: {
  colLabel: string;
  filter: ColFilterText;
  onChange: (f: ColFilterText) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center">
      <button ref={btnRef} onClick={() => { setOpen((o) => !o); setTimeout(() => inputRef.current?.focus(), 50); }} className={CHIP_BTN}>
        <Filter size={10} />
        <span className="font-medium">{colLabel}:</span>
        {filter.value ? <span className="max-w-[100px] truncate italic">&quot;{filter.value}&quot;</span> : <span className="text-blue-400">입력...</span>}
        <ChevronDown size={10} className="ml-0.5 flex-shrink-0" />
      </button>
      <button onClick={onRemove} className={CHIP_X}><X size={10} /></button>
      <AnchoredDropdown open={open} anchorRef={btnRef} onClose={() => setOpen(false)} width={220}>
        <div className="p-2">
          <p className="text-[10px] text-gray-400 mb-1">포함하는 텍스트</p>
          <div className="flex items-center gap-1 px-2 py-1.5 border border-[#e9e9e7] dark:border-[#3f3f3f] rounded text-xs bg-white dark:bg-[#2f2f2f]">
            <input ref={inputRef} value={filter.value}
              onChange={(e) => onChange({ ...filter, value: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && setOpen(false)}
              placeholder="검색어 입력..." className="flex-1 outline-none bg-transparent text-xs" />
            {filter.value && <button onClick={() => onChange({ ...filter, value: "" })}><X size={10} className="text-gray-400" /></button>}
          </div>
        </div>
      </AnchoredDropdown>
    </div>
  );
}

// ─── Assignee avatar ──────────────────────────────────────────────────────────

function AssigneeAvatar({ name, size = 18, assignees = [] }: { name: string; size?: number; assignees?: string[] }) {
  const style = getAssigneeStyle(name, assignees);
  return (
    <span
      className="rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-semibold"
      style={{ width: size, height: size, backgroundColor: style.bg, color: style.text }}
    >
      {name ? name[0] : "?"}
    </span>
  );
}

function AssigneeCell({ value, onChange, assignees }: { value: string; onChange: (v: string) => void; assignees: string[] }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btnRef} onClick={() => setOpen((o) => !o)} className="flex items-center gap-1.5 text-left w-full">
        <AssigneeAvatar name={value} assignees={assignees} />
        <span className="text-xs text-[#37352f] dark:text-[#e6e6e4] truncate">{value || "—"}</span>
      </button>
      <AnchoredDropdown open={open} anchorRef={btnRef} onClose={() => setOpen(false)} width={140}>
        {assignees.map((a) => (
          <button key={a} onClick={() => { onChange(a); setOpen(false); }}
            className="w-full flex items-center gap-2 text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-[#3a3a3a]">
            <AssigneeAvatar name={a} assignees={assignees} />
            <span className="text-[#37352f] dark:text-[#e6e6e4]">{a}</span>
          </button>
        ))}
      </AnchoredDropdown>
    </>
  );
}

function TagsCell({ value, onChange, tags }: { value: CustomerRoute; onChange: (v: CustomerRoute) => void; tags: CrmTag[] }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const tagDef = tags.find((t) => t.label === value);
  return (
    <>
      <button ref={btnRef} onClick={() => setOpen((o) => !o)} className="text-left">
        {tagDef ? (
          <span className="inline-block px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: tagDef.bg, color: tagDef.text }}>{value}</span>
        ) : (
          <span className="text-xs text-gray-300 dark:text-gray-600">—</span>
        )}
      </button>
      <AnchoredDropdown open={open} anchorRef={btnRef} onClose={() => setOpen(false)} width={120}>
        <button onClick={() => { onChange(""); setOpen(false); }} className="w-full text-left px-3 py-1.5 text-xs text-gray-400 hover:bg-gray-50 dark:hover:bg-[#3a3a3a]">—</button>
        {tags.map((t) => (
          <button key={t.label} onClick={() => { onChange(t.label as CustomerRoute); setOpen(false); }} className="w-full text-left px-3 py-1 hover:bg-gray-50 dark:hover:bg-[#3a3a3a]">
            <span className="inline-block px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: t.bg, color: t.text }}>{t.label}</span>
          </button>
        ))}
      </AnchoredDropdown>
    </>
  );
}

const COLOR_PRESETS = [
  { color: "#f3f0ff", textColor: "#7c3aed", label: "보라" },
  { color: "#fef9c3", textColor: "#854d0e", label: "노랑" },
  { color: "#fff7ed", textColor: "#9a3412", label: "주황" },
  { color: "#eff6ff", textColor: "#1d4ed8", label: "파랑" },
  { color: "#f0fdf4", textColor: "#166534", label: "초록" },
  { color: "#fdf2f8", textColor: "#9d174d", label: "분홍" },
  { color: "#f9fafb", textColor: "#374151", label: "회색" },
  { color: "#fef2f2", textColor: "#991b1b", label: "빨강" },
];

const CATEGORIES: StatusCategory[] = ["할 일", "진행 중", "완료"];

function TextCell({ value, onChange, placeholder = "" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);
  const commit = () => { onChange(draft); setEditing(false); };
  if (editing) {
    return (
      <input ref={ref} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setDraft(value); setEditing(false); } }}
        className="w-full bg-transparent outline-none border-b border-blue-400 text-sm" />
    );
  }
  return (
    <span onClick={() => { setDraft(value); setEditing(true); }}
      className={`block w-full cursor-text text-sm min-h-[20px] ${!value ? "text-gray-300 dark:text-gray-600" : ""}`}>
      {value || placeholder}
    </span>
  );
}

function NumberCell({ value, onChange, placeholder = "" }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value !== null ? String(value) : "");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);
  const commit = () => {
    const n = draft.trim() === "" ? null : Number(draft.replace(/,/g, ""));
    onChange(isNaN(n as number) ? null : n);
    setEditing(false);
  };
  if (editing) {
    return (
      <input ref={ref} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setDraft(value !== null ? String(value) : ""); setEditing(false); } }}
        className="w-full bg-transparent outline-none border-b border-blue-400 text-sm text-right" />
    );
  }
  return (
    <span onClick={() => { setDraft(value !== null ? String(value) : ""); setEditing(true); }}
      className={`block w-full text-right cursor-text text-sm min-h-[20px] ${value === null ? "text-gray-300 dark:text-gray-600" : ""}`}>
      {value !== null ? value.toLocaleString() : placeholder}
    </span>
  );
}

function BoolCell({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex justify-center">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="w-4 h-4 accent-blue-500 cursor-pointer" />
    </div>
  );
}

function StatusCell({ value, statuses, onChange }: { value: string; statuses: StatusOption[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const current = statuses.find((s) => s.label === value);
  return (
    <>
      <button ref={btnRef} onClick={() => setOpen((o) => !o)} className="w-full flex items-center gap-1.5 text-left">
        {current ? (
          <><span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: current.textColor }} /><span className="text-xs text-[#37352f] dark:text-[#e6e6e4] truncate">{current.label}</span></>
        ) : (
          <span className="text-xs text-gray-300 dark:text-gray-600">—</span>
        )}
      </button>
      <AnchoredDropdown open={open} anchorRef={btnRef} onClose={() => setOpen(false)} width={176}>
        <button onClick={() => { onChange(""); setOpen(false); }} className="w-full text-left px-3 py-1.5 text-xs text-gray-400 hover:bg-gray-50 dark:hover:bg-[#3a3a3a]">—</button>
        {CATEGORIES.map((cat) => {
          const items = statuses.filter((s) => s.category === cat);
          if (!items.length) return null;
          return (
            <div key={cat}>
              <p className="px-3 pt-2 pb-0.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wide">{cat}</p>
              {items.map((s) => (
                <button key={s.id} onClick={() => { onChange(s.label); setOpen(false); }}
                  className="w-full flex items-center gap-1.5 text-left px-3 py-1 hover:bg-gray-50 dark:hover:bg-[#3a3a3a]">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: s.textColor }} />
                  <span className="text-xs text-[#37352f] dark:text-[#e6e6e4]">{s.label}</span>
                </button>
              ))}
            </div>
          );
        })}
      </AnchoredDropdown>
    </>
  );
}

// ─── Status option editor ─────────────────────────────────────────────────────

function StatusOptionRow({ status, onSave, onDelete }: { status: StatusOption; onSave: (s: StatusOption) => void; onDelete: (id: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(status.label);
  const [color, setColor] = useState(COLOR_PRESETS.find((p) => p.color === status.color) || COLOR_PRESETS[0]);
  const [category, setCategory] = useState<StatusCategory>(status.category);
  const save = () => { onSave({ ...status, label, color: color.color, textColor: color.textColor, category }); setEditing(false); };
  if (editing) {
    return (
      <div className="flex items-center gap-2 py-1.5 px-2 rounded bg-gray-50 dark:bg-[#2a2a2a] mb-1">
        <input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} className="input-style flex-1 py-0.5 text-xs" autoFocus />
        <select value={category} onChange={(e) => setCategory(e.target.value as StatusCategory)} className="input-style w-24 py-0.5 text-xs">
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="flex gap-1 flex-wrap">
          {COLOR_PRESETS.map((p) => (
            <button key={p.label} onClick={() => setColor(p)} title={p.label}
              className={`w-4 h-4 rounded border ${color.color === p.color ? "border-blue-500" : "border-transparent"}`}
              style={{ backgroundColor: p.color }} />
          ))}
        </div>
        <button onClick={save} className="text-green-500 hover:text-green-700"><Check size={14} /></button>
        <button onClick={() => setEditing(false)} className="text-gray-400 hover:text-gray-600"><X size={14} /></button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 py-1 px-2 rounded hover:bg-gray-50 dark:hover:bg-[#2a2a2a] group mb-1">
      <GripVertical size={12} className="text-gray-300 cursor-grab flex-shrink-0" />
      <span className="inline-block px-2 py-0.5 rounded text-xs font-medium flex-1" style={{ backgroundColor: status.color, color: status.textColor }}>{status.label}</span>
      <button onClick={() => setEditing(true)} className="opacity-0 group-hover:opacity-100 text-xs text-gray-400 hover:text-gray-700 dark:hover:text-gray-200">편집</button>
      <button onClick={() => onDelete(status.id)} className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500"><Trash2 size={12} /></button>
    </div>
  );
}

function StatusEditor({ onClose, idPrefix }: { onClose: () => void; idPrefix: string }) {
  const allCustomerStatuses = useWorkspaceStore((s) => s.customerStatuses);
  const customerStatuses = useMemo(
    () => allCustomerStatuses.filter((s) => isOwnScopeId(idPrefix, s.id)),
    [allCustomerStatuses, idPrefix]
  );
  const upsertCustomerStatus = useWorkspaceStore((s) => s.upsertCustomerStatus);
  const deleteCustomerStatus = useWorkspaceStore((s) => s.deleteCustomerStatus);
  const [newLabel, setNewLabel] = useState("");
  const [newCategory, setNewCategory] = useState<StatusCategory>("할 일");
  const [newColor, setNewColor] = useState(COLOR_PRESETS[0]);
  const addStatus = () => {
    if (!newLabel.trim()) return;
    upsertCustomerStatus({ id: newScopedId(idPrefix), label: newLabel.trim(), color: newColor.color, textColor: newColor.textColor, category: newCategory });
    setNewLabel("");
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white dark:bg-[#252525] border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-xl shadow-2xl w-[500px] max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e9e9e7] dark:border-[#3f3f3f]">
          <h3 className="font-semibold text-[#37352f] dark:text-[#e6e6e4]">Status 옵션 편집</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {CATEGORIES.map((cat) => {
            const items = customerStatuses.filter((s) => s.category === cat);
            return (
              <div key={cat} className="mb-4">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">{cat}</p>
                {items.length === 0 && <p className="text-xs text-gray-300 dark:text-gray-600 px-2">옵션 없음</p>}
                {items.map((s) => <StatusOptionRow key={s.id} status={s} onSave={upsertCustomerStatus} onDelete={deleteCustomerStatus} />)}
              </div>
            );
          })}
        </div>
        <div className="border-t border-[#e9e9e7] dark:border-[#3f3f3f] p-4 space-y-3">
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">새 옵션 추가</p>
          <div className="flex gap-2">
            <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addStatus()} placeholder="옵션 이름" className="input-style flex-1" />
            <select value={newCategory} onChange={(e) => setNewCategory(e.target.value as StatusCategory)} className="input-style w-28">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {COLOR_PRESETS.map((p) => (
              <button key={p.label} onClick={() => setNewColor(p)} title={p.label}
                className={`w-6 h-6 rounded border-2 ${newColor.color === p.color ? "border-blue-500" : "border-transparent"}`}
                style={{ backgroundColor: p.color }} />
            ))}
          </div>
          {newLabel.trim() && (
            <div className="flex items-center gap-2">
              <span className="inline-block px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: newColor.color, color: newColor.textColor }}>{newLabel}</span>
              <span className="text-xs text-gray-400">미리보기</span>
            </div>
          )}
          <button onClick={addStatus} disabled={!newLabel.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500 text-white text-sm rounded-lg hover:bg-blue-600 disabled:opacity-40 transition-colors">
            <Plus size={14} /> 추가
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Assignee editor ─────────────────────────────────────────────────────────

function AssigneeEditor({ assignees, onSave, onClose }: {
  assignees: string[];
  onSave: (names: string[]) => void;
  onClose: () => void;
}) {
  const [list, setList] = useState(assignees);
  const [newName, setNewName] = useState("");
  const add = () => {
    const t = newName.trim();
    if (!t || list.includes(t)) return;
    setList((l) => [...l, t]);
    setNewName("");
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white dark:bg-[#252525] border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-xl shadow-2xl w-[360px] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e9e9e7] dark:border-[#3f3f3f]">
          <h3 className="font-semibold text-[#37352f] dark:text-[#e6e6e4]">담당자 옵션 편집</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 max-h-60 space-y-1">
          {list.map((name, idx) => (
            <div key={name} className="flex items-center justify-between px-3 py-2 rounded bg-gray-50 dark:bg-[#2a2a2a] group">
              <div className="flex items-center gap-2">
                <AssigneeAvatar name={name} assignees={list} size={20} />
                <span className="text-sm text-[#37352f] dark:text-[#e6e6e4]">{name}</span>
              </div>
              <button onClick={() => setList((l) => l.filter((_, i) => i !== idx))}
                className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-opacity"><Trash2 size={14} /></button>
            </div>
          ))}
          {list.length === 0 && <p className="text-xs text-gray-300 dark:text-gray-600 px-2">담당자 없음</p>}
        </div>
        <div className="border-t border-[#e9e9e7] dark:border-[#3f3f3f] p-4 space-y-3">
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">새 담당자 추가</p>
          <div className="flex gap-2">
            <input value={newName} onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder="이름 입력" className="input-style flex-1 text-sm" />
            <button onClick={add} disabled={!newName.trim()}
              className="px-3 py-1.5 text-xs bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-40"><Plus size={14} /></button>
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className="flex-1 py-2 text-sm rounded-lg border border-[#e9e9e7] dark:border-[#3f3f3f] text-[#9b9a97] hover:bg-[#f7f6f3] dark:hover:bg-[#3f3f3f]">취소</button>
            <button onClick={() => { onSave(list); onClose(); }} className="flex-1 py-2 text-sm rounded-lg bg-blue-500 text-white font-semibold hover:bg-blue-600">저장</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Tags editor ──────────────────────────────────────────────────────────────

function TagsEditor({ tags, onSave, onClose }: {
  tags: CrmTag[];
  onSave: (tags: CrmTag[]) => void;
  onClose: () => void;
}) {
  const [list, setList] = useState(tags);
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState(TAG_COLOR_PRESETS[0]);

  const add = () => {
    const t = newLabel.trim();
    if (!t || list.find((x) => x.label === t)) return;
    setList((l) => [...l, { label: t, bg: newColor.bg, text: newColor.text }]);
    setNewLabel("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="bg-white dark:bg-[#252525] border border-[#e9e9e7] dark:border-[#3f3f3f] rounded-xl shadow-2xl w-[400px] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e9e9e7] dark:border-[#3f3f3f]">
          <h3 className="font-semibold text-[#37352f] dark:text-[#e6e6e4]">Tags 옵션 편집</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 max-h-60 space-y-1">
          {list.map((tag, idx) => (
            <div key={tag.label} className="flex items-center justify-between px-3 py-2 rounded bg-gray-50 dark:bg-[#2a2a2a] group">
              <span className="inline-block px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: tag.bg, color: tag.text }}>{tag.label}</span>
              <button onClick={() => setList((l) => l.filter((_, i) => i !== idx))}
                className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-opacity"><Trash2 size={14} /></button>
            </div>
          ))}
          {list.length === 0 && <p className="text-xs text-gray-300 dark:text-gray-600 px-2">태그 없음</p>}
        </div>
        <div className="border-t border-[#e9e9e7] dark:border-[#3f3f3f] p-4 space-y-3">
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">새 태그 추가</p>
          <div className="flex gap-2">
            <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder="태그 이름" className="input-style flex-1 text-sm" />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {TAG_COLOR_PRESETS.map((p, i) => (
              <button key={i} onClick={() => setNewColor(p)}
                className={`w-6 h-6 rounded-full border-2 ${newColor.bg === p.bg ? "border-blue-500 scale-110" : "border-transparent"} transition-transform`}
                style={{ backgroundColor: p.bg }} />
            ))}
          </div>
          {newLabel.trim() && (
            <span className="inline-block px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: newColor.bg, color: newColor.text }}>{newLabel}</span>
          )}
          <div className="flex gap-2">
            <button onClick={add} disabled={!newLabel.trim()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500 text-white text-sm rounded-lg hover:bg-blue-600 disabled:opacity-40">
              <Plus size={14} /> 추가
            </button>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="flex-1 py-2 text-sm rounded-lg border border-[#e9e9e7] dark:border-[#3f3f3f] text-[#9b9a97] hover:bg-[#f7f6f3] dark:hover:bg-[#3f3f3f]">취소</button>
            <button onClick={() => { onSave(list); onClose(); }} className="flex-1 py-2 text-sm rounded-lg bg-blue-500 text-white font-semibold hover:bg-blue-600">저장</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Notion-style unified column header ──────────────────────────────────────

type SortDir = "asc" | "desc" | null;

interface ColumnHeaderProps {
  col: AnyCol;
  allCols: AnyCol[];
  sortField: string | null;
  sortDir: SortDir;
  onSort: (id: string, dir: "asc" | "desc" | null) => void;
  // Filter
  activeFilter?: ColFilter | null;
  onAddFilter?: (colId: string) => void;
  onRemoveFilter?: (colId: string) => void;
  // Values for filter sub-panel
  filterValues?: { key: string; display: React.ReactNode }[];
  // Mutations
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  onInsertLeft?: () => void;
  onInsertRight?: () => void;
  onEditProp?: (label: string, type?: CustomColumnType) => void;
  onDelete?: () => void;
  onEditStatus?: () => void;
  onEditAssignee?: () => void;
  onEditTags?: () => void;
  isFirst: boolean;
  isLast: boolean;
}

function ColumnHeader({
  col, allCols,
  sortField, sortDir, onSort,
  activeFilter, onAddFilter, onRemoveFilter, filterValues,
  onMoveLeft, onMoveRight, onInsertLeft, onInsertRight,
  onEditProp, onDelete, onEditStatus, onEditAssignee, onEditTags,
  isFirst, isLast,
}: ColumnHeaderProps) {
  const [open, setOpen] = useState(false);
  const [subPanel, setSubPanel] = useState<"rename" | "type" | null>(null);
  const [renameVal, setRenameVal] = useState(col.label);
  const [typeVal, setTypeVal] = useState<CustomColumnType>(col.effectiveType);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  const isActiveSort = sortField === col.id;
  const activeSortDir = isActiveSort ? sortDir : null;
  const isFiltered = activeFilter != null;

  const close = () => { setOpen(false); setSubPanel(null); setConfirmDelete(false); };

  const mi = (content: React.ReactNode, onClick?: () => void, cls?: string) => (
    <button onClick={onClick} className={`w-full flex items-center gap-2 text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-[#3a3a3a] ${cls ?? ""}`}>
      {content}
    </button>
  );

  return (
    <div className="flex items-center gap-0.5">
      <button
        ref={btnRef}
        onClick={() => { setOpen((o) => !o); if (open) { setSubPanel(null); setConfirmDelete(false); } }}
        className={`flex items-center gap-0.5 transition-colors hover:text-[#37352f] dark:hover:text-[#e6e6e4] ${isFiltered ? "text-blue-500" : ""} ${isActiveSort ? "font-bold" : ""}`}
      >
        {col.label}
        {isActiveSort && activeSortDir === "asc" && <ChevronUp size={11} />}
        {isActiveSort && activeSortDir === "desc" && <ChevronDown size={11} />}
        {isFiltered && !isActiveSort && <Filter size={10} fill="currentColor" className="ml-0.5" />}
      </button>

      <AnchoredDropdown open={open} anchorRef={btnRef} onClose={close} width={210}>
        {/* Delete confirm */}
        {confirmDelete && (
          <div className="p-3">
            <p className="text-xs font-semibold text-[#37352f] dark:text-[#e6e6e4] mb-1">열 삭제</p>
            <p className="text-[11px] text-gray-400 mb-3">&quot;{col.label}&quot; 열을 삭제하시겠습니까?</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(false)} className="flex-1 py-1 text-xs rounded border border-[#e9e9e7] dark:border-[#3f3f3f] text-gray-400 hover:bg-gray-50">취소</button>
              <button onClick={() => { onDelete?.(); close(); }} className="flex-1 py-1 text-xs rounded bg-red-500 text-white hover:bg-red-600">삭제</button>
            </div>
          </div>
        )}

        {/* 이름 변경 패널 */}
        {!confirmDelete && subPanel === "rename" && (
          <div className="p-3 space-y-2">
            <p className="text-xs font-semibold text-[#37352f] dark:text-[#e6e6e4]">이름 변경</p>
            <input value={renameVal} onChange={(e) => setRenameVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && renameVal.trim()) { onEditProp?.(renameVal.trim()); close(); }
                if (e.key === "Escape") setSubPanel(null);
              }}
              autoFocus className="input-style w-full text-xs" />
            <div className="flex gap-2">
              <button onClick={() => setSubPanel(null)} className="flex-1 py-1 text-xs rounded border border-[#e9e9e7] dark:border-[#3f3f3f] text-gray-400 hover:bg-gray-50 dark:hover:bg-[#3a3a3a]">취소</button>
              <button onClick={() => { if (renameVal.trim()) { onEditProp?.(renameVal.trim()); close(); } }}
                disabled={!renameVal.trim()}
                className="flex-1 py-1 text-xs rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-40">확인</button>
            </div>
          </div>
        )}

        {/* 유형 선택 패널 (커스텀 열 전용) */}
        {!confirmDelete && subPanel === "type" && (
          <div className="p-3 space-y-2">
            <p className="text-xs font-semibold text-[#37352f] dark:text-[#e6e6e4]">유형 선택</p>
            <div className="grid grid-cols-2 gap-1">
              {COL_TYPE_OPTIONS.map((opt) => (
                <button key={opt.value}
                  onClick={() => { setTypeVal(opt.value); onEditProp?.(col.label, opt.value); close(); }}
                  className={`flex items-center gap-1.5 px-2 py-2 rounded text-xs border transition-colors ${typeVal === opt.value ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 font-semibold" : "border-[#e9e9e7] dark:border-[#3f3f3f] text-[#37352f] dark:text-[#e6e6e4] hover:bg-gray-50 dark:hover:bg-[#3a3a3a]"}`}>
                  <span className="text-[13px] w-5 text-center flex-shrink-0">{opt.icon}</span>
                  {opt.label}
                  {typeVal === opt.value && <Check size={10} className="ml-auto flex-shrink-0" />}
                </button>
              ))}
            </div>
            <button onClick={() => setSubPanel(null)} className="w-full py-1 text-xs rounded border border-[#e9e9e7] dark:border-[#3f3f3f] text-gray-400 hover:bg-gray-50 dark:hover:bg-[#3a3a3a]">취소</button>
          </div>
        )}

        {/* (filter sub-panel removed — now handled by chips in filter bar) */}

        {/* Main menu */}
        {!confirmDelete && subPanel === null && (
          <>
            <div className="px-2 pt-2 pb-1">
              <p className="px-1 text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-0.5">정렬</p>
              {mi(<><ChevronUp size={12} className="text-gray-400 flex-shrink-0" /><span>오름차순</span>{isActiveSort && activeSortDir === "asc" && <Check size={10} className="ml-auto text-blue-500" />}</>,
                () => { onSort(col.id, isActiveSort && activeSortDir === "asc" ? null : "asc"); close(); })}
              {mi(<><ChevronDown size={12} className="text-gray-400 flex-shrink-0" /><span>내림차순</span>{isActiveSort && activeSortDir === "desc" && <Check size={10} className="ml-auto text-blue-500" />}</>,
                () => { onSort(col.id, isActiveSort && activeSortDir === "desc" ? null : "desc"); close(); })}
            </div>

            <div className="h-px bg-[#e9e9e7] dark:bg-[#3f3f3f] mx-2 my-1" />
            {isFiltered
              ? mi(<><Filter size={12} className="text-blue-500 flex-shrink-0" /><span className="text-blue-500">필터 적용됨</span><button onClick={(e) => { e.stopPropagation(); onRemoveFilter?.(col.id); close(); }} className="ml-auto text-[10px] text-red-400 hover:text-red-600">제거</button></>, undefined)
              : mi(<><Filter size={12} className="text-gray-400 flex-shrink-0" /><span>필터</span></>, () => { onAddFilter?.(col.id); close(); })}

            <div className="h-px bg-[#e9e9e7] dark:bg-[#3f3f3f] mx-2 my-1" />
            {mi(<><ChevronLeft size={12} className="text-gray-400 flex-shrink-0" /><span>왼쪽으로 이동</span></>,
              () => { onMoveLeft?.(); close(); },
              isFirst ? "opacity-30 cursor-not-allowed pointer-events-none" : "")}
            {mi(<><ChevronRight size={12} className="text-gray-400 flex-shrink-0" /><span>오른쪽으로 이동</span></>,
              () => { onMoveRight?.(); close(); },
              isLast ? "opacity-30 cursor-not-allowed pointer-events-none" : "")}

            <div className="h-px bg-[#e9e9e7] dark:bg-[#3f3f3f] mx-2 my-1" />
            {mi(<><ChevronLeft size={12} className="text-blue-400 flex-shrink-0" /><span>왼쪽에 삽입</span></>,
              () => { onInsertLeft?.(); close(); })}
            {mi(<><ChevronRight size={12} className="text-blue-400 flex-shrink-0" /><span>오른쪽에 삽입</span></>,
              () => { onInsertRight?.(); close(); })}

            <div className="h-px bg-[#e9e9e7] dark:bg-[#3f3f3f] mx-2 my-1" />
            {mi(<><Pencil size={12} className="text-gray-400 flex-shrink-0" /><span>이름 변경</span></>,
              () => { setRenameVal(col.label); setSubPanel("rename"); })}
            {mi(<><span className="text-[13px] w-3 text-center flex-shrink-0">{COL_TYPE_OPTIONS.find(o => o.value === col.effectiveType)?.icon ?? "T"}</span><span>유형 선택</span><span className="ml-auto text-[10px] text-gray-400">{COL_TYPE_OPTIONS.find(o => o.value === col.effectiveType)?.label ?? "텍스트"}</span></>,
              () => { setTypeVal(col.effectiveType); setSubPanel("type"); })}

            {col.deletable && (
              mi(<><Trash2 size={12} className="flex-shrink-0" /><span>속성 삭제</span></>,
                () => setConfirmDelete(true),
                "text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20")
            )}

            {col.id === "_status" && (
              <>
                <div className="h-px bg-[#e9e9e7] dark:bg-[#3f3f3f] mx-2 my-1" />
                {mi(<><Settings size={12} className="text-gray-400 flex-shrink-0" /><span>Status 옵션 편집</span></>,
                  () => { onEditStatus?.(); close(); })}
              </>
            )}
            {col.id === "_assignee" && (
              <>
                <div className="h-px bg-[#e9e9e7] dark:bg-[#3f3f3f] mx-2 my-1" />
                {mi(<><Settings size={12} className="text-gray-400 flex-shrink-0" /><span>담당자 옵션 편집</span></>,
                  () => { onEditAssignee?.(); close(); })}
              </>
            )}
            {col.id === "_route" && (
              <>
                <div className="h-px bg-[#e9e9e7] dark:bg-[#3f3f3f] mx-2 my-1" />
                {mi(<><Settings size={12} className="text-gray-400 flex-shrink-0" /><span>Tags 옵션 편집</span></>,
                  () => { onEditTags?.(); close(); })}
              </>
            )}
          </>
        )}
      </AnchoredDropdown>
    </div>
  );
}

// ─── Add customer row ─────────────────────────────────────────────────────────

const EMPTY_FORM = {
  name: "", assignee: "", route: "" as CustomerRoute,
  settlement_amount: null as number | null, alba: "",
  total_amount: null as number | null, balance: null as number | null,
  custom_fields: {} as Record<string, boolean | string | null>,
  submit_date: "", status: "", memo: "", monthPageId: null as string | null,
};

function AddCustomerRow({ statuses, allCols, onSave, onCancel, assignees, tags, defaultAssignee }: {
  statuses: StatusOption[];
  allCols: AnyCol[];
  onSave: (c: Omit<Customer, "id" | "created_at" | "updated_at">) => void;
  onCancel: () => void;
  assignees: string[];
  tags: CrmTag[];
  defaultAssignee?: string;
}) {
  const [form, setForm] = useState(() => {
    const initialAssignee = defaultAssignee ?? assignees[0] ?? EMPTY_FORM.assignee;
    const base = { ...EMPTY_FORM, assignee: initialAssignee };
    // 담당자 필터 버튼이 가리키는 열이 기본 _assignee 열이 아니라 커스텀 열(type: assignee)로
    // 대체된 워크스페이스도 있으므로, 실제로 쓰이는 열에 기본값을 채운다. 이때 기본 assignee
    // 필드도 같은 값으로 함께 채워야 대시보드·현금영수증처럼 그 필드를 직접 읽는 화면도
    // 올바른 값을 본다 (여기서 불일치가 나면 "전부 김은호로 보임" 같은 버그가 재발한다).
    const assigneeCol = allCols.find((c) => c.effectiveType === "assignee");
    if (!assigneeCol || assigneeCol.id === "_assignee") return base;
    return { ...base, custom_fields: { ...base.custom_fields, [assigneeCol.id]: initialAssignee } };
  });
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => { nameRef.current?.focus(); }, []);

  const set = <K extends keyof typeof EMPTY_FORM>(key: K, value: (typeof EMPTY_FORM)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = () => { if (!form.name.trim()) return; onSave({ ...form, name: form.name.trim() }); };

  return (
    <tr className="border-t-2 border-blue-400 bg-blue-50/50 dark:bg-blue-950/10">
      {allCols.map((col) => {
        if (col.kind === "builtin") {
          if (col.id === "_name") return (
            <td key={col.id} className="px-3 py-2 min-w-[120px]">
              <input ref={nameRef} value={form.name} onChange={(e) => set("name", e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") onCancel(); }}
                placeholder="이름 입력" className="w-full bg-transparent outline-none text-sm placeholder-blue-300" />
            </td>
          );
          if (col.id === "_assignee") return (
            <td key={col.id} className="px-3 py-2">
              <AssigneeCell value={form.assignee} onChange={(v) => set("assignee", v)} assignees={assignees} />
            </td>
          );
          if (col.id === "_route") return (
            <td key={col.id} className="px-3 py-2">
              <TagsCell value={form.route} onChange={(v) => set("route", v)} tags={tags} />
            </td>
          );
          if (col.id === "_alba") return (
            <td key={col.id} className="px-3 py-2">
              <input value={form.alba} onChange={(e) => set("alba", e.target.value)} placeholder="알바" className="w-full bg-transparent outline-none text-sm" />
            </td>
          );
          if (col.id === "_settlement") return (
            <td key={col.id} className="px-3 py-2">
              <input type="number" value={form.settlement_amount ?? ""} onChange={(e) => set("settlement_amount", e.target.value === "" ? null : Number(e.target.value))} className="w-full bg-transparent outline-none text-sm text-right" placeholder="0" />
            </td>
          );
          if (col.id === "_total") return (
            <td key={col.id} className="px-3 py-2">
              <input type="number" value={form.total_amount ?? ""} onChange={(e) => set("total_amount", e.target.value === "" ? null : Number(e.target.value))} className="w-full bg-transparent outline-none text-sm text-right" placeholder="0" />
            </td>
          );
          if (col.id === "_balance") return (
            <td key={col.id} className="px-3 py-2">
              <input type="number" value={form.balance ?? ""} onChange={(e) => set("balance", e.target.value === "" ? null : Number(e.target.value))} className="w-full bg-transparent outline-none text-sm text-right" placeholder="0" />
            </td>
          );
          if (col.id === "_submit_date") return (
            <td key={col.id} className="px-3 py-2">
              <input type="date" value={form.submit_date} onChange={(e) => set("submit_date", e.target.value)} className="w-full bg-transparent outline-none text-sm cursor-pointer" />
            </td>
          );
          if (col.id === "_status") return (
            <td key={col.id} className="px-3 py-2 min-w-[120px]">
              <StatusCell value={form.status} statuses={statuses} onChange={(v) => set("status", v)} />
            </td>
          );
          if (col.id === "_memo") return (
            <td key={col.id} className="px-3 py-2">
              <input value={form.memo} onChange={(e) => set("memo", e.target.value)} placeholder="메모" className="w-full bg-transparent outline-none text-sm" />
            </td>
          );
        }
        // custom col — by type
        const cfVal2 = form.custom_fields[col.id] ?? null;
        const cfSet = (v: boolean | string | null) => set("custom_fields", { ...form.custom_fields, [col.id]: v });
        switch (col.colDef?.type) {
          case "text":
            return <td key={col.id} className="px-3 py-2"><input value={String(cfVal2 ?? "")} onChange={(e) => cfSet(e.target.value)} placeholder="텍스트" className="w-full bg-transparent outline-none text-sm" /></td>;
          case "number":
            return <td key={col.id} className="px-3 py-2"><input type="number" value={cfVal2 !== null && cfVal2 !== "" ? String(cfVal2) : ""} onChange={(e) => cfSet(e.target.value === "" ? null : e.target.value)} placeholder="0" className="w-full bg-transparent outline-none text-sm text-right" /></td>;
          case "date":
            return <td key={col.id} className="px-3 py-2"><input type="date" value={String(cfVal2 ?? "")} onChange={(e) => cfSet(e.target.value)} className="w-full bg-transparent outline-none text-sm cursor-pointer" /></td>;
          case "assignee":
            // 이 커스텀 열이 실제 "담당자" 열로 쓰이는 경우, 기본 assignee 필드도 함께
            // 갱신해야 그 필드를 직접 읽는 화면(대시보드, 현금영수증 등)이 틀어지지 않는다.
            return <td key={col.id} className="px-3 py-2"><AssigneeCell value={String(cfVal2 ?? "")} onChange={(v) => { cfSet(v); set("assignee", v); }} assignees={assignees} /></td>;
          case "status":
            return <td key={col.id} className="px-3 py-2 min-w-[120px]"><StatusCell value={String(cfVal2 ?? "")} statuses={statuses} onChange={(v) => cfSet(v)} /></td>;
          default:
            return (
              <td key={col.id} className="px-3 py-2 text-center">
                <input type="checkbox" checked={Boolean(cfVal2)}
                  onChange={(e) => cfSet(e.target.checked)}
                  className="w-4 h-4 accent-blue-500 cursor-pointer" />
              </td>
            );
        }
      })}
      <td className="px-3 py-2">
        <div className="flex gap-1">
          <button onClick={save} disabled={!form.name.trim()} className="px-2 py-1 text-xs bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-40">저장</button>
          <button onClick={onCancel} className="px-2 py-1 text-xs text-gray-400 hover:text-gray-600">취소</button>
        </div>
      </td>
    </tr>
  );
}

function AddTriggerRow({ onAdd, colSpan }: { onAdd: () => void; colSpan: number }) {
  return (
    <tr className="border-t border-[#e9e9e7] dark:border-[#2f2f2f]">
      <td colSpan={colSpan} className="px-3 py-2">
        <button onClick={onAdd} className="flex items-center gap-1.5 text-sm text-[#9b9a97] dark:text-[#6b6b6b] hover:text-[#37352f] dark:hover:text-[#e6e6e4] transition-colors">
          <Plus size={14} /> 새 고객 추가
        </button>
      </td>
    </tr>
  );
}

// ─── Move modal ───────────────────────────────────────────────────────────────

// 페이지 ID의 -month-YYYY-MM / -etc-YYYY 접미사를 떼어 CRM 네임스페이스 접두사를 뽑아냄
// (예: "fluento-crm-month-2026-08" → "fluento-crm"). 이걸로 이동 목록을 같은 네임스페이스의
// 년도/월 페이지로만 한정해서, 플루엔토 고객이 스탯포디그리 월로(혹은 그 반대로) 이동되지 않게 함.
function deriveCrmIdPrefix(pageId: string | null): string {
  const m = pageId?.match(/^(.+)-(?:month|etc)-\d{4}(?:-\d{2})?$/);
  return m ? m[1] : "crm";
}

// customColumns/customerStatuses는 워크스페이스 전체에서 하나로 공유되는 배열이라, 여기서
// 브랜드별 아이템인지를 "ID 접두사"로만 구분한다(스키마 변경 없이 페이지 ID와 동일한 방식).
// 기본(crm) 스코프는 과거에 접두사 없이 만들어진 기존 항목을 전부 그대로 포함해 데이터가
// 사라지지 않게 하고, 새 브랜드(fluento-crm 등) 스코프는 자기 접두사가 붙은 항목만 포함한다.
function isOwnScopeId(idPrefix: string, id: string): boolean {
  if (idPrefix === "crm") return !id.startsWith("fluento-crm-");
  return id.startsWith(`${idPrefix}-`);
}

// 새 커스텀 컬럼/상태를 만들 때 붙일 브랜드 스코프 ID
function newScopedId(idPrefix: string): string {
  return idPrefix === "crm" ? uuidv4() : `${idPrefix}-${uuidv4()}`;
}

function MoveModal({ currentMonthPageId, onMove, onClose }: { currentMonthPageId: string | null; onMove: (targetMonthPageId: string | null) => void; onClose: () => void }) {
  const pages = useWorkspaceStore((s) => s.pages);
  const [selected, setSelected] = useState<string | null>(null);
  const idPrefix = deriveCrmIdPrefix(currentMonthPageId);
  const yearIdPrefix = `${idPrefix}-year-`;
  const yearPages = Object.values(pages).filter((p) => p.id.startsWith(yearIdPrefix) && /^(\d{4})년/.test(p.title)).sort((a, b) => {
    const ay = parseInt(a.title.match(/^(\d{4})/)?.[1] ?? "0");
    const by = parseInt(b.title.match(/^(\d{4})/)?.[1] ?? "0");
    return by - ay;
  });
  const getMonths = (yearPageId: string) => {
    const children = (pages[yearPageId]?.children ?? []).map((id) => pages[id]).filter(Boolean);
    const months = children
      .filter((p) => /^\d{1,2}월$/.test(p.title))
      .sort((a, b) => parseInt(a.title) - parseInt(b.title));
    // "기타"(특정 월에 속하지 않는 고객 모음)도 이동 대상 목록 맨 뒤에 포함
    const etc = children.filter((p) => p.title === "기타");
    return [...months, ...etc];
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-xs mx-4 bg-white dark:bg-[#252525] rounded-2xl border border-[#e9e9e7] dark:border-[#3f3f3f] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e9e9e7] dark:border-[#2f2f2f]">
          <h3 className="text-sm font-semibold text-[#37352f] dark:text-[#e6e6e4]">다른 달로 이동</h3>
          <button onClick={onClose} className="text-[#9b9a97] hover:text-[#37352f] dark:hover:text-[#e6e6e4]"><X size={16} /></button>
        </div>
        <div className="max-h-72 overflow-y-auto py-2">
          {yearPages.length === 0 && <p className="px-5 py-4 text-sm text-[#9b9a97]">이동할 수 있는 달이 없습니다.</p>}
          {yearPages.map((yearPage) => {
            const months = getMonths(yearPage.id);
            if (months.length === 0) return null;
            return (
              <div key={yearPage.id}>
                <p className="px-4 pt-2 pb-1 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{yearPage.title.replace("고객관리양식", "").trim()}</p>
                {months.map((mp) => {
                  const isCurrent = mp.id === currentMonthPageId;
                  const isSelected = selected === mp.id;
                  return (
                    <button key={mp.id} disabled={isCurrent} onClick={() => setSelected(mp.id)}
                      className={`w-full flex items-center justify-between px-4 py-2 text-sm transition-colors ${isCurrent ? "text-gray-300 dark:text-gray-600 cursor-not-allowed" : isSelected ? "bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400" : "text-[#37352f] dark:text-[#e6e6e4] hover:bg-gray-50 dark:hover:bg-[#2f2f2f]"}`}>
                      <span>{mp.title}</span>
                      {isCurrent && <span className="text-[10px] text-gray-400">현재</span>}
                      {isSelected && !isCurrent && <Check size={14} className="text-blue-500" />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div className="px-5 py-3 border-t border-[#e9e9e7] dark:border-[#2f2f2f] flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 text-sm rounded-lg border border-[#e9e9e7] dark:border-[#3f3f3f] text-[#9b9a97] hover:bg-[#f7f6f3] dark:hover:bg-[#3f3f3f] transition-colors">취소</button>
          <button disabled={!selected} onClick={() => { if (selected) { onMove(selected); onClose(); } }}
            className="flex-1 py-2 text-sm rounded-lg bg-blue-500 text-white font-semibold hover:bg-blue-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">이동</button>
        </div>
      </div>
    </div>
  );
}

// ─── Data row ─────────────────────────────────────────────────────────────────

const DataRow = memo(function DataRow({ customer, statuses, allCols, onUpdate, onDelete, onMove, draggable, onDragStart, onDragOver, onDrop, compact, assignees, tags }: {
  customer: Customer;
  statuses: StatusOption[];
  allCols: AnyCol[];
  onUpdate: (id: string, updates: Partial<Omit<Customer, "id" | "created_at">>) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, targetMonthPageId: string | null) => void;
  draggable?: boolean;
  onDragStart?: (id: string) => void;
  onDragOver?: (e: React.DragEvent, id: string) => void;
  onDrop?: () => void;
  compact?: boolean;
  assignees: string[];
  tags: CrmTag[];
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  function handleDeleteClick() {
    if (confirmDelete) { onDelete(customer.id); }
    else { setConfirmDelete(true); setTimeout(() => setConfirmDelete(false), 3000); }
  }

  return (
    <tr
      draggable={draggable}
      onDragStart={() => onDragStart?.(customer.id)}
      onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); onDragOver?.(e, customer.id); }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={() => { setIsDragOver(false); onDrop?.(); }}
      className={`border-t border-[#e9e9e7] dark:border-[#2f2f2f] hover:bg-gray-50 dark:hover:bg-[#1f1f1f] group transition-colors ${isDragOver ? "border-t-2 border-t-blue-400" : ""}`}
    >
      {allCols.map((col) => {
        const cellCls = compact ? "px-1.5 py-0.5" : "px-3 py-2";

        // ── Unified cell rendering based on effectiveType ──────────────────
        // For builtin cols: value comes from customer[field], route col keeps TagsCell
        // For custom cols: value comes from customer.custom_fields[id]

        // Special case: _route uses a dedicated dropdown (not overridable)
        if (col.id === "_route") return (
          <td key={col.id} className={`${cellCls} min-w-[80px]`}>
            <TagsCell value={customer.route} onChange={(v) => onUpdate(customer.id, { route: v })} tags={tags} />
          </td>
        );

        // Get raw string/number value from the right source
        const getRaw = (): string => {
          if (col.kind === "builtin" && col.field) {
            const v = customer[col.field];
            return v === null || v === undefined ? "" : String(v);
          }
          const v = customer.custom_fields?.[col.id] ?? null;
          return v === null ? "" : String(v);
        };

        const setVal = (v: string | number | boolean | null) => {
          if (col.kind === "builtin" && col.field) {
            onUpdate(customer.id, { [col.field]: v } as Partial<Omit<Customer, "id" | "created_at">>);
          } else {
            const cfv: boolean | string | null =
              typeof v === "number" ? String(v) : v;
            const updates: Partial<Omit<Customer, "id" | "created_at">> = {
              custom_fields: { ...customer.custom_fields, [col.id]: cfv },
            };
            // 커스텀 열이 실제 "담당자" 열로 쓰이는 경우 기본 assignee 필드도 같이 맞춰둔다.
            // 그래야 대시보드·현금영수증처럼 커스텀 열 구조를 모르고 c.assignee만 보는
            // 화면도 틀린 값("김은호" 등 예전 기본값)을 보지 않는다.
            if (col.effectiveType === "assignee" && typeof cfv === "string") {
              updates.assignee = cfv;
            }
            onUpdate(customer.id, updates);
          }
        };

        const rawStr = getRaw();

        switch (col.effectiveType) {
          case "number":
            return (
              <td key={col.id} className={`${cellCls} min-w-[90px]`}>
                <NumberCell
                  value={rawStr !== "" && rawStr !== null ? Number(rawStr) : null}
                  onChange={(v) => setVal(v)}
                  placeholder="0"
                />
              </td>
            );
          case "date":
            return (
              <td key={col.id} className={`${cellCls} min-w-[130px]`}>
                <input type="date" value={rawStr} onChange={(e) => setVal(e.target.value)}
                  className="w-full bg-transparent outline-none text-sm cursor-pointer dark:text-[#e6e6e4] dark:color-scheme-dark" />
              </td>
            );
          case "assignee":
            return (
              <td key={col.id} className={`${cellCls} min-w-[90px]`}>
                <AssigneeCell value={rawStr} onChange={(v) => setVal(v)} assignees={assignees} />
              </td>
            );
          case "status":
            return (
              <td key={col.id} className={`${cellCls} min-w-[120px]`}>
                <StatusCell value={rawStr} statuses={statuses} onChange={(v) => setVal(v)} />
              </td>
            );
          case "checkbox":
            return (
              <td key={col.id} className={`${cellCls} text-center`}>
                <BoolCell value={rawStr === "true" || rawStr === "1"} onChange={(v) => setVal(v)} />
              </td>
            );
          default: // "text"
            return (
              <td key={col.id} className={`${cellCls} min-w-[100px]`}>
                <TextCell value={rawStr} onChange={(v) => setVal(v)} placeholder="텍스트" />
              </td>
            );
        }
      })}
      {/* Action cell */}
      <td className={`${compact ? "px-1.5 py-0.5" : "px-3 py-2"} min-w-[80px]`}>
        <div className="flex items-center gap-1">
          <span title="드래그하여 순서 변경" className="cursor-grab active:cursor-grabbing text-[#c7c7c7] dark:text-[#555] hover:text-[#9b9a97] dark:hover:text-[#9b9a97] opacity-0 group-hover:opacity-100 transition-opacity">
            <GripVertical size={14} />
          </span>
          <button onClick={() => setShowMoveModal(true)} title="다른 달로 이동"
            className="flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-[#6b6b6b] dark:text-[#9b9a97] bg-[#f0efed] dark:bg-[#2f2f2f] hover:text-blue-600 hover:bg-blue-100 dark:hover:bg-blue-950/40 transition-all">
            <ArrowRightLeft size={14} />
            <span>이동</span>
          </button>
          <button onClick={handleDeleteClick} title={confirmDelete ? "한 번 더 클릭하면 삭제됩니다" : "삭제"}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-all ${confirmDelete ? "bg-red-500 text-white animate-pulse" : "text-[#6b6b6b] dark:text-[#9b9a97] bg-[#f0efed] dark:bg-[#2f2f2f] hover:text-red-600 hover:bg-red-100 dark:hover:bg-red-950/40"}`}>
            <Trash2 size={14} />
            <span>{confirmDelete ? "삭제?" : "삭제"}</span>
          </button>
        </div>
        {showMoveModal && <MoveModal currentMonthPageId={customer.monthPageId} onMove={(target) => onMove(customer.id, target)} onClose={() => setShowMoveModal(false)} />}
      </td>
    </tr>
  );
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatWon(n: number): string {
  return `₩${Math.round(n).toLocaleString()}`;
}

// 월 이동 시 담당자 필터를 유지하기 위한 세션 내 기억값.
// URL 쿼리(?owner=)가 "진짜" 상태이고(새로고침 시 이걸로 복원), 다른 월로 넘어가서
// URL에 owner가 안 실려 있을 때만 이 값으로 보충해 다시 URL에 반영한다.
let rememberedOwnerFilter: string | null = null;

// ─── Main CRMPage ─────────────────────────────────────────────────────────────

export default function CRMPage({
  monthPageId = null,
  embedded = false,
}: {
  monthPageId?: string | null;
  embedded?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // 담당자 필터 버튼 목록 — crmAssignees(담당자 옵션 편집)가 단일 소스.
  const crmAssignees = useWorkspaceStore((s) => s.crmAssignees);

  // ─── 담당자 필터 (URL ?owner=) ─────────────────────────────────────────────
  const rawOwnerParam = searchParams.get("owner");
  const activeOwner = rawOwnerParam && crmAssignees.includes(rawOwnerParam) ? rawOwnerParam : null;

  // 다른 월로 이동해 URL에 owner가 안 실려 있으면, 이전에 선택해 둔 담당자를 이어서 적용한다.
  const restoredPathnameRef = useRef<string | null>(null);
  useEffect(() => {
    if (restoredPathnameRef.current === pathname) return;
    restoredPathnameRef.current = pathname;
    if (activeOwner) {
      rememberedOwnerFilter = activeOwner;
    } else if (rememberedOwnerFilter) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("owner", rememberedOwnerFilter);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const toggleOwnerFilter = useCallback((name: string) => {
    const next = activeOwner === name ? null : name;
    rememberedOwnerFilter = next;
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set("owner", next); else params.delete("owner");
    router.replace(`${pathname}${params.toString() ? `?${params.toString()}` : ""}`, { scroll: false });
  }, [activeOwner, pathname, router, searchParams]);

  // monthPageId가 "crm-month-YYYY-MM" 형식이면 현금영수증 링크 생성
  const cashReceiptsHref = useMemo(() => {
    if (!monthPageId) return null;
    const m = monthPageId.match(/^crm-month-(\d{4})-(\d{2})$/);
    if (!m) return null;
    return `/accounting/cash-receipts?month=${m[1]}-${m[2]}`;
  }, [monthPageId]);

  // 이 페이지가 속한 CRM 네임스페이스(스탯포디그리="crm", 플루엔토="fluento-crm" 등).
  // 커스텀 컬럼/상태는 워크스페이스 전체에서 하나의 배열로 공유되므로, 화면에는 이
  // idPrefix에 해당하는 항목만 걸러서 보여준다 → 다른 브랜드의 컬럼/상태가 섞여 보이지 않음.
  const idPrefix = deriveCrmIdPrefix(monthPageId);

  const {
    customers, customerStatuses: allCustomerStatuses, customColumns: allCustomColumns,
    createCustomer, updateCustomer, deleteCustomer, restoreCustomer, reorderCustomers,
    upsertCustomColumn, deleteCustomColumn, reorderCustomColumns,
    crmColOrder, crmColLabels, crmHiddenCols, crmColTypes,
    setCrmColOrder, setCrmColLabel, setCrmHiddenCols, setCrmColType,
    crmTags, setCrmAssignees, setCrmTags,
  } = useWorkspaceStore(
    useShallow((s) => ({
      customers: s.customers,
      customerStatuses: s.customerStatuses,
      customColumns: s.customColumns,
      createCustomer: s.createCustomer,
      updateCustomer: s.updateCustomer,
      deleteCustomer: s.deleteCustomer,
      restoreCustomer: s.restoreCustomer,
      reorderCustomers: s.reorderCustomers,
      upsertCustomColumn: s.upsertCustomColumn,
      deleteCustomColumn: s.deleteCustomColumn,
      reorderCustomColumns: s.reorderCustomColumns,
      crmColOrder: s.crmColOrder,
      crmColLabels: s.crmColLabels,
      crmHiddenCols: s.crmHiddenCols,
      crmColTypes: s.crmColTypes,
      setCrmColOrder: s.setCrmColOrder,
      setCrmColLabel: s.setCrmColLabel,
      setCrmHiddenCols: s.setCrmHiddenCols,
      setCrmColType: s.setCrmColType,
      crmTags: s.crmTags,
      setCrmAssignees: s.setCrmAssignees,
      setCrmTags: s.setCrmTags,
    }))
  );

  const customerStatuses = useMemo(
    () => allCustomerStatuses.filter((s) => isOwnScopeId(idPrefix, s.id)),
    [allCustomerStatuses, idPrefix]
  );
  const customColumns = useMemo(
    () => allCustomColumns.filter((c) => isOwnScopeId(idPrefix, c.id)),
    [allCustomColumns, idPrefix]
  );

  const [showStatusEditor, setShowStatusEditor] = useState(false);
  const [showAssigneeEditor, setShowAssigneeEditor] = useState(false);
  const [showTagsEditor, setShowTagsEditor] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  // 컴팩트 모드는 페이지에 들어올 때마다 항상 ON으로 시작 (저장하지 않는 일회성 토글)
  const [compact, setCompact] = useState(true);
  const [colWidths, setColWidths] = useState<Record<string, number>>({});

  // ─── Column resize ────────────────────────────────────────────────────────
  const resizingCol = useRef<string | null>(null);
  const resizeStartX = useRef(0);
  const resizeStartW = useRef(0);

  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (!resizingCol.current) return;
      const delta = e.clientX - resizeStartX.current;
      const newW = Math.max(40, resizeStartW.current + delta);
      setColWidths((prev) => ({ ...prev, [resizingCol.current!]: newW }));
    }
    function onMouseUp() { resizingCol.current = null; document.body.style.cursor = ""; document.body.style.userSelect = ""; }
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => { document.removeEventListener("mousemove", onMouseMove); document.removeEventListener("mouseup", onMouseUp); };
  }, []);

  // ─── Row drag-and-drop ────────────────────────────────────────────────────
  const dragRowId = useRef<string | null>(null);
  const dragOverRowId = useRef<string | null>(null);

  const handleRowDragStart = useCallback((id: string) => {
    dragRowId.current = id;
  }, []);

  const handleRowDragOver = useCallback((e: React.DragEvent, id: string) => {
    e.preventDefault();
    dragOverRowId.current = id;
  }, []);

  const handleRowDrop = useCallback((pageId: string | null) => {
    const fromId = dragRowId.current;
    const toId = dragOverRowId.current;
    if (!fromId || !toId || fromId === toId) return;
    dragRowId.current = null;
    dragOverRowId.current = null;

    const scopedIds = customers
      .filter((c) => c.monthPageId === pageId)
      .map((c) => c.id);
    const fromIdx = scopedIds.indexOf(fromId);
    const toIdx = scopedIds.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const reordered = [...scopedIds];
    reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, fromId);
    reorderCustomers(reordered);
  }, [customers, reorderCustomers]);

  // ─── Undo stack ───────────────────────────────────────────────────────────
  type UndoSnapshot = {
    customers: Customer[];
    columns: CustomColumnDef[];
    colOrder: string[] | null;
    colLabels: Record<string, string>;
    hiddenCols: string[];
  };
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const lastUndoPushRef = useRef<number>(0);
  const monthScopedRef = useRef<Customer[]>([]);

  const pushUndoSnapshot = useCallback((force = false) => {
    const now = Date.now();
    // 800ms 내 연속 변경은 같은 undo 단계로 묶음 (force=true이면 항상 찍음)
    if (!force && now - lastUndoPushRef.current < 800) return;
    lastUndoPushRef.current = now;
    const { customColumns: cols, crmColOrder: colOrder, crmColLabels: colLabels, crmHiddenCols: hiddenCols } = useWorkspaceStore.getState();
    setUndoStack((prev) => [...prev.slice(-19), {
      customers: [...monthScopedRef.current],
      columns: cols.map((c) => ({ ...c })),
      colOrder: colOrder ? [...colOrder] : null,
      colLabels: { ...colLabels },
      hiddenCols: [...hiddenCols],
    }]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const snapshot = prev[prev.length - 1];
      const current = monthScopedRef.current;
      const snapshotIds = new Set(snapshot.customers.map((c) => c.id));
      // 고객 복원
      snapshot.customers.forEach((c) => restoreCustomer(c));
      current.forEach((c) => { if (!snapshotIds.has(c.id)) deleteCustomer(c.id); });
      // 컬럼 복원
      const { customColumns: curCols, upsertCustomColumn: upsertCol, deleteCustomColumn: delCol } = useWorkspaceStore.getState();
      const snapColIds = new Set(snapshot.columns.map((c) => c.id));
      snapshot.columns.forEach((c) => upsertCol(c));
      curCols.forEach((c) => { if (!snapColIds.has(c.id)) delCol(c.id); });
      // 컬럼 순서/라벨/숨김 복원 (setState로 한 번에 덮어씀)
      useWorkspaceStore.setState({
        crmColOrder: snapshot.colOrder,
        crmColLabels: { ...snapshot.colLabels },
        crmHiddenCols: [...snapshot.hiddenCols],
      });
      return prev.slice(0, -1);
    });
  }, [restoreCustomer, deleteCustomer]);

  // Ctrl+Z 단축키
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleUndo]);


  const handleUpdate = useCallback((id: string, updates: Partial<Omit<Customer, "id" | "created_at">>) => {
    pushUndoSnapshot();
    updateCustomer(id, updates);
  }, [updateCustomer, pushUndoSnapshot]);

  // 안정적인 참조를 DataRow(React.memo)에 넘기기 위한 콜백들 —
  // 매 렌더마다 새 클로저를 만들면 memo가 무력화되므로 id를 인자로 받는 형태로 고정
  const handleDeleteCustomer = useCallback((id: string) => {
    pushUndoSnapshot(true);
    deleteCustomer(id);
  }, [deleteCustomer, pushUndoSnapshot]);

  const handleMoveCustomer = useCallback((id: string, targetMonthPageId: string | null) => {
    handleUpdate(id, { monthPageId: targetMonthPageId });
  }, [handleUpdate]);

  const handleDropOnCurrentMonth = useCallback(() => {
    handleRowDrop(monthPageId);
  }, [handleRowDrop, monthPageId]);

  // ─── Filters & sort ───────────────────────────────────────────────────────
  const [activeFilters, setActiveFilters] = useState<Record<string, ColFilter>>({});
  const [sortConfig, setSortConfig] = useState<{ field: string; dir: "asc" | "desc" } | null>(null);

  // ─── Unified column order ─────────────────────────────────────────────────
  const sortedCustomCols = useMemo(() => [...customColumns].sort((a, b) => a.order - b.order), [customColumns]);

  // Compute the merged ordered + filtered column list
  const allCols: AnyCol[] = useMemo(() => {
    const hiddenSet = new Set(crmHiddenCols);

    // Build the base order: stored order or default
    let order: string[];
    if (crmColOrder) {
      // Merge in any new custom cols not yet in the stored order
      const inOrder = new Set(crmColOrder);
      const newCustomIds = sortedCustomCols.filter((c) => !inOrder.has(c.id)).map((c) => c.id);
      if (newCustomIds.length > 0) {
        const merged = [...crmColOrder];
        // Insert before _submit_date if present, else at end
        const insertAt = merged.indexOf("_submit_date");
        merged.splice(insertAt === -1 ? merged.length : insertAt, 0, ...newCustomIds);
        order = merged;
        // Persist the merged order (deferred to avoid render loop)
        setTimeout(() => setCrmColOrder(merged), 0);
      } else {
        order = crmColOrder;
      }
    } else {
      order = [
        ...DEFAULT_COL_ORDER.slice(0, 7), // _name → _balance
        ...sortedCustomCols.map((c) => c.id),
        ...DEFAULT_COL_ORDER.slice(7), // _submit_date → _memo
      ];
    }

    // Remove hidden cols (keep _name always)
    const customById = Object.fromEntries(sortedCustomCols.map((c) => [c.id, c]));

    return order
      .filter((id) => id === "_name" || !hiddenSet.has(id))
      .map((id): AnyCol | null => {
        if (BUILTIN_BY_ID[id]) {
          const spec = BUILTIN_BY_ID[id];
          return {
            id,
            label: crmColLabels[id] ?? spec.defaultLabel,
            kind: "builtin",
            field: spec.field,
            deletable: spec.deletable,
            effectiveType: crmColTypes[id] ?? BUILTIN_DEFAULT_TYPE[id] ?? "text",
          };
        }
        const col = customById[id];
        if (!col) return null;
        return {
          id,
          label: crmColLabels[id] ?? col.label,
          kind: "checkbox",
          colDef: col,
          deletable: true,
          effectiveType: crmColTypes[id] ?? col.type ?? "checkbox",
        };
      })
      .filter((c): c is AnyCol => c !== null);
  }, [crmColOrder, crmColLabels, crmHiddenCols, crmColTypes, sortedCustomCols, setCrmColOrder]);

  // Move a column left or right in the unified order
  const moveCol = useCallback((colId: string, direction: "left" | "right") => {
    pushUndoSnapshot(true);
    const ids = allCols.map((c) => c.id);
    const idx = ids.indexOf(colId);
    if (idx === -1) return;
    const newIdx = direction === "left" ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= ids.length) return;
    const newIds = [...ids];
    [newIds[idx], newIds[newIdx]] = [newIds[newIdx], newIds[idx]];
    setCrmColOrder(newIds);
    const customOrder = newIds.filter((id) => !BUILTIN_BY_ID[id]);
    reorderCustomColumns(customOrder);
  }, [allCols, setCrmColOrder, reorderCustomColumns, pushUndoSnapshot]);

  // Edit a column's name and/or type (works for both builtin and custom)
  const editColProp = useCallback((colId: string, label: string, type?: CustomColumnType) => {
    pushUndoSnapshot(true);
    setCrmColLabel(colId, label);
    if (type) {
      // Always store in crmColTypes (covers both builtin and custom cols)
      setCrmColType(colId, type);
      // For custom cols, also update the colDef so it syncs to Supabase table_columns
      const col = sortedCustomCols.find((c) => c.id === colId);
      if (col) upsertCustomColumn({ ...col, label, type });
    } else {
      const col = sortedCustomCols.find((c) => c.id === colId);
      if (col) upsertCustomColumn({ ...col, label });
    }
  }, [setCrmColLabel, setCrmColType, sortedCustomCols, upsertCustomColumn, pushUndoSnapshot]);

  // Delete / hide a column
  const deleteCol = useCallback((col: AnyCol) => {
    pushUndoSnapshot(true);
    if (col.kind === "builtin") {
      setCrmHiddenCols([...crmHiddenCols, col.id]);
      if (crmColOrder) setCrmColOrder(crmColOrder.filter((id) => id !== col.id));
    } else {
      deleteCustomColumn(col.id);
      if (crmColOrder) setCrmColOrder(crmColOrder.filter((id) => id !== col.id));
    }
  }, [crmHiddenCols, crmColOrder, setCrmHiddenCols, setCrmColOrder, deleteCustomColumn, pushUndoSnapshot]);

  // Insert a new custom column to the left or right of a given column
  const insertCol = useCallback((atColId: string, side: "left" | "right") => {
    pushUndoSnapshot(true);
    const newId = newScopedId(idPrefix);
    const currentOrder = crmColOrder ?? [
      ...DEFAULT_COL_ORDER.slice(0, 7),
      ...sortedCustomCols.map((c) => c.id),
      ...DEFAULT_COL_ORDER.slice(7),
    ];
    const atIdx = currentOrder.indexOf(atColId);
    const newOrder = [...currentOrder];
    newOrder.splice(atIdx === -1 ? newOrder.length : (side === "left" ? atIdx : atIdx + 1), 0, newId);
    upsertCustomColumn({ id: newId, label: "새 열", type: "checkbox", order: sortedCustomCols.length });
    setCrmColOrder(newOrder);
  }, [crmColOrder, sortedCustomCols, upsertCustomColumn, setCrmColOrder, pushUndoSnapshot, idPrefix]);

  // Add a new custom column (inserted at the end before _submit_date)
  const addColumn = useCallback(() => {
    pushUndoSnapshot(true);
    const newId = newScopedId(idPrefix);
    const currentOrder = crmColOrder ?? [
      ...DEFAULT_COL_ORDER.slice(0, 7),
      ...sortedCustomCols.map((c) => c.id),
      ...DEFAULT_COL_ORDER.slice(7),
    ];
    const insertAt = currentOrder.indexOf("_submit_date");
    const newOrder = [...currentOrder];
    newOrder.splice(insertAt === -1 ? newOrder.length : insertAt, 0, newId);
    upsertCustomColumn({ id: newId, label: "새 열", type: "checkbox", order: sortedCustomCols.length });
    setCrmColOrder(newOrder);
  }, [crmColOrder, sortedCustomCols, upsertCustomColumn, setCrmColOrder, pushUndoSnapshot, idPrefix]);

  // ─── Customers visible in this month scope ────────────────────────────────
  const monthScoped = useMemo(
    () => (monthPageId ? customers.filter((c) => c.monthPageId === monthPageId) : customers),
    [customers, monthPageId]
  );
  // undo 스냅샷 캡처용 ref 동기화 (매 렌더마다 최신값 유지)
  monthScopedRef.current = monthScoped;

  // 담당자 목록: crmAssignees + 실제 데이터
  const distinctAssignees = useMemo(
    () => Array.from(new Set([...crmAssignees, ...monthScoped.map((c) => c.assignee).filter(Boolean)])),
    [monthScoped, crmAssignees],
  );

  // 열 ID → 고객 값 추출 헬퍼
  const getColVal = useCallback((c: Customer, colId: string): string => {
    const spec = BUILTIN_BY_ID[colId];
    const v = spec ? c[spec.field] : c.custom_fields?.[colId];
    return v === null || v === undefined ? "" : String(v);
  }, []);

  // 실제 "담당자" 열의 id — 기본 제공 _assignee 열이 숨겨지고 커스텀 "담당자" 열(type: assignee)로
  // 대체된 워크스페이스도 있어서, c.assignee를 직접 보지 않고 현재 활성화된 담당자 유형 열을 찾는다.
  const assigneeColId = useMemo(
    () => allCols.find((c) => c.effectiveType === "assignee")?.id ?? "_assignee",
    [allCols]
  );

  // 담당자 필터 버튼에 표시할 "해당 월 인원 수" — 필터와 무관하게 해당 월 전체 기준
  const ownerFilterCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const name of crmAssignees) counts[name] = 0;
    for (const c of monthScoped) {
      const owner = normalizeOwnerName(getColVal(c, assigneeColId));
      if (owner && counts[owner] !== undefined) counts[owner]++;
    }
    return counts;
  }, [monthScoped, getColVal, assigneeColId]);

  const visibleCustomers = useMemo(() => {
    let result = monthScoped;
    if (activeOwner) {
      result = result.filter((c) => normalizeOwnerName(getColVal(c, assigneeColId)) === activeOwner);
    }
    for (const [colId, filt] of Object.entries(activeFilters) as [string, ColFilter][]) {
      if (filt.kind === "multiselect") {
        if (filt.selected.length > 0)
          result = result.filter((c) => filt.selected.includes(getColVal(c, colId)));
      } else if (filt.kind === "checkbox") {
        if (filt.value !== null)
          result = result.filter((c) => {
            const v = !!c.custom_fields?.[colId];
            return filt.value === "checked" ? v : !v;
          });
      } else if (filt.kind === "text") {
        if (filt.value.trim())
          result = result.filter((c) =>
            getColVal(c, colId).toLowerCase().includes(filt.value.toLowerCase())
          );
      }
    }

    if (sortConfig) {
      const { field, dir } = sortConfig;
      const spec = BUILTIN_BY_ID[field];
      // 커스텀 열은 체크박스뿐 아니라 텍스트·숫자·담당자 유형도 있으므로 유형을 보고 비교한다
      const colType = allCols.find((c) => c.id === field)?.effectiveType;
      const mul = dir === "asc" ? 1 : -1;

      const rawOf = (c: Customer): boolean | string | number | null => {
        if (spec) return (c[spec.field] as boolean | string | number | null) ?? null;
        return c.custom_fields?.[field] ?? null;
      };
      // 빈 값은 null로 정규화해서 오름/내림 어느 쪽이든 항상 아래로 보낸다
      const norm = (v: boolean | string | number | null): string | number | null => {
        if (typeof v === "boolean") return v ? 1 : 0;
        if (v === null || v === undefined) return null;
        if (typeof v === "number") return v;
        const t = v.trim();
        if (t === "") return null;
        if (colType === "number") {
          const n = Number(t.replace(/,/g, ""));
          if (!Number.isNaN(n)) return n;
        }
        return t;
      };

      result = [...result].sort((a, b) => {
        const av = norm(rawOf(a));
        const bv = norm(rawOf(b));
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * mul;
        return String(av).localeCompare(String(bv), "ko", { numeric: true }) * mul;
      });
    }

    return result;
  }, [monthScoped, activeOwner, assigneeColId, activeFilters, sortConfig, getColVal, allCols]);

  const { totalRevenue, settlementTotal, balanceTotal } = useMemo(() => {
    let totalRevenue = 0, settlementTotal = 0, balanceTotal = 0;
    for (const c of visibleCustomers) {
      totalRevenue += c.total_amount ?? 0;
      settlementTotal += c.settlement_amount ?? 0;
      balanceTotal += c.balance ?? 0;
    }
    return { totalRevenue, settlementTotal, balanceTotal };
  }, [visibleCustomers]);

  // colSpan: all visible cols + action column
  const totalColSpan = allCols.length + 1;

  const handleCreateCustomer = (data: Omit<Customer, "id" | "created_at" | "updated_at">) => {
    pushUndoSnapshot(true);
    createCustomer({ ...data, monthPageId: monthPageId ?? null });
    setShowAddForm(false);
  };

  // ─── Filter helpers ───────────────────────────────────────────────────────
  const hasActiveFilter = Object.keys(activeFilters).length > 0;

  // 열 ID로 초기 ColFilter 생성
  const buildInitFilter = useCallback((colId: string): ColFilter => {
    const col = allCols.find((c) => c.id === colId);
    const effectiveType = col?.effectiveType ?? "text";

    if (colId === "_assignee") {
      return { kind: "multiselect", selected: [...distinctAssignees] };
    }
    if (colId === "_route") {
      return { kind: "multiselect", selected: Array.from(new Set(monthScoped.map((c) => c.route))) };
    }
    if (colId === "_status") {
      return { kind: "multiselect", selected: Array.from(new Set(monthScoped.map((c) => c.status).filter((v): v is string => !!v))) };
    }
    if (effectiveType === "checkbox") return { kind: "checkbox", value: null };
    if (effectiveType === "assignee" || effectiveType === "status") {
      const rawVals = monthScoped.map((c) => getColVal(c, colId));
      const vals: string[] = Array.from(new Set(rawVals.filter((v) => !!v)));
      return { kind: "multiselect", selected: vals };
    }
    return { kind: "text", value: "" };
  }, [allCols, distinctAssignees, monthScoped, getColVal]);

  // 열 ID로 FilterChip에 넘길 values 배열 생성
  const buildFilterValues = useCallback((colId: string): { key: string; display: React.ReactNode }[] => {
    if (colId === "_assignee") {
      return distinctAssignees.map((a) => ({
        key: a,
        display: <span className="flex items-center gap-1.5"><AssigneeAvatar name={a} assignees={crmAssignees} size={14} />{a}</span>,
      }));
    }
    if (colId === "_route") {
      const tagMap = Object.fromEntries(crmTags.map((t) => [t.label, t]));
      return Array.from(new Set<string>(monthScoped.map((c) => c.route))).map((r) => {
        const t = tagMap[r];
        return {
          key: r,
          display: t
            ? <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-medium" style={{ backgroundColor: t.bg, color: t.text }}>{t.label}</span>
            : <span className="text-xs text-gray-400">{r || "(없음)"}</span>,
        };
      });
    }
    if (colId === "_status") {
      const statusMap = Object.fromEntries(customerStatuses.map((s) => [s.label, s]));
      return Array.from(new Set<string>(monthScoped.map((c) => c.status).filter((v): v is string => !!v))).map((label) => {
        const s = statusMap[label];
        return {
          key: label,
          display: s
            ? <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: s.textColor }} />{label}</span>
            : <span className="text-xs">{label}</span>,
        };
      });
    }
    // custom assignee col
    const col = allCols.find((c) => c.id === colId);
    if (col?.effectiveType === "assignee") {
      const vals = Array.from(new Set<string>(monthScoped.map((c) => getColVal(c, colId)).filter((v): v is string => !!v)));
      return vals.map((v) => ({
        key: v,
        display: <span className="flex items-center gap-1.5"><AssigneeAvatar name={v} assignees={crmAssignees} size={14} />{v}</span>,
      }));
    }
    if (col?.effectiveType === "status") {
      const statusMap = Object.fromEntries(customerStatuses.map((s) => [s.label, s]));
      const vals = Array.from(new Set<string>(monthScoped.map((c) => getColVal(c, colId)).filter((v): v is string => !!v)));
      return vals.map((label) => {
        const s = statusMap[label];
        return {
          key: label,
          display: s
            ? <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: s.textColor }} />{label}</span>
            : <span className="text-xs">{label}</span>,
        };
      });
    }
    return [];
  }, [allCols, distinctAssignees, crmAssignees, crmTags, customerStatuses, monthScoped, getColVal]);

  const addFilter = (colId: string) => {
    if (activeFilters[colId]) return; // already active
    setActiveFilters((prev) => ({ ...prev, [colId]: buildInitFilter(colId) }));
  };

  const removeFilter = (colId: string) => {
    setActiveFilters((prev) => { const n = { ...prev }; delete n[colId]; return n; });
  };

  const updateFilter = (colId: string, f: ColFilter) => {
    setActiveFilters((prev) => ({ ...prev, [colId]: f }));
  };

  const header = (
    <div className={`border-b border-[#e9e9e7] dark:border-[#2f2f2f]`}>
      <div className={`flex items-center justify-between ${embedded ? "px-4 py-3" : "px-8 py-4"}`}>
        <div className="flex items-center gap-2 flex-wrap">
          {!embedded && <h1 className="text-xl font-bold text-[#37352f] dark:text-[#e6e6e4] mr-1">고객 관리</h1>}
          {activeOwner ? (
            <span className="text-sm text-[#9b9a97] dark:text-[#6b6b6b]">
              {activeOwner} · {visibleCustomers.length}명 / 전체 {monthScoped.length}명
            </span>
          ) : (
            <span className="text-sm text-[#9b9a97] dark:text-[#6b6b6b]">총 {visibleCustomers.length}명</span>
          )}
          {hasActiveFilter && <span className="text-blue-400 text-xs">(필터 적용 중)</span>}
          <button onClick={() => setCompact((v) => !v)} title="컴팩트 모드 토글"
            className={`flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${compact ? "border-blue-400 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400" : "border-[#e9e9e7] dark:border-[#3f3f3f] text-[#9b9a97] hover:text-[#37352f] dark:hover:text-[#e6e6e4] hover:bg-[#f7f6f3] dark:hover:bg-[#2f2f2f]"}`}>
            {compact ? "컴팩트 해제" : "컴팩트"}
          </button>
          <button onClick={() => setShowAddForm(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors">
            <Plus size={15} /> 고객 추가
          </button>
          {cashReceiptsHref && (
            <button onClick={() => router.push(cashReceiptsHref)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border border-[#e9e9e7] dark:border-[#3f3f3f] text-[#9b9a97] hover:text-[#37352f] dark:hover:text-[#e6e6e4] hover:bg-[#f7f6f3] dark:hover:bg-[#2f2f2f] transition-colors">
              <Receipt size={13} /> 현금영수증
            </button>
          )}
          <div className="flex items-center gap-1">
            {crmAssignees.map((name) => {
              const active = activeOwner === name;
              return (
                <button key={name} onClick={() => toggleOwnerFilter(name)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${active ? "border-blue-500 bg-blue-500 text-white hover:bg-blue-600" : "border-[#e9e9e7] dark:border-[#3f3f3f] text-[#9b9a97] hover:text-[#37352f] dark:hover:text-[#e6e6e4] hover:bg-[#f7f6f3] dark:hover:bg-[#2f2f2f]"}`}>
                  {name}
                  <span className={active ? "text-[10px] text-blue-100" : "text-[10px] text-[#b5b4b0] dark:text-[#5a5a5a]"}>{ownerFilterCounts[name] ?? 0}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {undoStack.length > 0 && (
            <button onClick={handleUndo} title={`실행 취소 (Ctrl+Z) — ${undoStack.length}단계 남음`}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-[#e9e9e7] dark:border-[#3f3f3f] text-[#9b9a97] hover:text-[#37352f] dark:hover:text-[#e6e6e4] hover:bg-[#f7f6f3] dark:hover:bg-[#2f2f2f] transition-colors">
              ↩ 되돌리기 <span className="font-semibold text-blue-400">{undoStack.length}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter bar — one chip per active filter */}
      {(hasActiveFilter) && (
        <div className={`flex items-center gap-1.5 flex-wrap ${embedded ? "px-4 pb-2" : "px-6 pb-3"}`}>
          {(Object.entries(activeFilters) as [string, ColFilter][]).map(([colId, filt]) => {
            const col = allCols.find((c) => c.id === colId);
            const colLabel = col?.label ?? colId;
            if (filt.kind === "multiselect") {
              return (
                <FilterChipMulti key={colId} colLabel={colLabel}
                  values={buildFilterValues(colId)}
                  filter={filt}
                  onChange={(f) => updateFilter(colId, f)}
                  onRemove={() => removeFilter(colId)} />
              );
            }
            if (filt.kind === "checkbox") {
              return (
                <FilterChipCheckbox key={colId} colLabel={colLabel}
                  filter={filt}
                  onChange={(f) => updateFilter(colId, f)}
                  onRemove={() => removeFilter(colId)} />
              );
            }
            return (
              <FilterChipText key={colId} colLabel={colLabel}
                filter={filt}
                onChange={(f) => updateFilter(colId, f)}
                onRemove={() => removeFilter(colId)} />
            );
          })}
          <button onClick={() => setActiveFilters({})}
            className="px-2 py-1 text-[10px] text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded transition-colors">
            전체 초기화
          </button>
        </div>
      )}
    </div>
  );

  const table = (
    <div className={embedded ? "overflow-x-auto" : "flex-1 overflow-auto px-2"}>
      <table className="w-full border-collapse text-[#37352f] dark:text-[#e6e6e4] text-sm">
        <thead className="sticky top-0 bg-[#f7f6f3] dark:bg-[#252525] z-10">
          <tr>
            {allCols.map((col, idx) => (
              <th key={col.id} style={colWidths[col.id] ? { width: colWidths[col.id], minWidth: colWidths[col.id] } : undefined}
                className={`${compact ? "px-1.5 py-0.5" : "px-3 py-2"} text-left text-xs font-semibold text-[#9b9a97] dark:text-[#6b6b6b] border-b border-[#e9e9e7] dark:border-[#2f2f2f] whitespace-nowrap relative group/th`}>
                <ColumnHeader
                  col={col}
                  allCols={allCols}
                  sortField={sortConfig?.field ?? null}
                  sortDir={sortConfig?.dir ?? null}
                  onSort={(id, d) => setSortConfig(d ? { field: id, dir: d } : null)}
                  activeFilter={activeFilters[col.id] ?? null}
                  onAddFilter={addFilter}
                  onRemoveFilter={removeFilter}
                  onMoveLeft={() => moveCol(col.id, "left")}
                  onMoveRight={() => moveCol(col.id, "right")}
                  onInsertLeft={() => insertCol(col.id, "left")}
                  onInsertRight={() => insertCol(col.id, "right")}
                  onEditProp={(label, type) => editColProp(col.id, label, type)}
                  onDelete={() => deleteCol(col)}
                  onEditStatus={() => setShowStatusEditor(true)}
                  onEditAssignee={() => setShowAssigneeEditor(true)}
                  onEditTags={() => setShowTagsEditor(true)}
                  isFirst={idx === 0}
                  isLast={idx === allCols.length - 1}
                />
                {/* Resize handle */}
                <div
                  onMouseDown={(e) => {
                    e.preventDefault();
                    resizingCol.current = col.id;
                    resizeStartX.current = e.clientX;
                    resizeStartW.current = colWidths[col.id] ?? (e.currentTarget.parentElement?.offsetWidth ?? 100);
                    document.body.style.cursor = "col-resize";
                    document.body.style.userSelect = "none";
                  }}
                  className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize opacity-0 group-hover/th:opacity-100 bg-blue-400/40 hover:bg-blue-500/60 transition-opacity"
                />
              </th>
            ))}
            {/* + add column */}
            <th className={`${compact ? "px-1.5 py-0.5" : "px-3 py-2"} text-left text-xs font-semibold text-[#9b9a97] dark:text-[#6b6b6b] border-b border-[#e9e9e7] dark:border-[#2f2f2f] whitespace-nowrap`}>
              <button onClick={addColumn} title="새 체크박스 열 추가"
                className="text-[#c4c3bf] hover:text-[#9b9a97] transition-colors">
                <Plus size={13} />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {visibleCustomers.map((c) => (
            <DataRow
              key={c.id}
              customer={c}
              statuses={customerStatuses}
              allCols={allCols}
              onUpdate={handleUpdate}
              onDelete={handleDeleteCustomer}
              onMove={handleMoveCustomer}
              draggable
              onDragStart={handleRowDragStart}
              onDragOver={handleRowDragOver}
              onDrop={handleDropOnCurrentMonth}
              compact={compact}
              assignees={crmAssignees}
              tags={crmTags}
            />
          ))}
          {showAddForm ? (
            <AddCustomerRow statuses={customerStatuses} allCols={allCols} onSave={handleCreateCustomer} onCancel={() => setShowAddForm(false)} assignees={crmAssignees} tags={crmTags} defaultAssignee={activeOwner ?? undefined} />
          ) : (
            <AddTriggerRow onAdd={() => setShowAddForm(true)} colSpan={totalColSpan} />
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-[#e9e9e7] dark:border-[#3f3f3f] bg-[#f7f6f3] dark:bg-[#232323] font-semibold sticky bottom-0">
            {allCols.map((col, idx) => {
              const fp = compact ? "px-1.5 py-0.5" : "px-3 py-2";
              if (idx === 0) return <td key={col.id} className={`${fp} text-xs text-[#9b9a97] dark:text-[#6b6b6b]`}>합계</td>;
              if (col.id === "_settlement") return <td key={col.id} className={`${fp} text-sm text-right`}>{formatWon(settlementTotal)}</td>;
              if (col.id === "_total") return <td key={col.id} className={`${fp} text-sm text-right`}>{formatWon(totalRevenue)}</td>;
              if (col.id === "_balance") return <td key={col.id} className={`${fp} text-sm text-right`}>{formatWon(balanceTotal)}</td>;
              return <td key={col.id} />;
            })}
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );

  return (
    <>
      {embedded ? (
        <div className="bg-white dark:bg-[#191919]">{header}{table}</div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-[#191919]">{header}{table}</div>
      )}
      {showStatusEditor && <StatusEditor onClose={() => setShowStatusEditor(false)} idPrefix={idPrefix} />}
      {showAssigneeEditor && <AssigneeEditor assignees={crmAssignees} onSave={setCrmAssignees} onClose={() => setShowAssigneeEditor(false)} />}
      {showTagsEditor && <TagsEditor tags={crmTags} onSave={setCrmTags} onClose={() => setShowTagsEditor(false)} />}
    </>
  );
}
