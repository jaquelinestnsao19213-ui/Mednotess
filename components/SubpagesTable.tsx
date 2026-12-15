"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, CornerLeftUp, FileText, FolderInput, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { deletePages, deletionMessage, movePage, planDeletion, saveOrder } from "@/lib/page-ops";
import { useRowReorder } from "@/lib/use-row-reorder";
import type { PageRow } from "@/lib/types";
import PageMovePicker from "@/components/PageMovePicker";
import PageRowMenu from "@/components/PageRowMenu";
import SubjectSpace from "@/components/SubjectSpace";
import DisciplineHub from "@/components/DisciplineHub";
import "./subpages-menu.css";

type Props = {
  parent: PageRow;
  /** Quem contém a página atual (null se ela é um caderno principal). Para onde "subir um nível" leva. */
  grandparent: { id: string; title: string } | null;
  items: PageRow[];
  setItems: (updater: (current: PageRow[]) => PageRow[]) => void;
  reload: () => Promise<void>;
  onAdd: (kind: "lesson" | "page") => void;
  onError: (message: string | null) => void;
};

/**
 * Se este caderno é o de uma disciplina, aparece o painel da disciplina (indicadores, busca, filtros e lista);
 * assuntos, calendário, foco da semana e a tabela de edição ficam recolhidos em "Organizar e editar" (nada some).
 * Nos demais cadernos, só a tabela.
 */
export default function SubpagesTable(props: Props) {
  const { parent } = props;
  const [subjectId, setSubjectId] = useState<string | null>(null);
  useEffect(() => {
    if (parent.type !== "notebook") return;
    let cancelled = false;
    supabase.from("subjects").select("id").eq("notebook_page_id", parent.id).limit(1).then(({ data }) => {
      if (!cancelled) setSubjectId(data?.[0]?.id ?? null);
    });
    return () => { cancelled = true; };
  }, [parent.id, parent.type]);

  if (!subjectId) return <SubpagesList {...props} />;
  return (
    <>
      <DisciplineHub parent={parent} items={props.items} setItems={props.setItems} reload={props.reload} onError={props.onError} />
      <details className="subject-all-pages" id="dhub-organize">
        <summary>Organizar e editar</summary>
        <SubjectSpace id={subjectId} />
        <SubpagesList {...props} />
      </details>
    </>
  );
}

