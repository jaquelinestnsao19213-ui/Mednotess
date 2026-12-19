"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CoverArt, type CoverVisual } from "@/components/NotebookCover";
import "./folder-library.css";
import "./folder-select.css";

export type LibraryItem = {
  id: string;
  pageId: string | null;
  href: string;
  title: string;
  visual?: CoverVisual;
  photo?: string | null;
};
type Folder = { id: string; parent_id: string | null; name: string; color: string };
type Target = { kind: "folder" | "item"; id: string; label: string };
type Gesture = Target & { x: number; y: number; active: boolean; moved: boolean; timer: number };

const TINTS = ["#123c39", "#3f6f68", "#d9c9bd", "#dca6ad", "#1f1c1c"];

export default function FolderLibrary({ items }: { items: LibraryItem[] }) {
  const router = useRouter();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [places, setPlaces] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [edit, setEdit] = useState<{ id: string | null } | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(TINTS[0]);
  const [ghost, setGhost] = useState<{ x: number; y: number; label: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const blockClick = useRef(false);

  async function load() {
    const [f, p] = await Promise.all([
      supabase.from("library_folders").select("id,parent_id,name,color").order("created_at"),
      supabase.from("library_placements").select("page_id,folder_id"),
    ]);
    if (f.error || p.error) return setError("Para usar pastas, rode o schema26.sql no Supabase.");
    setFolders((f.data ?? []) as Folder[]);
    setPlaces(Object.fromEntries((p.data ?? []).map((r) => [r.page_id as string, r.folder_id as string])));
    setReady(true);
  }

  useEffect(() => {
    void load();
    const read = () => setCurrent(new URLSearchParams(window.location.search).get("pasta"));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  function open(id: string | null) {
    window.history.pushState(null, "", id ? `?pasta=${id}` : window.location.pathname);
    setCurrent(id);
    setQuery("");
  }

  // uma pasta não pode entrar nela mesma nem em uma subpasta dela
  function isInside(folderId: string | null, ancestor: string) {
    const seen = new Set<string>();
    while (folderId && !seen.has(folderId)) {
      if (folderId === ancestor) return true;
      seen.add(folderId);
      folderId = folders.find((f) => f.id === folderId)?.parent_id ?? null;
    }
    return false;
  }

  async function move(kind: Target["kind"], ids: string[], dest: string | null) {
    if (!ids.length || (kind === "folder" && dest && isInside(dest, ids[0]))) return;
    setError(null);
    const result =
      kind === "folder"
        ? await supabase.from("library_folders").update({ parent_id: dest }).eq("id", ids[0])
        : dest
          ? await supabase.from("library_placements").upsert(ids.map((page_id) => ({ page_id, folder_id: dest })), { onConflict: "user_id,page_id" })
          : await supabase.from("library_placements").delete().in("page_id", ids);
    if (result.error) setError("Não foi possível mover. Tente de novo.");
    else setSelected([]);
    await load();
  }

  const dragged = (g: Target) => (g.kind === "item" ? Array.from(new Set([...selected, g.id])) : [g.id]);

  function show(g: Gesture, x: number, y: number) {
    const n = dragged(g).length;
    setGhost({ x, y, label: n > 1 ? `${n} cadernos` : g.label });
  }

  function start(target: Target, x: number, y: number) {
    if (!ready) return;
    if (gesture.current) window.clearTimeout(gesture.current.timer);
    const g: Gesture = { ...target, x, y, active: false, moved: false, timer: 0 };
    g.timer = window.setTimeout(() => {
      g.active = true;
      navigator.vibrate?.(20);
      if (g.kind === "item") setSelected((s) => (s.includes(g.id) ? s : [...s, g.id]));
      show(g, g.x, g.y);
    }, 300);
    gesture.current = g;
  }

  const dropAt = (x: number, y: number) =>
    document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]")?.dataset.drop ?? null;

  function finish() {
    if (gesture.current) window.clearTimeout(gesture.current.timer);
    gesture.current = null;
    setGhost(null);
    setOver(null);
  }

  function drag(x: number, y: number, mouse: boolean, e: Event) {
    const g = gesture.current;
    if (!g) return;
    const already = g.kind === "item" && selected.includes(g.id);
    if (already && e.cancelable) e.preventDefault();
    if (!g.active) {
      if (Math.hypot(x - g.x, y - g.y) < 10) return;
      if (!mouse && !already) return finish(); // o dedo está rolando a tela
      window.clearTimeout(g.timer);
      g.active = true;
    }
    if (e.cancelable) e.preventDefault();
    if (Math.hypot(x - g.x, y - g.y) >= 10) g.moved = true;
    show(g, x, y);
    setOver(dropAt(x, y));
    // rola a tela quando o dedo chega perto do topo
    if (y < 90) window.scrollBy(0, -14);
  }

  function drop(x: number, y: number, e: Event) {
    const g = gesture.current;
    if (g?.active) {
      if (e.cancelable) e.preventDefault(); // não deixa o toque abrir o caderno
      blockClick.current = true;
      window.setTimeout(() => (blockClick.current = false), 80);
      const dest = g.moved ? dropAt(x, y) : null;
      if (dest && dest !== g.id) void move(g.kind, dragged(g), dest === "root" ? null : dest);
    }
    finish();
  }

  const api = useRef({ drag, drop, finish });
  api.current = { drag, drop, finish };

  useEffect(() => {
    const tm = (e: TouchEvent) => api.current.drag(e.touches[0].clientX, e.touches[0].clientY, false, e);
    const te = (e: TouchEvent) => api.current.drop(e.changedTouches[0].clientX, e.changedTouches[0].clientY, e);
    const mm = (e: PointerEvent) => e.pointerType === "mouse" && api.current.drag(e.clientX, e.clientY, true, e);
    const mu = (e: PointerEvent) => e.pointerType === "mouse" && api.current.drop(e.clientX, e.clientY, e);
    const tc = () => api.current.finish();
    window.addEventListener("touchmove", tm, { passive: false });
    window.addEventListener("touchend", te, { passive: false });
    window.addEventListener("touchcancel", tc);
    window.addEventListener("pointermove", mm);
    window.addEventListener("pointerup", mu);
    return () => {
      window.removeEventListener("touchmove", tm);
      window.removeEventListener("touchend", te);
      window.removeEventListener("touchcancel", tc);
      window.removeEventListener("pointermove", mm);
      window.removeEventListener("pointerup", mu);
    };
  }, []);

  const handlers = (target: Target) => ({
    onTouchStart: (e: React.TouchEvent) => {
      if (!(e.target as HTMLElement).closest(".fl-more")) start(target, e.touches[0].clientX, e.touches[0].clientY);
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" && e.button === 0 && !(e.target as HTMLElement).closest(".fl-more")) start(target, e.clientX, e.clientY);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
  });

  function tapItem(i: LibraryItem) {
    if (blockClick.current) return;
    const id = i.pageId;
    if (selected.length && id) setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    else router.push(i.href);
  }

  function tapFolder(id: string) {
    if (blockClick.current) return;
    if (selected.length) void move("item", selected, id);
    else open(id);
  }

  function openEdit(f: Folder | null) {
    setEdit({ id: f?.id ?? null });
    setName(f?.name ?? "");
    setColor(f?.color ?? TINTS[0]);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean || !edit) return;
    const result = edit.id
      ? await supabase.from("library_folders").update({ name: clean, color }).eq("id", edit.id)
      : await supabase.from("library_folders").insert({ name: clean, color, parent_id: here });
    if (result.error) setError("Não foi possível salvar a pasta.");
    setEdit(null);
    await load();
  }

  // o conteúdo sobe um nível antes de a pasta ser apagada
  async function remove(id: string) {
    const parent = folders.find((f) => f.id === id)?.parent_id ?? null;
    const a = await supabase.from("library_folders").update({ parent_id: parent }).eq("parent_id", id);
    const b = parent
      ? await supabase.from("library_placements").update({ folder_id: parent }).eq("folder_id", id)
      : await supabase.from("library_placements").delete().eq("folder_id", id);
    if (a.error || b.error) setError("Não foi possível apagar a pasta.");
    else await supabase.from("library_folders").delete().eq("id", id);
    setEdit(null);
    await load();
  }

  const here = folders.some((f) => f.id === current) ? current : null;
  const path: Folder[] = [];
  for (let f = folders.find((x) => x.id === here); f && !path.includes(f); f = folders.find((x) => x.id === f?.parent_id)) path.unshift(f);

  const q = query.trim().toLowerCase();
  const shownFolders = folders.filter((f) => (q ? f.name.toLowerCase().includes(q) : f.parent_id === here));
  const shownItems = items.filter((i) => (q ? i.title.toLowerCase().includes(q) : ((i.pageId && places[i.pageId]) || null) === here));
  const count = (id: string) => folders.filter((f) => f.parent_id === id).length + items.filter((i) => i.pageId && places[i.pageId] === id).length;
  const overClass = (id: string) => (over === id ? "is-over" : "");
  // enquanto as pastas não chegaram, não mostra nada (senão todos os cadernos aparecem soltos por um instante)
  const loading = !ready && !error;

  return (
    <section className="fl">
      <div className="fl-bar">
        <input type="search" value={query} placeholder="Buscar cadernos e pastas" aria-label="Buscar" onChange={(e) => setQuery(e.target.value)} />
        {ready && <button className="primary" onClick={() => openEdit(null)}>{here ? "Nova subpasta" : "Nova pasta"}</button>}
      </div>
      {error && <p className="notice">{error}</p>}
      {here && (
        <nav className="fl-path">
          <button data-drop="root" className={overClass("root")} onClick={() => open(null)}>Todos</button>
          {path.map((f) => (
            <button key={f.id} data-drop={f.id} className={overClass(f.id)} onClick={() => open(f.id)}>{f.name}</button>
          ))}
        </nav>
      )}
      {ready && <p className="fl-hint">Segure uma capa e arraste. Para várias, segure uma e toque nas outras.</p>}

      {loading ? (
        <p className="muted">Carregando…</p>
      ) : (
        <>
          <div className="fl-grid">
            {shownFolders.map((f) => (
              <div key={f.id} className={`fl-card ${overClass(f.id)}`} data-drop={f.id} {...handlers({ kind: "folder", id: f.id, label: f.name })}>
                <button className={`fl-folder ${f.color === "#d9c9bd" || f.color === "#dca6ad" ? "is-light" : ""}`} style={{ "--tint": f.color } as React.CSSProperties} onClick={() => tapFolder(f.id)} aria-label={`Abrir ${f.name}`}>
                  <span>{count(f.id)}</span>
                </button>
                <div className="fl-label">
                  <strong>{f.name}</strong>
                  <button className="fl-more" aria-label={`Editar ${f.name}`} onClick={() => openEdit(f)}>⋮</button>
                </div>
              </div>
            ))}
          </div>

          <div className="fl-grid">
            {shownItems.map((i) => (
              <div key={i.id} role="button" tabIndex={0} className={`fl-card ${i.pageId && selected.includes(i.pageId) ? "is-selected" : ""}`} onClick={() => tapItem(i)} onKeyDown={(e) => e.key === "Enter" && tapItem(i)} {...(i.pageId ? handlers({ kind: "item", id: i.pageId, label: i.title }) : {})}>
                <div className="nbc-book">
                  <CoverArt id={i.pageId ?? i.id} visual={i.visual} name={i.title} photo={i.photo} />
                </div>
                <div className="fl-label"><strong>{i.title}</strong></div>
              </div>
            ))}
          </div>
          {!shownFolders.length && !shownItems.length && <p className="empty">{q ? "Nada encontrado." : "Pasta vazia."}</p>}
        </>
      )}

      {selected.length > 0 && (
        <>
          <div className="fl-space" />
          <div className="fl-dock">
            <p>
              <strong>{selected.length} selecionado{selected.length > 1 ? "s" : ""}: arraste ou toque na pasta</strong>
              <button onClick={() => setSelected([])}>Cancelar</button>
            </p>
            <div>
              {here && <button data-drop="root" className={overClass("root")} onClick={() => void move("item", selected, null)}>Tirar das pastas</button>}
              {folders.filter((f) => f.id !== here).map((f) => (
                <button key={f.id} data-drop={f.id} className={overClass(f.id)} onClick={() => tapFolder(f.id)}>{f.name}</button>
              ))}
            </div>
          </div>
        </>
      )}

      {ghost && <div className="fl-ghost" style={{ left: ghost.x, top: ghost.y }}>{ghost.label}</div>}

      {edit && (
        <div className="fl-veil" onClick={() => setEdit(null)}>
          <div className="fl-sheet" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={save}>
              <input value={name} autoFocus={!edit.id} placeholder="Nome: 4º semestre, Farmacologia…" onChange={(e) => setName(e.target.value)} />
              <div className="fl-tints">
                {TINTS.map((t) => (
                  <button type="button" key={t} aria-label={`Cor ${t}`} aria-pressed={t === color} style={{ background: t }} onClick={() => setColor(t)} />
                ))}
              </div>
              <button className="primary" type="submit" disabled={!name.trim()}>Salvar</button>
            </form>
            {edit.id && <button className="fl-delete" onClick={() => edit.id && void remove(edit.id)}>Apagar pasta (o conteúdo é mantido)</button>}
          </div>
        </div>
      )}
    </section>
  );
}
