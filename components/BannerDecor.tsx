"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import "./banner-decor.css";

export type Decor = { id: string; k: string; x: number; y: number; s: number; t?: string };

const gold = { fill: "#d9b36c", stroke: "#a67f3d", strokeWidth: 0.8 };
const CHARMS: Record<string, { label: string; art: ReactNode }> = {
  key: { label: "Chave", art: <path {...gold} fillRule="evenodd" d="M16 2a8 8 0 0 1 2 15.7V26h5v3h-5v2h4v3h-4v4h-4V17.7A8 8 0 0 1 16 2Zm0 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" /> },
  heart: { label: "Coração", art: <><circle cx="16" cy="5" r="3" fill="none" stroke="#a67f3d" strokeWidth="1.6" /><path fill="#eaa3b6" stroke="#a67f3d" d="M16 34C2 24 3 12 10 11c3 0 5 2 6 4 1-2 3-4 6-4 7 1 8 13-6 23Z" /></> },
  bow: { label: "Laço", art: <path fill="#f2b8c6" stroke="#b9687d" d="M16 14C9 4 1 7 3 14s8 6 13 0c5 6 11 7 13 0S23 4 16 14Zm-2 2-7 16 6-3 3-12Zm4 0 7 16-6-3-3-12Z" /> },
  star: { label: "Estrela", art: <path {...gold} d="m16 6 4 9 10 1-7.500 7 2 10-8.500-5-8.500 5 2-10L2 16l10-1Z" /> },
  pearls: { label: "Pérolas", art: <g fill="#fffaf3" stroke="#cdbba6"><circle cx="16" cy="6" r="4" /><circle cx="16" cy="15" r="4.500" /><circle cx="16" cy="25" r="5" /><circle cx="16" cy="35" r="3.500" /></g> },
};

