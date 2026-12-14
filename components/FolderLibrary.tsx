"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CoverArt, type CoverVisual } from "@/components/NotebookCover";
import "./folder-library.css";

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
type Sheet = { mode: "new" } | { mode: "edit"; target: Target };

const TINTS = ["#123c39", "#3f6f68", "#d9c9bd", "#dca6ad", "#1f1c1c"];

export default function FolderLibrary({ items }: { items: LibraryItem[] }) {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [places, setPlaces] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(TINTS[0]);
  const [ghost, setGhost] = useState<{ x: number; y: number; label: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const drag = useRef<(Target & { x: number; y: number; active: boolean; timer: number }) | null>(null);
  const blockClick = useRef(false);

  async function load() {
    const [f, p] = await Promise.all([
      supabase.from("library_folders").select("id,parent_id,name,color").order("created_at"),
      supabase.from("library_placements").select("page_id,folder_id"),
    ]);
    if (f.error || p.error) {
      setError("Para usar pastas, rode o schema26.sql no Supabase. Seus cadernos continuam aqui.");
      return;
    }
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

  // impede colocar uma pasta dentro dela mesma ou de uma subpasta dela
  function isInside(folderId: string | null, ancestor: string) {
    const seen = new Set<string>();
    while (folderId && !seen.has(folderId)) {
      if (folderId === ancestor) return true;
      seen.add(folderId);
      folderId = folders.find((f) => f.id === folderId)?.parent_id ?? null;
    }
    return false;
  }

  async function move(target: Target, dest: string | null) {
    if (target.kind === "folder" && dest && isInside(dest, target.id)) return;
    setError(null);
    const result =
      target.kind === "folder"
        ? await supabase.from("library_folders").update({ parent_id: dest }).eq("id", target.id)
        : dest
          ? await supabase.from("library_placements").upsert({ page_id: target.id, folder_id: dest }, { onConflict: "user_id,page_id" })
          : await supabase.from("library_placements").delete().eq("page_id", target.id);
    if (result.error) setError("Não foi possível mover. Tente de novo.");
    await load();
  }

  const moveRef = useRef(move);
  moveRef.current = move;

  useEffect(() => {
    const dropAt = (x: number, y: number) =>
      document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]")?.dataset.drop ?? null;
    const end = () => {
      if (drag.current) window.clearTimeout(drag.current.timer);
      drag.current = null;
      setGhost(null);
      setOver(null);
    };
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
        if (e.pointerType !== "mouse") return end(); // o dedo está rolando a tela
        window.clearTimeout(d.timer);
        d.active = true;
      }
      setGhost({ x: e.clientX, y: e.clientY, label: d.label });
      setOver(dropAt(e.clientX, e.clientY));
    };
    const onUp = (e: PointerEvent) => {
      const d = drag.current;
      if (d?.active) {
        blockClick.current = true;
        window.setTimeout(() => (blockClick.current = false), 60);
        const dest = dropAt(e.clientX, e.clientY);
        if (dest && dest !== d.id) void moveRef.current(d, dest === "root" ? null : dest);
      }
      end();
    };
    const stopScroll = (e: TouchEvent) => {
      if (drag.current?.active) e.preventDefault();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", end);
    window.addEventListener("touchmove", stopScroll, { passive: false });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("touchmove", stopScroll);
    };
  }, []);

  function handlers(target: Target) {
    return {
      onPointerDown: (e: React.PointerEvent) => {
        if (!ready || e.button !== 0 || (e.target as HTMLElement).closest(".fl-more")) return;
        const d = { ...target, x: e.clientX, y: e.clientY, active: false, timer: 0 };
        d.timer = window.setTimeout(() => {
          d.active = true;
          navigator.vibrate?.(15);
          setGhost({ x: d.x, y: d.y, label: d.label });
        }, 350);
        drag.current = d;
      },
      onClickCapture: (e: React.MouseEvent) => {
        if (blockClick.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
      onDragStart: (e: React.DragEvent) => e.preventDefault(),
    };
  }

  function openSheet(next: Sheet) {
    setSheet(next);
    const folder = next.mode === "edit" ? folders.find((f) => f.id === next.target.id) : undefined;
    setName(folder?.name ?? "");
    setColor(folder?.color ?? TINTS[0]);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean || !sheet) return;
    const result =
      sheet.mode === "new"
        ? await supabase.from("library_folders").insert({ name: clean, color, parent_id: here })
        : await supabase.from("library_folders").update({ name: clean, color }).eq("id", sheet.target.id);
    if (result.error) setError("Não foi possível salvar a pasta.");
    setSheet(null);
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
    setSheet(null);
    await load();
  }

  const here = folders.some((f) => f.id === current) ? current : null;
  const path: Folder[] = [];
  for (let f = folders.find((x) => x.id === here); f && !path.includes(f); f = folders.find((x) => x.id === f?.parent_id)) path.unshift(f);

  const q = query.trim().toLowerCase();
  const shownFolders = folders.filter((f) => (q ? f.name.toLowerCase().includes(q) : f.parent_id === here));
  const shownItems = items.filter((i) => (q ? i.title.toLowerCase().includes(q) : ((i.pageId && places[i.pageId]) || null) === here));
  const count = (id: string) => folders.filter((f) => f.parent_id === id).length + items.filter((i) => i.pageId && places[i.pageId] === id).length;

  return (
    <section className="fl">
      <div className="fl-bar">
        <input type="search" value={query} placeholder="Buscar cadernos e pastas" aria-label="Buscar" onChange={(e) => setQuery(e.target.value)} />
        {ready && <button className="primary" onClick={() => openSheet({ mode: "new" })}>{here ? "Nova subpasta" : "Nova pasta"}</button>}
      </div>
      {error && <p className="notice">{error}</p>}
      {here && (
        <nav className="fl-path">
          <button data-drop="root" className={over === "root" ? "is-over" : ""} onClick={() => open(null)}>Todos</button>
          {path.map((f) => (
            <button key={f.id} data-drop={f.id} className={over === f.id ? "is-over" : ""} onClick={() => open(f.id)}>{f.name}</button>
          ))}
        </nav>
      )}
      {ready && <p className="fl-hint">Segure e arraste para guardar em uma pasta.</p>}

      <div className="fl-grid">
        {shownFolders.map((f) => (
          <div key={f.id} className={`fl-card ${over === f.id ? "is-over" : ""}`} data-drop={f.id} {...handlers({ kind: "folder", id: f.id, label: f.name })}>
            <button className={`fl-folder ${f.color === "#d9c9bd" || f.color === "#dca6ad" ? "is-light" : ""}`} style={{ "--tint": f.color } as React.CSSProperties} onClick={() => open(f.id)} aria-label={`Abrir ${f.name}`}>
              <span>{count(f.id)}</span>
            </button>
            <div className="fl-label">
              <strong>{f.name}</strong>
              <button className="fl-more" aria-label={`Opções de ${f.name}`} onClick={() => openSheet({ mode: "edit", target: { kind: "folder", id: f.id, label: f.name } })}>⋮</button>
            </div>
          </div>
        ))}
      </div>

      <div className="fl-grid">
        {shownItems.map((i) => {
          const target: Target | null = i.pageId ? { kind: "item", id: i.pageId, label: i.title } : null;
          return (
            <div key={i.id} className="fl-card" {...(target ? handlers(target) : {})}>
              <Link href={i.href} className="nbc-book" draggable={false}>
                <CoverArt id={i.pageId ?? i.id} visual={i.visual} name={i.title} photo={i.photo} />
              </Link>
              <div className="fl-label">
                <strong>{i.title}</strong>
                {ready && target && <button className="fl-more" aria-label={`Mover ${i.title}`} onClick={() => openSheet({ mode: "edit", target })}>⋮</button>}
              </div>
            </div>
          );
        })}
      </div>
      {!shownFolders.length && !shownItems.length && <p className="empty">{q ? "Nada encontrado." : "Pasta vazia. Arraste cadernos para cá ou use ⋮ → Mover para."}</p>}

      {ghost && <div className="fl-ghost" style={{ left: ghost.x, top: ghost.y }}>{ghost.label}</div>}

      {sheet && (
        <div className="fl-veil" onClick={() => setSheet(null)}>
          <div className="fl-sheet" onClick={(e) => e.stopPropagation()}>
            {(sheet.mode === "new" || sheet.target.kind === "folder") && (
              <form onSubmit={save}>
                <input value={name} autoFocus={sheet.mode === "new"} placeholder="Nome: 4º semestre, Farmacologia…" onChange={(e) => setName(e.target.value)} />
                <div className="fl-tints">
                  {TINTS.map((t) => (
                    <button type="button" key={t} aria-label={`Cor ${t}`} aria-pressed={t === color} style={{ background: t }} onClick={() => setColor(t)} />
                  ))}
                </div>
                <button className="primary" type="submit" disabled={!name.trim()}>Salvar</button>
              </form>
            )}
            {sheet.mode === "edit" && (
              <>
                <p>Mover para</p>
                <div className="fl-dest">
                  <button onClick={() => { void move(sheet.target, null); setSheet(null); }}>Todos (fora das pastas)</button>
                  {folders
                    .filter((f) => sheet.target.kind === "item" || !isInside(f.id, sheet.target.id))
                    .map((f) => (
                      <button key={f.id} onClick={() => { void move(sheet.target, f.id); setSheet(null); }}>{f.name}</button>
                    ))}
                </div>
                {sheet.target.kind === "folder" && <button className="fl-delete" onClick={() => remove(sheet.target.id)}>Apagar pasta (o conteúdo é mantido)</button>}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
