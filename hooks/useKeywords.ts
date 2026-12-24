"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { dbKeywords, type KeywordEntry } from "@/lib/db-keywords";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { loadCached, readCache, writeCache } from "@/lib/session-cache";

const REALTIME_DEBOUNCE_MS = 400;

// 캐시된 목록을 즉시 보여주고(깜빡이는 로딩 없이) 뒤에서 조용히 최신화합니다(stale-while-revalidate).
const CACHE_KEY = "keywords";

export function loadKeywords(): Promise<KeywordEntry[] | null> {
  return loadCached(CACHE_KEY, () => dbKeywords.fetchAll());
}

export function useKeywords() {
  const [entries, setEntries] = useState<KeywordEntry[]>(() => readCache<KeywordEntry[]>(CACHE_KEY) ?? []);
  const [loading, setLoading] = useState(() => readCache(CACHE_KEY) === null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setEntriesAndCache: typeof setEntries = useCallback((update) => {
    setEntries((prev) => {
      const next = typeof update === "function" ? (update as (p: KeywordEntry[]) => KeywordEntry[])(prev) : update;
      writeCache(CACHE_KEY, next);
      return next;
    });
  }, []);

  const reload = useCallback(async () => {
    const data = await loadKeywords();
    if (data) setEntries(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    reload();

    if (!isSupabaseConfigured || !supabase) return;

    const scheduleReload = () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      debounceTimer.current = setTimeout(reload, REALTIME_DEBOUNCE_MS);
    };

    const channel = supabase
      .channel("realtime:public:keywords")
      .on("postgres_changes", { event: "*", schema: "public", table: "keywords" }, scheduleReload)
      .subscribe();

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      supabase?.removeChannel(channel);
    };
  }, [reload]);

  const upsert = useCallback(async (entry: KeywordEntry): Promise<{ success: boolean; error?: string }> => {
    const result = await dbKeywords.upsert(entry);
    if (result.success) {
      setEntriesAndCache((prev) => {
        const idx = prev.findIndex((e) => e.id === entry.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = entry;
          return next;
        }
        return [...prev, entry];
      });
    }
    return result;
  }, [setEntriesAndCache]);

  const remove = useCallback(async (id: string): Promise<{ success: boolean; error?: string }> => {
    const result = await dbKeywords.delete(id);
    if (result.success) {
      setEntriesAndCache((prev) => prev.filter((e) => e.id !== id));
    }
    return result;
  }, [setEntriesAndCache]);

  const reorder = useCallback(async (newOrder: KeywordEntry[]) => {
    setEntriesAndCache(newOrder);
    await dbKeywords.updateOrder(newOrder.map((e) => e.id));
  }, [setEntriesAndCache]);

  return { entries, loading, reload, upsert, remove, reorder };
}
