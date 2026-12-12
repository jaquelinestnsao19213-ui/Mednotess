import { supabase } from "@/lib/supabase";

export type RecentPage = {
  id: string;
  title: string;
  icon: string | null;
  type: string;
  parentTitle: string | null;
  openedAt: string;
};

// Guarda que esta página foi aberta agora (uma linha por página; reabrir só atualiza o horário).
// Falha em silêncio: se o schema25.sql ainda não foi executado, o app continua funcionando normalmente.
export async function recordPageVisit(pageId: string) {
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user?.id;
    if (!userId) return;
    await supabase
      .from("page_visits")
      .upsert({ user_id: userId, page_id: pageId, last_opened_at: new Date().toISOString() }, { onConflict: "user_id,page_id" });
  } catch {
    /* ignora */
  }
}

// As últimas páginas abertas, da mais recente para a mais antiga.
export async function fetchRecentPages(limit = 6): Promise<RecentPage[]> {
  try {
    const { data: visits, error } = await supabase
      .from("page_visits")
      .select("page_id,last_opened_at")
      .order("last_opened_at", { ascending: false })
      .limit(limit);
    if (error || !visits?.length) return [];

    const ids = visits.map((v) => v.page_id as string);
    const { data: pages } = await supabase.from("pages").select("id,title,icon,type,parent_id").in("id", ids);
    if (!pages?.length) return [];

    const parentIds = Array.from(new Set(pages.map((p) => p.parent_id as string | null).filter((p): p is string => !!p)));
    const parentTitles = new Map<string, string>();
    if (parentIds.length) {
      const { data: parents } = await supabase.from("pages").select("id,title").in("id", parentIds);
      (parents ?? []).forEach((p) => parentTitles.set(p.id as string, (p.title as string) || "Sem título"));
    }

    const byId = new Map(pages.map((p) => [p.id as string, p]));
    const result: RecentPage[] = [];
    for (const v of visits) {
      const p = byId.get(v.page_id as string);
      if (!p) continue;
      result.push({
        id: p.id as string,
        title: (p.title as string) || "Sem título",
        icon: (p.icon as string | null) ?? null,
        type: p.type as string,
        parentTitle: p.parent_id ? parentTitles.get(p.parent_id as string) ?? null : null,
        openedAt: v.last_opened_at as string,
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return "ontem";
  if (days < 7) return `há ${days} dias`;
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}
