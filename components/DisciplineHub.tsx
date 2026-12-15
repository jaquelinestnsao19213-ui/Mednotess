"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Bookmark, CalendarClock, Download, FolderOpen, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { movePage } from "@/lib/page-ops";
import type { PageRow } from "@/lib/types";
import PageMovePicker from "@/components/PageMovePicker";
import "./discipline-hub.css";

type Props = {
  parent: PageRow;
  items: PageRow[];
  setItems: (updater: (current: PageRow[]) => PageRow[]) => void;
  reload: () => Promise<void>;
  onError: (message: string | null) => void;
};
type Filter = "all" | "lesson" | "page" | "fav" | "todo";

const meta = (p: PageRow) => (p.props ?? {}) as Record<string, unknown>;
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const shortDate = (iso: string) => new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

export default function DisciplineHub({ parent, items, setItems, reload, onError }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [bringing, setBringing] = useState(false);
  const accent = ((parent.props as { visual?: { widgetColor?: string } } | null)?.visual?.widgetColor) ?? "#7c2d3e";

  async function toggle(page: PageRow, patch: Record<string, unknown>) {
    const props = { ...meta(page), ...patch } as PageRow["props"];
    setItems((list) => list.map((c) => (c.id === page.id ? { ...c, props } : c)));
    const { error } = await supabase.from("pages").update({ props }).eq("id", page.id);
    if (error) {
      setItems((list) => list.map((c) => (c.id === page.id ? page : c)));
      onError("Não foi possível salvar. Tente de novo.");
    }
  }

  const done = items.filter((c) => meta(c).done).length;
  const favorites = items.filter((c) => meta(c).favorite).length;
  const lastReview = items.map((c) => String(meta(c).reviewedAt ?? "")).sort().pop();
  const guide = items.find((c) => plain(c.title).startsWith("por onde comecar"));
  const browsing = filter === "all" && !query.trim();
  const shown = items.filter((c) => {
    if (browsing && c.id === guide?.id) return false;
    if (!plain(c.title).includes(plain(query.trim()))) return false;
    if (filter === "fav") return !!meta(c).favorite;
    if (filter === "todo") return !meta(c).done;
    return filter === "all" || c.type === filter;
  });
  const chips: [Filter, string][] = [["all", "Tudo"], ["lesson", "Aulas"], ["page", "Páginas"], ["fav", "Favoritos"], ["todo", "A revisar"]];

  return (
    <section className="dhub" style={{ ["--dh" as string]: accent }}>
      <dl className="dhub-stats">
        <div><dt>{items.length === 1 ? "página" : "páginas"}</dt><dd>{items.length}</dd></div>
        <div><dt>concluído</dt><dd>{items.length ? Math.round((done / items.length) * 100) : 0}%</dd></div>
        <div><dt>favoritos</dt><dd>{favorites}</dd></div>
        <div><dt>última revisão</dt><dd>{lastReview ? shortDate(lastReview) : "—"}</dd></div>
      </dl>

      <label className="dhub-search">
        <Search size={18} aria-hidden="true" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar na disciplina…" aria-label="Buscar na disciplina" />
      </label>
      <div className="dhub-chips">
        {chips.map(([key, label]) => (
          <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>

      {guide && browsing && (
        <Link className="dhub-guide" href={`/p/${guide.id}`}>
          <span><strong>{guide.title}</strong><small>Abra o guia para organizar seus estudos nesta disciplina.</small></span>
          <ArrowRight size={20} aria-hidden="true" />
        </Link>
      )}

      <h2>Aulas e páginas</h2>
      <ul className="dhub-list">
        {shown.map((c) => (
          <li key={c.id}>
            <button type="button" className="dhub-num" aria-pressed={!!meta(c).done} aria-label={meta(c).done ? "Desmarcar como concluída" : "Marcar como concluída"} onClick={() => void toggle(c, meta(c).done ? { done: false } : { done: true, reviewedAt: new Date().toISOString() })}>
              {meta(c).done ? "✓" : String(items.indexOf(c) + 1).padStart(2, "0")}
            </button>
            <Link href={`/p/${c.id}`}>
              <strong>{c.title || "Sem título"}</strong>
              <small>{c.props?.date ? shortDate(c.props.date) : "Sem data definida"}</small>
            </Link>
            <button type="button" className="dhub-fav" aria-pressed={!!meta(c).favorite} aria-label="Favoritar" onClick={() => void toggle(c, { favorite: !meta(c).favorite })}>
              <Bookmark size={19} aria-hidden="true" fill={meta(c).favorite ? "currentColor" : "none"} />
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="muted">{items.length ? "Nada encontrado com essa busca ou filtro." : "Toque em Adicionar para criar a primeira aula."}</p>}

      <div className="dhub-actions">
        <button type="button" onClick={() => setFilter("todo")}><CalendarClock size={20} aria-hidden="true" />Revisões</button>
        <button type="button" onClick={() => { const d = document.getElementById("dhub-organize") as HTMLDetailsElement | null; if (d) { d.open = true; d.scrollIntoView({ behavior: "smooth" }); } }}><FolderOpen size={20} aria-hidden="true" />Organizar</button>
        <button type="button" onClick={() => setBringing(true)}><Download size={20} aria-hidden="true" />Importar</button>
      </div>

      {bringing && (
        <PageMovePicker mode="bring" targetId={parent.id} targetTitle={parent.title || "Sem título"} onClose={() => setBringing(false)} onPick={async (pageId) => {
          setBringing(false);
          if (await movePage(pageId, parent.id)) await reload();
          else onError("Não foi possível importar. Tente de novo.");
        }} />
      )}
    </section>
  );
}
