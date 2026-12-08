"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Palette, SunMoon } from "lucide-react";
import { ART, coverSvg } from "./notebook-covers";

type Settings = {
  coverStyle?: string;
  coverVariant?: number;
  coverTitle?: string;
  coverYear?: string;
  theme?: "light" | "midnight";
  calendar?: { enabled?: boolean; color?: string; title?: string };
};
const covers = [
  { id: "paper", label: "Papel", css: "linear-gradient(135deg,#e9e1d3,#c9bba6)" },
  { id: "olive", label: "Oliva", css: "linear-gradient(135deg,#d7ddce,#879681)" },
  { id: "ink", label: "Tinta", css: "linear-gradient(135deg,#263849,#536879)" },
  { id: "clay", label: "Argila", css: "linear-gradient(135deg,#e6c9b8,#b87962)" },
  { id: "midnight", label: "Midnight", css: "linear-gradient(135deg,#172433,#34485d)" },
];
const colors = ["#526d62", "#7b8fa8", "#a87562", "#a18a55", "#776b91", "#bd7180"];
export default function NotebookPersonalization({ value, onChange }: { value: Settings; onChange: (next: Settings) => void }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const calendar = value.calendar ?? {};
  useEffect(() => {
    document.documentElement.dataset.notebookTheme = value.theme === "midnight" ? "midnight" : "light";
    return () => { delete document.documentElement.dataset.notebookTheme; };
  }, [value.theme]);
  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  }, [month]);
  const cover = covers.find((c) => c.id === value.coverStyle) ?? covers[0];
  const art = ART.find((a) => a.id === value.coverStyle);
  const variant = value.coverVariant ?? 0;
  const title = value.coverTitle ?? "Meu caderno";
  const year = value.coverYear ?? String(new Date().getFullYear());
  return <section className="nb-custom">
    <div className="nb-custom-head">
      <div><strong>Personalizar caderno</strong><small>Identidade visual, calendário e tema</small></div>
      <button type="button" className="secondary small-btn" onClick={() => setOpen((v) => !v)}>{open ? "Fechar" : "Personalizar"}</button>
    </div>
    {open && <div className="nb-custom-panel">
      <div className="nb-custom-label"><Palette size={15}/> Capas ilustradas</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(82px,1fr))", gap: 8 }}>
        {ART.map((a) => <button type="button" className="secondary" key={a.id} aria-pressed={value.coverStyle === a.id} onClick={() => onChange({ ...value, coverStyle: a.id, coverVariant: 0 })} style={{ padding: 4, fontSize: 12, outline: value.coverStyle === a.id ? "2px solid #c9788f" : "none" }}><span aria-hidden dangerouslySetInnerHTML={{ __html: coverSvg(a.id, 0, "", "", `t-${a.id}`) }}/>{a.label}</button>)}
      </div>
      {art && <>
        <div style={{ display: "flex", gap: 10, margin: "12px 0" }}>{art.v.map((v, i) => <button type="button" key={i} aria-label={`Cor ${i + 1}`} aria-pressed={variant === i} onClick={() => onChange({ ...value, coverVariant: i })} style={{ width: 32, height: 32, padding: 0, borderRadius: "50%", border: variant === i ? "3px solid #c9788f" : "1px solid #ccc", background: `linear-gradient(135deg,${v[0]},${v[1]})` }}/>)}</div>
        <div className="nb-calendar-config">
          <label>Título da capa<input value={title} maxLength={32} onChange={(e) => onChange({ ...value, coverTitle: e.target.value })}/></label>
          <label>Ano<input value={year} maxLength={4} inputMode="numeric" onChange={(e) => onChange({ ...value, coverYear: e.target.value })}/></label>
        </div>
      </>}
      <div className="nb-custom-label"><Palette size={15}/> Capas simples</div>
      <div className="nb-cover-options">{covers.map((c) => <button type="button" key={c.id} aria-pressed={value.coverStyle === c.id} onClick={() => onChange({ ...value, coverStyle: c.id })}><span style={{ background: c.css }}/>{c.label}</button>)}</div>
      <div className="nb-custom-label"><SunMoon size={15}/> Aparência deste caderno</div>
      <div className="nb-theme-options">
        <button type="button" aria-pressed={(value.theme ?? "light") === "light"} onClick={() => onChange({ ...value, theme: "light" })}>Claro</button>
        <button type="button" aria-pressed={value.theme === "midnight"} onClick={() => onChange({ ...value, theme: "midnight" })}>Midnight editorial</button>
      </div>
      <div className="nb-custom-label"><CalendarDays size={15}/> Calendário dentro do caderno</div>
      <label className="nb-calendar-toggle"><input type="checkbox" checked={calendar.enabled ?? false} onChange={(e) => onChange({ ...value, calendar: { ...calendar, enabled: e.target.checked } })}/> Mostrar calendário mensal</label>
      {calendar.enabled && <div className="nb-calendar-config">
        <label>Nome do calendário<input value={calendar.title ?? "Meu calendário"} onChange={(e) => onChange({ ...value, calendar: { ...calendar, title: e.target.value } })}/></label>
        <div className="nb-calendar-colors">{colors.map((c) => <button type="button" key={c} aria-label={`Cor ${c}`} aria-pressed={(calendar.color ?? colors[0]) === c} style={{ background: c }} onClick={() => onChange({ ...value, calendar: { ...calendar, color: c } })}/>)}</div>
        <div className="nb-calendar" style={{ "--nb-cal": calendar.color ?? colors[0] } as React.CSSProperties}>
          <header><strong>{calendar.title || "Meu calendário"}</strong><span><button type="button" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={16}/></button><b>{month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</b><button type="button" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={16}/></button></span></header>
          <div className="nb-calendar-grid">{["D","S","T","Q","Q","S","S"].map((d,i)=><b key={i}>{d}</b>)}{days.map((d,i)=><span key={i} className={d === new Date().getDate() && month.getMonth() === new Date().getMonth() && month.getFullYear() === new Date().getFullYear() ? "today" : ""}>{d ?? ""}</span>)}</div>
        </div>
      </div>}
    </div>}
    {art
      ? <div role="img" aria-label={`Capa ${art.label}: ${title} ${year}`} style={{ width: "min(220px, 70%)", margin: "12px auto" }} dangerouslySetInnerHTML={{ __html: coverSvg(art.id, variant, title, year, "preview") }}/>
      : <div className={`nb-cover-preview ${value.theme === "midnight" ? "midnight" : ""}`} style={{ background: cover.css }}><span>MEDNOTES · CADERNO</span><strong>{cover.label}</strong></div>}
  </section>;
}
