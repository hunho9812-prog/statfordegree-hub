"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Users,
  BookOpen,
  Sun,
  Moon,
  LogOut,
  UserCog,
  ClipboardList,
  BarChart2,
  Receipt,
  KeyRound,
  FolderOpen,
} from "lucide-react";
import { useWorkspaceStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";

const STAT_SHORTCUTS = [
  { href: "/accounting", label: "회계", icon: Receipt },
  { href: "/manual", label: "메뉴얼", icon: BookOpen },
  { href: "/crm", label: "고객관리", icon: Users },
  { href: "/statfordegree/keywords", label: "키워드 관리", icon: KeyRound },
  { href: "/statfordegree/content", label: "콘텐츠 관리", icon: FolderOpen },
];

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [statOpen, setStatOpen] = useState(true);

  const darkMode = useWorkspaceStore((s) => s.darkMode);
  const toggleDarkMode = useWorkspaceStore((s) => s.toggleDarkMode);
  const { user, profile, signOut } = useAuth();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="w-64 h-screen bg-[#f7f6f3] dark:bg-[#252525] border-r border-[#e9e9e7] dark:border-[#2f2f2f] flex-shrink-0" />
    );
  }

  const hover = "hover:bg-[#eef0ed] dark:hover:bg-[rgba(255,255,255,0.06)]";
  const navItem = (active: boolean) =>
    cn(
      "flex items-center gap-[9px] px-[11px] py-[9px] rounded-[8px] text-[13.5px] cursor-pointer transition-colors",
      active
        ? "bg-[#e7ebe7] dark:bg-[rgba(94,124,100,0.15)] text-[#2f3430] dark:text-[#e6e6e4] font-semibold shadow-[inset_2px_0_0_#5e7c64]"
        : cn("text-[#5b635c] dark:text-[#a0a8a0]", hover)
    );

  // 펼친 패널과 접힌 패널을 겹쳐 두고, 바깥 폭과 투명도만 전환한다.
  // 숨은 쪽은 invisible이라 클릭·탭 포커스가 되지 않는다.
  const panel =
    "absolute inset-y-0 left-0 flex flex-col transition-[opacity,visibility] duration-200 ease-out motion-reduce:transition-none";

  return (
    <div
      className={cn(
        "relative h-screen flex-shrink-0 overflow-hidden bg-[#f7f8f6] dark:bg-[#202020] border-r border-[#e9ece9] dark:border-[#2a2a2a] transition-[width] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "w-12" : "w-64"
      )}
    >
      {/* 접힌 상태 */}
      <div className={cn(panel, "w-12 items-center py-3 gap-2", collapsed ? "opacity-100" : "opacity-0 invisible")}>
        <button
          onClick={() => setCollapsed(false)}
          className={cn("w-8 h-8 flex items-center justify-center rounded-md text-[#9b9a97]", hover)}
          title="사이드바 열기"
        >
          <ChevronRight size={16} />
        </button>
        <div className="w-8 h-px bg-[#e9e9e7] dark:bg-[#2f2f2f]" />
        <Link href="/">
          <button className={cn("w-8 h-8 flex items-center justify-center rounded-md text-[#9b9a97]", hover)} title="홈">
            <LayoutDashboard size={16} />
          </button>
        </Link>
        <Link href="/statfordegree">
          <button className={cn("w-8 h-8 flex items-center justify-center rounded-md text-[#9b9a97]", hover)} title="스탯포디그리">
            <BarChart2 size={16} />
          </button>
        </Link>
        {STAT_SHORTCUTS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href}>
            <button className={cn("w-8 h-8 flex items-center justify-center rounded-md text-[#9b9a97]", hover)} title={label}>
              <Icon size={16} />
            </button>
          </Link>
        ))}

        <Link href="/admin">
          <button className={cn("w-8 h-8 flex items-center justify-center rounded-md text-[#9b9a97]", hover)} title="팀원관리">
            <UserCog size={16} />
          </button>
        </Link>
        {profile?.role === "admin" && (
          <Link href="/admin/requests">
            <button className={cn("w-8 h-8 flex items-center justify-center rounded-md text-[#9b9a97]", hover)} title="신청관리">
              <ClipboardList size={16} />
            </button>
          </Link>
        )}
        <div className="flex-1" />
        <button
          onClick={toggleDarkMode}
          className={cn("w-8 h-8 flex items-center justify-center rounded-md text-[#9b9a97]", hover)}
          title={darkMode ? "라이트 모드" : "다크 모드"}
        >
          {darkMode ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button
          onClick={signOut}
          className={cn("w-8 h-8 flex items-center justify-center rounded-md text-[#9b9a97]", hover)}
          title="로그아웃"
        >
          <LogOut size={15} />
        </button>
      </div>

      {/* 펼친 상태 */}
      <div className={cn(panel, "w-64", collapsed ? "opacity-0 invisible" : "opacity-100")}>
        {/* Workspace header */}
        <div className="flex items-center gap-[10px] px-[15px] pt-[18px] pb-[13px]">
          <div className="w-8 h-8 rounded-[9px] bg-[#2f3430] dark:bg-[#3a3a3a] flex items-center justify-center flex-shrink-0">
            <span className="text-white text-sm font-bold">K</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold text-[#2f3430] dark:text-[#e6e6e4] truncate leading-tight tracking-[-0.01em]">
              킴퍼블리
            </p>
            <p className="text-[11px] text-[#9aa39b] leading-tight">통합 포털</p>
          </div>
          <button
            onClick={() => setCollapsed(true)}
            className={cn("w-6 h-6 flex items-center justify-center rounded text-[#9aa39b] flex-shrink-0", hover)}
            title="사이드바 닫기"
          >
            <ChevronLeft size={15} />
          </button>
        </div>

        {/* Navigation */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scroll-smooth motion-reduce:scroll-auto px-3 py-1">
          {/* Search */}
          {/* Nav links */}
          <Link href="/">
            <div className={navItem(pathname === "/")}>
              <LayoutDashboard size={15} className="text-[#9b9a97]" />
              <span>홈</span>
            </div>
          </Link>

          {/* 스탯포디그리 아코디언 */}
          <div>
            <button
              onClick={() => setStatOpen((v) => !v)}
              aria-expanded={statOpen}
              className={cn(
                "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm cursor-pointer transition-colors",
                hover,
                (pathname === "/statfordegree" || STAT_SHORTCUTS.some(({ href }) => pathname.startsWith(href)))
                  ? "bg-[rgba(55,53,47,0.08)] dark:bg-[rgba(255,255,255,0.06)] text-[#37352f] dark:text-[#e6e6e4]"
                  : "text-[#37352f] dark:text-[#e6e6e4]"
              )}
            >
              <BarChart2 size={15} className="text-[#9b9a97]" />
              <span className="flex-1 text-left">스탯포디그리</span>
              <ChevronDown
                size={14}
                className={cn("text-[#9b9a97] transition-transform duration-200 motion-reduce:transition-none", statOpen ? "rotate-0" : "-rotate-90")}
              />
            </button>

            {/* 높이를 0fr ↔ 1fr로 전환해 내용 높이만큼 부드럽게 펼친다 */}
            <div
              className={cn(
                "grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-out motion-reduce:transition-none",
                statOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 invisible"
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="mt-[1px] mb-[1px] ml-[21px] pl-[13px] border-l border-[#dfe3df] dark:border-[#3a3a3a] flex flex-col gap-[1px]">
                    {STAT_SHORTCUTS.map(({ href, label, icon: Icon }) => (
                      <Link key={href} href={href}>
                        <div className={cn("flex items-center gap-2 px-[10px] py-[7px] rounded-[8px] text-[13px] cursor-pointer transition-colors",
                          pathname.startsWith(href) ? "bg-[#e7ebe7] dark:bg-[rgba(94,124,100,0.15)] text-[#2f3430] dark:text-[#e6e6e4]" : "text-[#5b635c] dark:text-[#a0a8a0] hover:bg-[#eef0ed] dark:hover:bg-[rgba(255,255,255,0.06)]")}>
                          <Icon size={14} className="text-[#9aa39b]" />
                          <span>{label}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
              </div>
            </div>
          </div>

          <Link href="/admin">
            <div className={navItem(pathname === "/admin")}>
              <UserCog size={15} className="text-[#9b9a97]" />
              <span>팀원관리</span>
            </div>
          </Link>

          {profile?.role === "admin" && (
            <Link href="/admin/requests">
              <div className={navItem(pathname === "/admin/requests")}>
                <ClipboardList size={15} className="text-[#9b9a97]" />
                <span>신청관리</span>
              </div>
            </Link>
          )}
        </div>

        {/* Bottom: user info + actions */}
        <div className="px-3 pb-3 border-t border-[#e9ece9] dark:border-[#2f2f2f] pt-[11px] space-y-0.5">
          {/* User info */}
          {user && (
            <div className="flex items-center gap-[10px] px-[11px] py-2">
              <div className="w-[30px] h-[30px] rounded-[8px] bg-[#dde3dd] dark:bg-[#3a3a3a] flex items-center justify-center flex-shrink-0">
                {profile?.role === "admin" ? (
                  <span className="text-[#5e7c64] text-sm">⛁</span>
                ) : (
                  <span className="text-[#5e7c64] text-[10px] font-bold">
                    {(profile?.name ?? user.email ?? "?")[0].toUpperCase()}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-semibold text-[#2f3430] dark:text-[#e6e6e4] truncate leading-tight">
                  {profile?.name ?? user.email}
                </p>
                <p className="text-[11px] text-[#9aa39b] leading-tight">
                  {profile?.role === "admin" ? "관리자" : "멤버"}
                </p>
              </div>
            </div>
          )}

          {/* Dark mode */}
          <button
            onClick={toggleDarkMode}
            className={cn(
              "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm text-[#9b9a97] transition-colors",
              hover
            )}
          >
            {darkMode ? <Sun size={15} /> : <Moon size={15} />}
            <span>{darkMode ? "라이트 모드" : "다크 모드"}</span>
          </button>

          {/* Logout */}
          <button
            onClick={signOut}
            className={cn(
              "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm text-[#9b9a97] transition-colors",
              hover
            )}
          >
            <LogOut size={15} />
            <span>로그아웃</span>
          </button>
        </div>
      </div>
    </div>
  );
}
