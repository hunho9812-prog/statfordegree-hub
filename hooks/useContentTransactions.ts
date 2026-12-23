"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { dbContentTransactions, type ContentTransaction, type TransactionType } from "@/lib/db-content-transactions";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

const REALTIME_DEBOUNCE_MS = 400;

const cachedEntries: Record<string, ContentTransaction[]> = {};

export function useContentTransactions(scope: string) {
  const [entries, setEntries] = useState<ContentTransaction[]>(() => cachedEntries[scope] ?? []);
  const [loading, setLoading] = useState(() => cachedEntries[scope] === undefined);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(async () => {
    const data = await dbContentTransactions.fetchAll(scope);
    cachedEntries[scope] = data;
    setEntries(data);
    setLoading(false);
  }, [scope]);

  useEffect(() => {
    reload();

    if (!isSupabaseConfigured || !supabase) return;

    const scheduleReload = () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      debounceTimer.current = setTimeout(reload, REALTIME_DEBOUNCE_MS);
    };

    const channel = supabase
      .channel(`content_transactions_${scope}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "content_transactions" }, scheduleReload)
      .subscribe();

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      supabase?.removeChannel(channel);
    };
  }, [reload, scope]);

  const add = useCallback(
    async (entry: { type: TransactionType; amount: number; occurredOn: string; memo: string }) => {
      const result = await dbContentTransactions.insert(scope, entry);
      if (result.success) await reload();
      return result;
    },
    [scope, reload]
  );

  const update = useCallback(
    async (id: string, entry: { type: TransactionType; amount: number; occurredOn: string; memo: string }) => {
      const result = await dbContentTransactions.update(id, entry);
      if (result.success) await reload();
      return result;
    },
    [reload]
  );

  const remove = useCallback(async (id: string) => {
    await dbContentTransactions.remove(id);
    setEntries((prev) => {
      const next = prev.filter((e) => e.id !== id);
      cachedEntries[scope] = next;
      return next;
    });
  }, [scope]);

  return { entries, loading, add, update, remove };
}
