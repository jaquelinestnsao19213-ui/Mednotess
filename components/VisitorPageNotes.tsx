"use client";

import { useEffect, useRef, useState } from "react";
import NoteCard from "./pdf/NoteCard";
import { uid, type Note, type NoteClip } from "./pdf/types";
import { sortNotes } from "@/lib/visitor-export";
import "@/app/shared-annotate.css";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const r4 = (v: number) => Math.round(v * 10000) / 10000;

// Comentários do visitante sobre a página: x é a fração da largura da folha e y é a distância do topo dividida pela largura
// (o mesmo jeito da escrita à mão), para acompanharem a folha em qualquer tamanho de tela.
export function readNotes(value: unknown): Note[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (n): n is Note =>
      !!n &&
      typeof n === "object" &&
      typeof (n as Note).id === "string" &&
      typeof (n as Note).x === "number" &&
      Number.isFinite((n as Note).x) &&
      typeof (n as Note).y === "number" &&
      Number.isFinite((n as Note).y) &&
      typeof (n as Note).text === "string" &&
      typeof (n as Note).color === "string"
  );
}

const hasImage = (n: Note) => !!n.html && /<img/i.test(n.html);

type Props = {
  notes: Note[];
  onChange: (next: Note[]) => void;
  placing: null | "blank" | "paste";
  clip: NoteClip | null;
  onCopy: (clip: NoteClip) => void;
  onPlaced: () => void;
  // Folha reduzida para caber na tela: onde ela começa e a largura que ocupa. Sem isso, a folha ocupa a largura toda.
  sheet?: { left: number; width: number } | null;
};

// Camada de comentários por cima da folha. Usa o mesmo cartão de comentário dos PDFs (negrito, colar com formatação, imagens,
// listas, link, copiar e duplicar). Fica fora da parte reduzida da folha, então o cartão mantém o tamanho legível.
export default function VisitorPageNotes({ notes, onChange, placing, clip, onCopy, onPlaced, sheet }: Props) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const drag = useRef<{ id: string; pid: number; sx: number; sy: number; x0: number; y0: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);

  useEffect(() => {
    const el = layerRef.current;
    if (!el) return;
    const update = () => setMeasured(el.clientWidth);
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  const left = sheet?.left ?? 0;
  const W = sheet?.width ?? measured;

  // Número de cada comentário (de cima para baixo): o mesmo da lista que vai no PDF e na cópia.
  const order = new Map(sortNotes(notes).map((n, i) => [n.id, i + 1] as const));

  // Comentário vazio é apagado ao fechar (como nos PDFs).
  function dropIfEmpty(id: string) {
    const n = notesRef.current.find((x) => x.id === id);
    if (n && !n.text.trim() && !hasImage(n)) changeRef.current(notesRef.current.filter((x) => x.id !== id));
  }

  function closeNote(id: string) {
    setOpenId(null);
    dropIfEmpty(id);
  }

  function toggle(id: string) {
    if (openId === id) return closeNote(id);
    if (openId) dropIfEmpty(openId);
    setOpenId(id);
  }

  function patch(id: string, p: Partial<Note>) {
    changeRef.current(notesRef.current.map((x) => (x.id === id ? { ...x, ...p } : x)));
  }

  function remove(id: string) {
    setOpenId(null);
    changeRef.current(notesRef.current.filter((x) => x.id !== id));
  }

  function duplicate(id: string) {
    const src = notesRef.current.find((x) => x.id === id);
    if (!src || !W) return;
    const copy: Note = { ...src, id: uid(), x: r4(clamp01(src.x + 0.04)), y: r4(src.y + 44 / W) };
    changeRef.current([...notesRef.current, copy]);
    setOpenId(null);
  }

  // Toque na folha com o modo "Comentar" (ou "Colar") ligado: cria o comentário ali e já abre para escrever.
  function place(e: React.MouseEvent<HTMLDivElement>) {
    const el = layerRef.current;
    if (!el || !W) return;
    const r = el.getBoundingClientRect();
    const x = clamp01((e.clientX - r.left - left) / W);
    const y = Math.max(0, (e.clientY - r.top) / W);
    const base: Note = { id: uid(), x: r4(x), y: r4(y), text: "", color: "#fde68a" };
    const note: Note =
      placing === "paste" && clip
        ? { ...base, text: clip.text, html: clip.html, color: clip.color, w: clip.w, h: clip.h, fs: clip.fs }
        : base;
    if (openId) dropIfEmpty(openId);
    changeRef.current([...notesRef.current, note]);
    setOpenId(note.id);
    onPlaced();
  }

  // Arrastar o emblema muda o comentário de lugar.
  function onPinDown(e: React.PointerEvent<HTMLButtonElement>, n: Note) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: n.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, x0: n.x, y0: n.y, moved: false };
    justDragged.current = false;
  }

  function onPinMove(e: React.PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.pid !== e.pointerId || !W) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
    d.moved = true;
    justDragged.current = true;
    patch(d.id, { x: r4(clamp01(d.x0 + (e.clientX - d.sx) / W)), y: r4(Math.max(0, d.y0 + (e.clientY - d.sy) / W)) });
  }

  function onPinUp(e: React.PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.pid !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    // o clique que vem logo depois de arrastar não abre nem fecha o comentário
    window.setTimeout(() => {
      justDragged.current = false;
    }, 0);
  }

  return (
    <div ref={layerRef} className="vnotes" data-nopan="">
      {W > 0 &&
        notes.map((n) => {
          const open = openId === n.id;
          return (
            <div key={n.id}>
              <button
                type="button"
                className="pdfnote-pin"
                style={{ left: left + n.x * W, top: n.y * W, background: n.color }}
                aria-label={`Comentário ${order.get(n.id)}: abrir (arraste para mover)`}
                title="Toque para abrir • arraste para mover"
                onPointerDown={(e) => onPinDown(e, n)}
                onPointerMove={onPinMove}
                onPointerUp={onPinUp}
                onPointerCancel={onPinUp}
                onClick={() => {
                  if (justDragged.current) return;
                  toggle(n.id);
                }}
              >
                <span aria-hidden="true">💬</span>
                <i className="vpin-n" aria-hidden="true">{order.get(n.id)}</i>
              </button>
              {open && (
                <div className="vnotes-card" style={{ left, top: n.y * W, width: W }} onPointerDown={(e) => e.stopPropagation()}>
                  <NoteCard
                    note={{ ...n, y: 0 }}
                    onPatch={(p) => patch(n.id, p)}
                    onDelete={() => remove(n.id)}
                    onClose={() => closeNote(n.id)}
                    onCopy={onCopy}
                    onDuplicate={() => duplicate(n.id)}
                  />
                </div>
              )}
            </div>
          );
        })}
      {placing && <div className="vnotes-place" onClick={place} role="button" tabIndex={-1} aria-label="Toque na página para colocar o comentário" />}
    </div>
  );
}
