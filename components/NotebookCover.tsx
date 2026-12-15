"use client";

import { useEffect, useId, useState } from "react";
import { ART, coverSvg } from "./notebook-covers";
import { CUTE, cuteSvg } from "./cute-covers";
import { PREMIUM, premiumSvg } from "./premium-covers";
import "./notebook-cover.css";
import { useCoverFrame } from "./useCoverFrame";
import { hidePartsSvg, normHex, recolorSvg } from "./cover-edit";

// coverRecolor: cor original (#rrggbb) -> cor nova; coverHide: posições dos elementos do desenho que ficam escondidos.
export type CoverVisual = { coverStyle?: string; coverVariant?: number; coverTitle?: string; coverYear?: string; coverLetterSize?: number; coverLetterX?: number; coverLetterY?: number; coverRecolor?: Record<string, string>; coverHide?: number[] };

const SIMPLE: Record<string, string> = { paper: "#e9e1d3,#c9bba6", olive: "#d7ddce,#879681", ink: "#263849,#536879", clay: "#e6c9b8,#b87962", midnight: "#172433,#34485d" };

// Sem capa escolhida: cada caderno ganha sempre a mesma capa ilustrada.
export const defaultStyle = (id: string) => ART[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % ART.length].id;

// Capas cuja letra grande pode ser movida e redimensionada no banner.
export const hasMonogram = (style: string) => style === "veludo" || style === "pm-elegant";

// SVG da capa antes de qualquer edição de cor ou de elementos.
function baseCoverSvg(id: string, visual: CoverVisual | undefined, name: string, uid: string): string {
  const style = visual?.coverStyle;
  const draw = style?.startsWith("pm-") ? premiumSvg : CUTE.some((c) => c.id === style) ? cuteSvg : coverSvg;
  let svg = draw(style ?? defaultStyle(id), visual?.coverVariant ?? 0, visual?.coverTitle ?? name, visual?.coverYear ?? String(new Date().getFullYear()), uid, visual?.coverLetterSize);
  // Posição escolhida para a letra grande (o primeiro texto de um só caractere).
  if (hasMonogram(style ?? defaultStyle(id))) svg = svg.replace(/<text ([^>]*)>(.)<\/text>/u, `<text $1 transform="translate(${Number(visual?.coverLetterX) || 0} ${Number(visual?.coverLetterY) || 0})">$2</text>`);
  return svg;
}

// Para o editor do banner: o desenho original da capa (vazio nas capas lisas, que não têm desenho).
export function coverSvgOf(id: string, visual: CoverVisual | undefined, name: string): string {
  const style = visual?.coverStyle;
  if (style && SIMPLE[style]) return "";
  return baseCoverSvg(id, visual, name, "edit");
}

export function CoverArt({ id, visual, name, photo }: { id: string; visual?: CoverVisual; name: string; photo?: string | null }) {
  // Id único por cópia: a capa escondida não pode quebrar a estampa do banner.
  const uid = `n${id}${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const style = visual?.coverStyle;
  const frame = useCoverFrame();
  if (!style && photo) return <div className="nbc-art" role="img" aria-label={`Capa de ${name}`} style={{ backgroundImage: `url("${photo}")` }} />;
  if (style && SIMPLE[style]) return <div className="nbc-art" style={{ background: `linear-gradient(135deg,${SIMPLE[style]})` }} />;
  const svg = hidePartsSvg(recolorSvg(baseCoverSvg(id, visual, name, uid), visual?.coverRecolor), visual?.coverHide);
  // Cor da própria capa ao redor do desenho quando ela é afastada com a pinça.
  const found = [...ART, ...PREMIUM].find((a) => a.id === (style ?? defaultStyle(id)))?.v[visual?.coverVariant ?? 0];
  const colors = found?.map((c) => visual?.coverRecolor?.[normHex(c)] ?? c);
  return <div ref={frame} className="nbc-art" style={colors && { background: `linear-gradient(135deg,${colors[0]},${colors[1]})` }} role="img" aria-label={`Capa de ${name}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function MiniCalendar({ title, color, marks, selectedDate, onSelect }: { title: string; color: string; marks: string[]; selectedDate?: string | null; onSelect?: (date: string) => void }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const y = month.getFullYear(), m = month.getMonth();
  const days = [...Array(month.getDay()).fill(null), ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1)];
  const iso = (d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const today = new Date().toDateString();
  return (
    <div className="nbc-cal" style={{ "--nb-cal": color } as React.CSSProperties}>
      <strong>{title}</strong>
      <header>
        <button type="button" aria-label="Mês anterior" onClick={() => setMonth(new Date(y, m - 1, 1))}>‹</button>
        <b>{month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</b>
        <button type="button" aria-label="Próximo mês" onClick={() => setMonth(new Date(y, m + 1, 1))}>›</button>
      </header>
      <div className="nbc-grid">
        {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <b key={i}>{d}</b>)}
        {days.map((d, i) => (
          <button type="button" key={`${m}-${i}`} disabled={!d || !onSelect} onClick={() => d && onSelect?.(iso(d))} aria-pressed={!!d && selectedDate === iso(d)} className={d ? `${new Date(y, m, d).toDateString() === today ? "today" : ""} ${marks.includes(iso(d)) ? "mark" : ""} ${selectedDate === iso(d) ? "selected" : ""}` : ""}>{d}</button>
        ))}
      </div>
    </div>
  );
}


export function PlannerChecklist({ subjectId }: { subjectId: string }) {
  const [items, setItems] = useState<{ id: string; text: string; done: boolean }[]>([]);
  const [draft, setDraft] = useState("");
  const storageKey = `mednotes:planner-checklist:${subjectId}`;
  useEffect(() => {
    try { setItems(JSON.parse(window.localStorage.getItem(storageKey) || "[]")); } catch { setItems([]); }
  }, [storageKey]);
  const save = (next: typeof items) => {
    setItems(next);
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* armazenamento local indisponível */ }
  };
  return <section className="subject-widget subject-checklist">
    <div className="subject-widget-heading"><div><span className="subject-eyebrow">PEQUENOS PASSOS</span><h2>Foco da semana</h2></div></div>
    <form className="subject-checklist-add" onSubmit={(e) => { e.preventDefault(); const text = draft.trim(); if (!text) return; save([...items, { id: `${Date.now()}-${text}`, text, done: false }]); setDraft(""); }}>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Adicionar prioridade..." aria-label="Nova prioridade" />
      <button type="submit" disabled={!draft.trim()}>＋</button>
    </form>
    <ul>{items.map((item) => <li key={item.id}><label><input type="checkbox" checked={item.done} onChange={(e) => save(items.map((x) => x.id === item.id ? { ...x, done: e.target.checked } : x))}/><span className={item.done ? "done" : ""}>{item.text}</span></label><button aria-label={`Excluir ${item.text}`} onClick={() => save(items.filter((x) => x.id !== item.id))}>×</button></li>)}</ul>
    {items.length === 0 && <p>Suas prioridades aparecem aqui. Comece adicionando uma tarefa.</p>}
  </section>;
}