/** Tabela "Aulas e páginas": editar título e data, reordenar arrastando, mover, trazer de outro lugar e excluir. */
function SubpagesList({ parent, grandparent, items, setItems, reload, onAdd, onError }: Props) {
  const isLesson = parent.type === "lesson";
  const [picker, setPicker] = useState<{ mode: "move"; page: PageRow } | { mode: "bring" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // O botão "+ Adicionar" vai para a barra de ferramentas da folha (ao lado de Papel e Adesivos), quando ela existe
  const [slot, setSlot] = useState<Element | null>(null);
  useEffect(() => { setSlot(document.querySelector(".nb-topline-actions")); }, []);
  const { gripProps, rowProps } = useRowReorder({ ids: items.map((c) => c.id), disabled: busy, onReorder: (ids) => void applyOrder(ids) });

  async function updateChild(childId: string, patch: Partial<PageRow>) {
    const { error } = await supabase.from("pages").update(patch).eq("id", childId);
    if (error) onError("Não foi possível salvar a alteração na tabela.");
  }
  const editLocal = (childId: string, patch: Partial<PageRow>) => setItems((list) => list.map((c) => (c.id === childId ? { ...c, ...patch } : c)));

  async function applyOrder(ids: string[]) {
    if (busy) return;
    const previous = items;
    const byId = new Map(items.map((c) => [c.id, c]));
    setItems(() => ids.map((id, position) => ({ ...byId.get(id)!, position })));
    onError(null);
    if (!(await saveOrder(ids))) { setItems(() => previous); onError("Não foi possível salvar a nova ordem. Tente de novo."); }
  }

  async function relocate(pageId: string, destinationId: string | null, success: string) {
    setBusy(true);
    onError(null);
    const ok = await movePage(pageId, destinationId);
    if (!ok) onError("Não foi possível mover. Tente de novo.");
    else await reload();
    setBusy(false);
    return ok ? success : null;
  }

  async function remove(page: PageRow) {
    onError(null);
    const plan = await planDeletion(page.id);
    if (!plan) return onError("Não foi possível conferir o que será excluído. Tente de novo.");
    if (!window.confirm(deletionMessage(page.title, plan))) return;
    setBusy(true);
    if (await deletePages(plan.ids)) setItems((list) => list.filter((c) => c.id !== page.id));
    else onError("Não foi possível excluir. Tente de novo.");
    setBusy(false);
  }

  const addMenu = (
    <div className="add-menu">
      <button type="button" className="add-menu-btn" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
        <Plus size={15} aria-hidden="true" /> Adicionar
      </button>
      {menuOpen && (
        <>
          <div className="add-menu-backdrop" onClick={() => setMenuOpen(false)} />
          <div className="add-menu-pop" role="menu">
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onAdd("lesson"); }}><BookOpen size={15} aria-hidden="true" /> Nova aula</button>
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onAdd("page"); }}><FileText size={15} aria-hidden="true" /> Nova página</button>
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setPicker({ mode: "bring" }); }}><FolderInput size={15} aria-hidden="true" /> Trazer para cá</button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <section className="subpages">
      {(items.length > 0 || !slot) && (
        <div className={"subpages-head" + (items.length === 0 ? " is-empty" : "")}>
          {items.length > 0 && <h2>{isLesson ? "Páginas dentro desta aula" : "Aulas e páginas"}</h2>}
          {!slot && addMenu}
        </div>
      )}
      {slot && createPortal(addMenu, slot)}
      {items.length > 0 && (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Aula / tema</th><th>Data</th><th></th></tr></thead>
            <tbody>
              {items.map((c, index) => {
                const canLift = grandparent !== null || c.type === "notebook";
                return (
                  <tr key={c.id} {...rowProps(index)}>
                    <td><input value={c.title} aria-label="Título" onChange={(e) => editLocal(c.id, { title: e.target.value })} onBlur={(e) => updateChild(c.id, { title: e.target.value })} /></td>
                    <td>
                      <input type="date" value={c.props?.date ?? ""} aria-label="Data" onChange={(e) => { const props = { ...c.props, date: e.target.value }; editLocal(c.id, { props }); updateChild(c.id, { props }); }} />
                    </td>
                    <td className="row-actions">
                      <Link className="open" href={`/p/${c.id}`}>Abrir</Link>
                      <PageRowMenu
                        name={c.title || "Sem título"}
                        dragHandleProps={gripProps(index)}
                        items={[
                          { label: "Mover para…", icon: <FolderInput size={16} aria-hidden="true" />, onClick: () => setPicker({ mode: "move", page: c }) },
                          { label: grandparent ? `Subir para "${grandparent.title || "Sem título"}"` : "Tornar caderno principal", icon: <CornerLeftUp size={16} aria-hidden="true" />, hidden: !canLift, onClick: () => void relocate(c.id, grandparent?.id ?? null, "ok") },
                          { label: "Excluir", icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onClick: () => void remove(c) },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {picker?.mode === "move" && (
        <PageMovePicker mode="move" moving={{ id: picker.page.id, title: picker.page.title, icon: picker.page.icon, type: picker.page.type, parent_id: picker.page.parent_id }} onClose={() => setPicker(null)} onPick={(destination) => { setPicker(null); void relocate(picker.page.id, destination, "ok"); }} />
      )}
      {picker?.mode === "bring" && (
        <PageMovePicker mode="bring" targetId={parent.id} targetTitle={parent.title || "Sem título"} onClose={() => setPicker(null)} onPick={(pageId) => { setPicker(null); void relocate(pageId, parent.id, "ok"); }} />
      )}
    </section>
  );
}
