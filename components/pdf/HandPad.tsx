"use client";

import { useEffect, useRef, useState } from "react";
import { recognizeInk } from "../editor/ink-recognize";
import { loadHandwritingFonts } from "../editor/ink-text";
import { drawItems } from "./draw";
import { uid, type InkItem } from "./types";

// Área para escrever à mão no post-it; "Converter" devolve o texto reconhecido.
// Com `auto`, converte sozinho depois de uma pausa na escrita.
export default function HandPad({ onText, auto }: { onText: (text: string) => void; auto?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<InkItem[]>([]);
  const live = useRef<{ id: number; item: InkItem } | null>(null);
  const timer = useRef(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  function paint() {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const items = live.current ? [...strokes.current, live.current.item] : strokes.current;
    drawItems(ctx, items, c.width, c.height);
  }

  useEffect(() => {
    loadHandwritingFonts(() => {});
    const c = ref.current;
    if (!c) return;
    c.width = c.clientWidth;
    c.height = c.clientHeight;
    return () => window.clearTimeout(timer.current);
  }, []);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  function end() {
    if (!live.current) return;
    strokes.current.push(live.current.item);
    live.current = null;
    paint();
    if (auto) timer.current = window.setTimeout(() => void convert(), 1800);
  }

  function clear() {
    window.clearTimeout(timer.current);
    strokes.current = [];
    setMsg("");
    paint();
  }

  async function convert() {
    window.clearTimeout(timer.current);
    const c = ref.current;
    if (!c || !strokes.current.length) return;
    setBusy(true);
    setMsg("");
    try {
      // o reconhecedor espera x e y divididos pela LARGURA
      const k = c.height / c.width;
      const items = strokes.current.map((s) => ({ ...s, pts: s.pts.map((v, i) => (i % 2 ? v * k : v)) }));
      const { lines, failed } = await recognizeInk(items, c.width);
      if (!lines.length || failed) setMsg("Não consegui ler tudo. Sua escrita continua aqui.");
      else {
        onText(lines.map((l) => l.text).join("\n"));
        clear();
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Falha ao converter.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <canvas
        ref={ref}
        style={{ width: "100%", height: 160, touchAction: "none", background: "#fff", borderRadius: 8, display: "block" }}
        onPointerDown={(e) => {
          if (busy || live.current) return;
          window.clearTimeout(timer.current);
          e.currentTarget.setPointerCapture(e.pointerId);
          live.current = { id: e.pointerId, item: { id: uid(), kind: "ink", tool: "pen", color: "#1b2430", width: 0.008, pts: point(e) } };
          paint();
        }}
        onPointerMove={(e) => {
          if (live.current?.id !== e.pointerId) return;
          live.current.item.pts.push(...point(e));
          paint();
        }}
        onPointerUp={end}
        onPointerCancel={end}
      />
      <div style={{ display: "flex", gap: 6, marginTop: 4, alignItems: "center" }}>
        <button type="button" className="pdfnb-btn" disabled={busy} onClick={() => void convert()}>{busy ? "Convertendo…" : "Converter"}</button>
        <button type="button" className="pdfnb-btn" disabled={busy} onClick={clear}>Limpar</button>
        <span role="status" style={{ fontSize: 12 }}>{msg}</span>
      </div>
    </div>
  );
}
