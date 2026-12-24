"use client";

import { useEffect } from "react";
import { useSupabaseInit } from "@/hooks/useSupabaseInit";
import { useAuth } from "@/components/AuthProvider";
import { loadMembers } from "@/hooks/useMembers";
import { loadKeywords } from "@/hooks/useKeywords";

export default function SupabaseInit() {
  useSupabaseInit();

  // 팀원관리·키워드 관리를 클릭하는 순간 바로 보이도록 로그인 직후 미리 받아둔다
  const { user } = useAuth();
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    void loadMembers();
    void loadKeywords();
  }, [userId]);

  return null;
}
