"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { loadCached, readCache, writeCache } from "@/lib/session-cache";

export interface Member {
  id: string;
  name: string;
  email: string;
  role: "admin" | "member";
  status: "pending" | "approved" | "rejected";
  created_at: string;
  accounting_access?: boolean;
  manual_access?: boolean;
  crm_access?: boolean;
}

const CACHE_KEY = "members";

export function loadMembers(): Promise<Member[] | null> {
  return loadCached<Member[]>(CACHE_KEY, async () => {
    const res = await fetch("/api/admin/members");
    if (!res.ok) return null;
    const data = await res.json();
    return (data.members ?? []) as Member[];
  });
}

export function useMembers() {
  const [members, setMembersState] = useState<Member[]>(() => readCache<Member[]>(CACHE_KEY) ?? []);
  const [loading, setLoading] = useState(() => readCache(CACHE_KEY) === null);
  const [refreshing, setRefreshing] = useState(false);
  // 조회 중에 권한을 바꾸면, 뒤늦게 도착한 옛 목록이 방금 바꾼 값을 덮어쓰지 않게 한다
  const editCount = useRef(0);
  const latest = useRef(members);

  const setMembers = useCallback((update: (prev: Member[]) => Member[]) => {
    editCount.current++;
    latest.current = update(latest.current);
    writeCache(CACHE_KEY, latest.current);
    setMembersState(latest.current);
  }, []);

  const reload = useCallback(async () => {
    const startedAt = editCount.current;
    setRefreshing(true);
    const data = await loadMembers();
    if (data && startedAt === editCount.current) {
      latest.current = data;
      setMembersState(data);
    } else if (data) {
      writeCache(CACHE_KEY, latest.current);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return { members, setMembers, loading, refreshing, reload };
}
