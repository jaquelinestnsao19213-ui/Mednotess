"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Bookmark, CalendarDays, CornerLeftUp, FolderInput, Pencil, Search, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LESSON_TEMPLATE } from "@/lib/doc";
import { deletePages, deletionMessage, movePage, planDeletion } from "@/lib/page-ops";
import type { PageRow } from "@/lib/types";
import PageMovePicker from "@/components/PageMovePicker";
import PageRowMenu from "@/components/PageRowMenu";
import "./discipline-hub.css";
import "./dhub-rows.css";

type Props = {
  parent: PageRow;
  /** Quem contém o caderno da disciplina (null se ele é um caderno principal). Para onde "subir um nível" leva. */
  grandparent: { id: string; title: string } | null;
  items: PageRow[];
  linkedIds?: string[] | null;
  setItems: (updater: (current: PageRow[]) => PageRow[]) => void;
  reload: () => Promise<void>;
  onError: (message: string | null) => void;
};
type Filter = "all" | "lesson" | "page" | "fav" | "todo";

const meta = (p: PageRow) => (p.props ?? {}) as Record<string, unknown>;
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const shortDate = (iso: string) => new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

// Uma lista só: as pastas de assunto ficam escondidas (nada é apagado) e o menu não oferece "Novo assunto".
const LIST_CSS = `
.subject-merged .subpages{display:none}
.add-menu-pop button:nth-child(3){display:none}
.dhub-new{display:flex;gap:8px;margin:12px 0 4px}
.dhub-new button{flex:1;min-height:44px;border-radius:999px;background:var(--dh);color:#fff;font-weight:600}
`;

export default function DisciplineHub({ parent, grandparent, items, setItems, reload, onError }: Props) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [moving, setMoving] = useState<PageRow | null>(null);
  const [dating, setDating] = useState<string | null>(null);
  const accent = ((parent.props as { visual?: { widgetColor?: string } } | null)?.visual?.widgetColor) ?? "#7c2d3e";

  async function save(page: PageRow, patch: Partial<PageRow>) {
    setItems((list) => list.map((c) => (c.id === page.id ? { ...c, ...patch } : c)));
    const { error } = await supabase.from("pages").update(patch).eq("id", page.id);
    if (error) {
      setItems((list) => list.map((c) => (c.id === page.id ? page : c)));
      onError("Não foi possível salvar. Tente de novo.");
    }
  }

  async function toggle(page: PageRow, patch: Record<string, unknown>) {
    const props = { ...meta(page), ...patch } as PageRow["props"];
    await save(page, { props });
  }

  async function relocate(pageId: string, destinationId: string | null) {
    onError(null);
    if (await movePage(pageId, destinationId)) await reload();
    else onError("Não foi possível mover. Tente de novo.");
  }

  async function remove(page: PageRow) {
    onError(null);
    const plan = await planDeletion(page.id);
    if (!plan) return onError("Não foi possível conferir o que será excluído. Tente de novo.");
    if (!window.confirm(deletionMessage(page.title, plan))) return;
    if (await deletePages(plan.ids)) setItems((list) => list.filter((c) => c.id !== page.id));
    else onError("Não foi possível excluir. Tente de novo.");
  }

  async function create(type: "lesson" | "page") {
    if (creating) return;
    setCreating(true);
    onError(null);
    const row = type === "lesson" ? { title: "Nova aula / tema", type, content: LESSON_TEMPLATE } : { title: "Nova página", type };
    const { data, error } = await supabase.from("pages").insert({ ...row, parent_id: parent.id, position: items.length }).select("id").single();
    if (error || !data) {
      setCreating(false);
      return onError("Não foi possível criar a página.");
    }
    router.push(`/p/${data.id}`);
  }

  function rename(page: PageRow) {
    const name = window.prompt("Novo nome:", page.title);
    if (name !== null && name.trim() && name.trim() !== page.title) void save(page, { title: name.trim() });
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
  const heading = browsing ? "Páginas" : "Resultados";
  const chips: [Filter, string][] = [["all", "Tudo"], ["lesson", "Aulas"], ["page", "Páginas"], ["fav", "Favoritos"], ["todo", "A revisar"]];

  return (
    <section className="dhub" style={{ ["--dh" as string]: accent }}>
      <style>{LIST_CSS}</style>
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

      <div className="dhub-new">
        <button type="button" disabled={creating} onClick={() => void create("lesson")}>+ Nova aula</button>
        <button type="button" disabled={creating} onClick={() => void create("page")}>+ Nova página</button>
      </div>

      {items.length > 0 && (browsing || shown.length > 0) && <h2>{heading}</h2>}
      {shown.length > 0 && (
        <ul className="dhub-list">
          {shown.map((c, index) => {
            const canLift = grandparent !== null || c.type === "notebook";
            return (
              <li key={c.id}>
                <button type="button" className="dhub-num" aria-pressed={!!meta(c).done} aria-label={meta(c).done ? "Desmarcar como concluída" : "Marcar como concluída"} onClick={() => void toggle(c, meta(c).done ? { done: false } : { done: true, reviewedAt: new Date().toISOString() })}>
                  {meta(c).done ? "✓" : String(index + 1).padStart(2, "0")}
                </button>
                <Link href={`/p/${c.id}`}>
                  <strong>{c.title || "Sem título"}</strong>
                  <small>{c.props?.date ? shortDate(c.props.date) : "Sem data definida"}</small>
                </Link>
                <button type="button" className="dhub-fav" aria-pressed={!!meta(c).favorite} aria-label="Favoritar" onClick={() => void toggle(c, { favorite: !meta(c).favorite })}>
                  <Bookmark size={19} aria-hidden="true" fill={meta(c).favorite ? "currentColor" : "none"} />
                </button>
                <PageRowMenu
                  name={c.title || "Sem título"}
                  items={[
                    { label: "Renomear", icon: <Pencil size={16} aria-hidden="true" />, onClick: () => rename(c) },
                    { label: "Definir data", icon: <CalendarDays size={16} aria-hidden="true" />, onClick: () => setDating(c.id) },
                    { label: "Mover para…", icon: <FolderInput size={16} aria-hidden="true" />, onClick: () => setMoving(c) },
                    { label: grandparent ? `Subir para "${grandparent.title || "Sem título"}"` : "Tornar caderno principal", icon: <CornerLeftUp size={16} aria-hidden="true" />, hidden: !canLift, onClick: () => void relocate(c.id, grandparent?.id ?? null) },
                    { label: "Excluir", icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onClick: () => void remove(c) },
                  ]}
                />
                {dating === c.id && (
                  <div className="dhub-date">
                    <input type="date" value={c.props?.date ?? ""} aria-label="Data" onChange={(e) => void save(c, { props: { ...c.props, date: e.target.value } as PageRow["props"] })} />
                    <button type="button" onClick={() => setDating(null)}>Pronto</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {items.length === 0 && <p className="muted">Toque em Nova aula ou Nova página para começar.</p>}
      {items.length > 0 && !browsing && shown.length === 0 && <p className="muted">Nada encontrado com essa busca ou filtro.</p>}

      {moving && (
        <PageMovePicker mode="move" moving={{ id: moving.id, title: moving.title, icon: moving.icon, type: moving.type, parent_id: moving.parent_id }} onClose={() => setMoving(null)} onPick={(destination) => { const page = moving; setMoving(null); void relocate(page.id, destination); }} />
      )}
    </section>
  );
}
