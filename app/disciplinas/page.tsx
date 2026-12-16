"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { CoverVisual } from "@/components/NotebookCover";
import type { PageRow, Subject } from "@/lib/types";
import { COLORS, ColorPicker, ICONS, IconPicker } from "@/components/SubjectBits";
import FolderLibrary, { type LibraryItem } from "@/components/FolderLibrary";
import FolderPills from "@/components/FolderPills";
import "@/components/folder-premium.css";

export default function Subjects() {
  const router = useRouter();
  const [subjects, setSubjects] = useState<Subject[] | null>(null);
  const [books, setBooks] = useState<Record<string, { cover_url: string | null; props: { visual?: CoverVisual } | null }>>({});
  const [unassignedPages, setUnassignedPages] = useState<PageRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [icon, setIcon] = useState(ICONS[0]);

  useEffect(() => {
    supabase
      .from("subjects")
      .select("*")
      .order("position")
      .order("created_at")
      .then(({ data, error }) => {
        if (error) setError("Não foi possível carregar as disciplinas. Confira se rodou o schema4.sql no Supabase.");
        else {
          const list = (data ?? []) as Subject[];
          setSubjects(list);
          const ids = list.map((s) => s.notebook_page_id).filter(Boolean) as string[];
          void Promise.all([
            ids.length ? supabase.from("pages").select("id,cover_url,props").in("id", ids) : Promise.resolve({ data: [], error: null }),
            supabase.from("pages").select("id,title,icon,cover_url,props").is("parent_id", null).order("position").order("created_at"),
          ]).then(([booksResult, pagesResult]) => {
            if (booksResult.error || pagesResult.error) {
              setError("Não foi possível carregar todos os cadernos e páginas.");
              return;
            }
            setBooks(Object.fromEntries((booksResult.data ?? []).map((p) => [p.id, p])));
            const linkedIds = new Set(ids);
            setUnassignedPages((pagesResult.data ?? []).filter((p) => !linkedIds.has(p.id)) as PageRow[]);
          });
        }
      });
  }, []);

  async function create() {
    const clean = name.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);
    // 1) cria o caderno da disciplina (uma página, como as que você já usa)
    const { data: page, error: e1 } = await supabase
      .from("pages")
      .insert({ title: clean, type: "notebook", parent_id: null, icon: icon || null })
      .select("id")
      .single();
    if (e1 || !page) {
      setBusy(false);
      return setError("Não foi possível criar o caderno da disciplina.");
    }
    // 2) cria a disciplina apontando para esse caderno
    const { data: sub, error: e2 } = await supabase
      .from("subjects")
      .insert({ name: clean, color, icon: icon || null, notebook_page_id: page.id, position: subjects?.length ?? 0 })
      .select("id")
      .single();
    if (e2 || !sub) {
      await supabase.from("pages").delete().eq("id", page.id); // desfaz, para não sobrar caderno solto
      setBusy(false);
      return setError("Não foi possível criar a disciplina. Confira se rodou o schema4.sql no Supabase.");
    }
    router.push(`/p/${page.id}`);
  }

  const items: LibraryItem[] = [
    ...(subjects ?? []).map((s) => {
      const book = books[s.notebook_page_id ?? ""];
      return {
        id: s.id,
        pageId: s.notebook_page_id ?? null,
        href: s.notebook_page_id ? `/p/${s.notebook_page_id}` : `/disciplinas/${s.id}`,
        title: s.name,
        visual: book?.props?.visual,
        photo: book?.cover_url,
      };
    }),
    ...(unassignedPages ?? []).map((p) => ({
      id: p.id,
      pageId: p.id,
      href: `/p/${p.id}`,
      title: p.title || "Sem título",
      visual: p.props?.visual as CoverVisual | undefined,
      photo: p.cover_url,
    })),
  ];

  return (
    <div className="fl-home">
      <div className="head">
        <h1 className="display">Meus cadernos</h1>
        {!creating && <button className="primary" onClick={() => setCreating(true)}>+ Nova disciplina</button>}
      </div>
      <p className="fl-sub">Organize seus estudos com propósito ♡</p>
      {error && <p className="notice">{error}</p>}

      {creating && (
        <form className="panel" onSubmit={(e) => { e.preventDefault(); create(); }}>
          <label>
            Nome
            <input value={name} autoFocus placeholder="Ex.: Farmacologia" onChange={(e) => setName(e.target.value)} />
          </label>
          <p className="sheet-label">Cor</p>
          <ColorPicker value={color} onChange={setColor} />
          <p className="sheet-label">Ícone</p>
          <IconPicker value={icon} onChange={setIcon} />
          <div className="row">
            <button className="primary" type="submit" disabled={!name.trim() || busy}>Criar disciplina</button>
            <button className="secondary" type="button" onClick={() => setCreating(false)}>Cancelar</button>
          </div>
        </form>
      )}

      <FolderPills />
      {(subjects === null || unassignedPages === null) && !error ? <p className="muted">Carregando…</p> : <FolderLibrary items={items} />}
    </div>
  );
}