// Letra da capa Veludo: se comporta como um adesivo (toque, arraste, redimensione) sem abrir o modo de ajuste.
const LETTER: Decor = { id: "letra", k: "initial", x: 50, y: 50, s: 1.8 };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function BannerDecor({ items, title, editing, onChange, children }: { items: Decor[]; title: string; editing: boolean; onChange: (next: Decor[]) => void; children: ReactNode }) {
  const [live, setLive] = useState<Decor[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState<string | null>(null);
  const [snap, setSnap] = useState(false);
  const [velvet, setVelvet] = useState(false);
  const liveRef = useRef<Decor[] | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const points = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ x: number; y: number; d: number; item: Decor; w: number; h: number; resize: boolean; moved: boolean } | null>(null);
  const lastTap = useRef<{ id: string; t: number } | null>(null);
  const snapRef = useRef(false);
  const all = (src: Decor[]) => (velvet && !src.some((i) => i.k === "initial") ? [...src, LETTER] : src);
  const list = all(live ?? items);

  const set = (next: Decor[] | null) => { liveRef.current = next; setLive(next); };
  const patch = (id: string, p: Partial<Decor>) => set(all(liveRef.current ?? items).map((i) => (i.id === id ? { ...i, ...p } : i)));
  const commit = () => { if (liveRef.current) onChange(liveRef.current); set(null); };
  const spread = () => { const [a, b] = [...points.current.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const setSnapped = (on: boolean) => {
    if (snapRef.current === on) return;
    snapRef.current = on;
    setSnap(on);
    if (on) navigator.vibrate?.(8);
  };
  const maxScale = (k: string) => (k === "initial" ? 5 : 3);

  // A capa Veludo é a única que desenha uma letra sozinha no banner.
  useIsoLayoutEffect(() => {
    const texts = layer.current?.parentElement?.querySelectorAll("svg text");
    setVelvet(!!texts && Array.from(texts).some((t) => t.textContent?.length === 1));
  });

  // Encolhe qualquer enfeite que não caiba no banner: o título nunca fica cortado, nem quando a altura do banner muda.
  const fit = () => {
    const L = layer.current;
    if (!L) return;
    const bw = L.clientWidth, bh = L.clientHeight;
    if (!bw || !bh) return;
    L.querySelectorAll<HTMLElement>(".bd-item").forEach((el) => {
      el.style.setProperty("--fit", "1");
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      el.style.setProperty("--fit", String(Math.round(Math.min(1, (bw * 0.96) / w, (bh * 0.94) / h) * 1000) / 1000));
    });
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useIsoLayoutEffect(() => { fit(); });
  useEffect(() => {
    const L = layer.current;
    if (!L) return;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => fitRef.current()) : null;
    ro?.observe(L);
    void document.fonts?.ready.then(() => fitRef.current());
    return () => ro?.disconnect();
  }, []);
  useEffect(() => { if (!editing) { setOpen(false); setTyping(null); setSelected(null); } }, [editing]);
  // Tocar fora do item selecionado conclui.
  useEffect(() => {
    if (!selected) return;
    const out = (e: Event) => { if (!(e.target as Element).closest(".bd-item")) setSelected(null); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [selected]);

  const active = (k: string) => editing || k === "initial";

  const begin = (e: PointerEvent<HTMLElement>, item: Decor) => {
    if (!active(item.k)) return;
    e.stopPropagation();
    const target = e.target as HTMLElement;
    if (target.tagName === "INPUT") return;
    if (target.dataset.del) {
      onChange((liveRef.current ?? items).filter((i) => i.id !== item.id));
      set(null);
      setSelected(null);
      return;
    }
    // Dois toques no texto: edita ali mesmo.
    const now = Date.now();
    if (!CHARMS[item.k] && lastTap.current?.id === item.id && now - lastTap.current.t < 320) {
      lastTap.current = null;
      setSelected(item.id);
      setTyping(item.id);
      return;
    }
    lastTap.current = { id: item.id, t: now };
    if (typing && typing !== item.id) setTyping(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setSelected(item.id);
    setOpen(false);
    const el = e.currentTarget.closest<HTMLElement>(".bd-item")!;
    const box = layer.current!;
    start.current = { x: e.clientX, y: e.clientY, d: spread(), item: all(liveRef.current ?? items).find((i) => i.id === item.id)!, w: box.clientWidth - el.offsetWidth, h: box.clientHeight - el.offsetHeight, resize: !!target.dataset.resize, moved: false };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const g = start.current;
    if (!g || !points.current.has(e.pointerId)) return;
    e.stopPropagation();
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) { g.moved = true; lastTap.current = null; }
    if (points.current.size > 1) patch(g.item.id, { s: clamp((g.item.s * spread()) / (g.d || spread()), 0.4, maxScale(g.item.k)) });
    else if (g.resize) patch(g.item.id, { s: clamp(g.item.s + (dx + dy) / 60, 0.4, maxScale(g.item.k)) });
    else {
      let x = clamp(g.item.x + (dx / Math.max(1, g.w)) * 100, 0, 100);
      const y = clamp(g.item.y + (dy / Math.max(1, g.h)) * 100, 0, 100);
      // Encaixa no centro com uma vibradinha; pingentes "penduram" na borda de cima.
      const centered = Math.abs(x - 50) < 2.5;
      if (centered) x = 50;
      setSnapped(centered);
      patch(g.item.id, { x, y: CHARMS[g.item.k] && y < 7 ? 0 : y });
    }
  };
  const end = (e: PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    points.current.delete(e.pointerId);
    if (!points.current.size) { start.current = null; setSnapped(false); commit(); }
  };
  const add = (k: string) => {
    const id = `${k}-${Date.now()}`;
    onChange([...items, { id, k, x: k === "title" ? 50 : k === "initial" ? 92 : 25 + (items.length % 4) * 14, y: k === "initial" ? 85 : CHARMS[k] ? 0 : 50, s: 1 }]);
    setSelected(id);
    setOpen(false);
  };
  const text = (i: Decor) => i.t ?? (i.k === "title" ? title : title.trim().charAt(0).toUpperCase());

  return (
    <div className={`bd-wrap${list.some((i) => i.k === "title") ? " has-title" : ""}${velvet ? " velvet" : ""}`}>
      {children}
      <div className="bd-layer" ref={layer}>
        {snap && <i className="bd-guide" />}
        {list.map((i) => (
          <div key={i.id} className={`bd-item bd-${CHARMS[i.k] ? "charm" : i.k}${active(i.k) ? " on" : ""}${active(i.k) && selected === i.id ? " sel" : ""}`}
            style={{ left: `${i.x}%`, top: `${i.y}%`, transform: `translate(-${i.x}%, -${i.y}%)`, ["--s" as string]: i.s }}
            onPointerDown={(e) => begin(e, i)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            {CHARMS[i.k] ? <svg viewBox="0 0 32 40" aria-label={CHARMS[i.k].label}>{CHARMS[i.k].art}</svg>
              : <span>{typing === i.id
                ? <input className="bd-inline" autoFocus aria-label="Texto" value={text(i)} maxLength={i.k === "title" ? 48 : 2} size={Math.max(1, text(i).length)}
                    onChange={(e) => patch(i.id, { t: e.target.value })}
                    onBlur={() => { commit(); setTyping(null); }}
                    onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                : text(i)}</span>}
            {active(i.k) && selected === i.id && !(velvet && i.k === "initial") && <b className="bd-del" data-del="1" aria-label="Remover">×</b>}
            {active(i.k) && selected === i.id && <b className="bd-grip" data-resize="1" aria-label="Redimensionar">⤡</b>}
          </div>
        ))}
      </div>
      {editing && (
        <div className="bd-fab">
          <button type="button" className="bd-fab-btn" aria-label="Adicionar enfeite" aria-expanded={open} onClick={() => setOpen((o) => !o)}>+</button>
          {open && (
            <div className="bd-pop">
              {!items.some((i) => i.k === "title") && <button type="button" aria-label="Adicionar título" onClick={() => add("title")}>Aa</button>}
              {!velvet && !items.some((i) => i.k === "initial") && <button type="button" aria-label="Adicionar inicial" onClick={() => add("initial")}>D</button>}
              {Object.entries(CHARMS).map(([k, c]) => <button type="button" key={k} aria-label={`Adicionar ${c.label}`} onClick={() => add(k)}><svg viewBox="0 0 32 40">{c.art}</svg></button>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
