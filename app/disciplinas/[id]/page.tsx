"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Subject } from "@/lib/types";

// A disciplina agora vive dentro do próprio caderno (/p/[id]). Esta rota só existe para links antigos:
// leva ao caderno da disciplina e, se ela ainda não tiver um, cria o caderno antes.
export default function SubjectRedirect() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<"loading" | "missing" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("subjects").select("*").eq("id", id).maybeSingle();
      if (cancelled) return;
      if (!data) return setState("missing");
      const subject = data as Subject;
      let notebookId = subject.notebook_page_id;
      if (!notebookId) {
        const { data: page, error } = await supabase
          .from("pages")
          .insert({ title: subject.name, type: "notebook", parent_id: null, icon: subject.icon })
          .select("id")
          .single();
        if (error || !page) return setState("error");
        notebookId = page.id as string;
        const { error: linkError } = await supabase.from("subjects").update({ notebook_page_id: notebookId }).eq("id", id);
        if (linkError) return setState("error");
      }
      if (!cancelled) router.replace(`/p/${notebookId}`);
    })();
    return () => { cancelled = true; };
  }, [id, router]);

  if (state === "missing") return <p className="empty">Disciplina não encontrada. <Link href="/disciplinas">Voltar às disciplinas</Link></p>;
  if (state === "error") return <p className="notice">Não foi possível abrir o caderno desta disciplina. <Link href="/disciplinas">Voltar às disciplinas</Link></p>;
  return <p className="muted">Abrindo o caderno…</p>;
}
