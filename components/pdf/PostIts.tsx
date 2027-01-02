"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import HandPad from "./HandPad";
import { usePdfAnnotations } from "./usePdfAnnotations";
import { EMPTY, uid, type Note } from "./types";
import "./postits.css";

const clamp = (v: number, hi: number) => Math.min(hi, Math.max(0, v));

// Post-its sobre as páginas do PDF. Ficam salvos na mesma tabela das anotações, numa chave separada.
export default function PdfPostIts({ url, children }: { url: string; children: ReactNode }) {
  const ann = usePdfAnnotations(`${url}#postits`);
  const root = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<HTMLElement[]>([]);
  const [head, setHead] = useState<Element | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const scan = () => {
      const found = Array.from(el.querySelectorAll<HTMLElement>("[data-pdfpage]"));
      setPages((old) => (old.length === found.length && old.every((p, i) => p === found[i]) ? old : found));
      setHead(el.querySelector(".pdfnb-tools-head") ?? el.querySelector(".pdfdock-row"));
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  function save(page: number, id: string, patch: Partial<Note> | null) {
    const a = ann.get(page);
    const notes = patch ? a.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)) : a.notes.filter((n) => n.id !== id);
    ann.apply(page, { ...a, notes });
  }

  // Cria o post-it na página que está no meio do leitor.
  function add() {
    const box = root.current?.querySelector(".pdfnb-scroller")?.getBoundingClientRect();
    if (!box || !pages.length) return;
    const middle = box.top + box.height / 2;
    const dist = (p: HTMLElement) => {
      const r = p.getBoundingClientRect();
      return middle < r.top ? r.top - middle : middle > r.bottom ? middle - r.bottom : 0;
    };
    const target = pages.reduce((best, p) => (dist(p) < dist(best) ? p : best));
    const r = target.getBoundingClientRect();
    const page = Number(target.dataset.pdfpage);
    const a = ann.get(page);
    const note: Note = { id: uid(), x: 0.14, y: clamp((box.top + 40 - r.top) / r.height, 0.7), text: "", color: "#fde68a" };
    ann.apply(page, { ...a, notes: [...a.notes, note] });
  }

  return (
    <div ref={root}>
      {children}
      {head &&
        createPortal(
          ann.loadError ? (
            <button type="button" className="pdfnb-btn postit-add" onClick={ann.reload} title="Não foi possível carregar os post-its. Toque para tentar de novo.">
              Post-it: tentar de novo
            </button>
          ) : (
            <button type="button" className="pdfnb-btn postit-add" onClick={add} disabled={!ann.loaded}>
              {ann.loaded ? "＋ Post-it" : "Post-it…"}
            </button>
          ),
          head
        )}
      {pages.map((el) => {
        const page = Number(el.dataset.pdfpage);
        return (ann.pages[page] ?? EMPTY).notes.map((n) =>
          createPortal(<PostIt note={n} onChange={(p) => save(page, n.id, p)} read={() => ann.get(page).notes.find((x) => x.id === n.id)?.text ?? ""} />, el, n.id)
        );
      })}
    </div>
  );
}

function PostIt({ note, onChange, read }: { note: Note; onChange: (patch: Partial<Note> | null) => void; read: () => string }) {
  const [writing, setWriting] = useState(!note.text && !note.ro);
  const drag = useRef<{ x: number; y: number; nx: number; ny: number; w: number; h: number } | null>(null);

  return (
    <div
      className="postit"
      data-nopan
      style={{ left: `${note.x * 100}%`, top: `${note.y * 100}%` }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className="postit-head"
        onPointerDown={(e) => {
          if (note.ro || (e.target as HTMLElement).closest("button")) return;
          const r = e.currentTarget.closest("[data-pdfpage]")!.getBoundingClientRect();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, nx: note.x, ny: note.y, w: r.width, h: r.height };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) onChange({ x: clamp(d.nx + (e.clientX - d.x) / d.w, 0.9), y: clamp(d.ny + (e.clientY - d.y) / d.h, 0.95) });
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <span aria-hidden="true">⠿</span>
        {!note.ro && (
          <>
            <button type="button" onClick={() => setWriting((v) => !v)}>{writing ? "Fechar caneta" : "✍ Escrever"}</button>
            <button type="button" aria-label="Apagar post-it" onClick={() => window.confirm("Apagar este post-it?") && onChange(null)}>✕</button>
          </>
        )}
      </div>
      <textarea
        value={note.text}
        readOnly={note.ro}
        placeholder="Escreva com a caneta ou digite"
        rows={Math.max(2, note.text.split("\n").length)}
        onChange={(e) => onChange({ text: e.target.value })}
      />
      {writing && <HandPad auto onText={(t) => onChange({ text: [read(), t].filter(Boolean).join("\n") })} />}
    </div>
  );
}
