"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CoverArt, type CoverVisual } from "@/components/NotebookCover";
import type { PageRow, Subject } from "@/lib/types";
import { COLORS, ColorPicker, ICONS, IconPicker } from "@/components/SubjectBits";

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
    router.push(`/disciplinas/${sub.id}`);
  }

  return (
    <>
      <div className="head">
        <h1 className="display">Disciplinas e cadernos</h1>
        {!creating && <button className="primary" onClick={() => setCreating(true)}>Nova disciplina</button>}
      </div>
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

      {(subjects === null || unassignedPages === null) && !error && <p className="muted">Carregando…</p>}
      {subjects?.length === 0 && unassignedPages?.length === 0 && !creating && (
        <p className="empty">Nenhuma disciplina ainda. Cada uma ganha o seu caderno digital e os seus assuntos.</p>
      )}
      <div className="nbc-shelf">
        {subjects?.map((s) => {
          const book = books[s.notebook_page_id ?? ""];
          return (
            <div key={s.id} className="nbc-book-group">
              <Link href={`/disciplinas/${s.id}`} className="nbc-book">
                <CoverArt id={s.notebook_page_id ?? s.id} visual={book?.props?.visual} name={s.name} photo={book?.cover_url} />
                <strong>{s.name}</strong>
              </Link>
              {s.notebook_page_id && <Link className="nbc-book-open" href={`/p/${s.notebook_page_id}`}>Abrir caderno principal ↗</Link>}
            </div>
          );
        })}
      </div>
      {unassignedPages && unassignedPages.length > 0 && (
        <section className="unassigned-pages">
          <div className="subject-section-heading">
            <div><span className="subject-eyebrow">CONTEÚDO PRESERVADO</span><h2>Cadernos e páginas principais</h2></div>
            <span className="subject-count">{unassignedPages.length}</span>
          </div>
          <div className="nbc-shelf">
            {unassignedPages.map((page) => {
              const visual = page.props?.visual as CoverVisual | undefined;
              return (
                <Link key={page.id} href={`/p/${page.id}`} className="nbc-book">
                  <CoverArt id={page.id} visual={visual} name={page.title || "Sem título"} photo={page.cover_url} />
                  <strong>{page.icon ? `${page.icon} ` : ""}{page.title || "Sem título"}</strong>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
