"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Palette, SunMoon } from "lucide-react";
import { createPortal } from "react-dom";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ART, coverSvg } from "./notebook-covers";
import { CoverArt, MiniCalendar, defaultStyle } from "./NotebookCover";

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
  const calendar = value.calendar ?? {};
  useEffect(() => {
    document.documentElement.dataset.notebookTheme = value.theme === "midnight" ? "midnight" : "light";
    return () => { delete document.documentElement.dataset.notebookTheme; };
  }, [value.theme]);
  const { id } = useParams<{ id: string }>();
  // Capa e calendário ao lado do título: só nos cadernos (páginas principais).
  const [head, setHead] = useState<{ el: Element; name: string; marks: string[] } | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: page } = await supabase.from("pages").select("title,type,parent_id").eq("id", id).maybeSingle();
      if (!page || page.parent_id || (page.type !== "notebook" && page.type !== "page")) return;
      const { data: kids } = await supabase.from("pages").select("props").eq("parent_id", id);
      const el = document.querySelector(".titlebar");
      if (alive && el) setHead({ el, name: page.title, marks: (kids ?? []).map((k) => k.props?.date).filter(Boolean) as string[] });
    })();
    return () => { alive = false; };
  }, [id]);
  const style = value.coverStyle ?? (head ? defaultStyle(id) : "paper");
  const cover = covers.find((c) => c.id === style) ?? covers[0];
  const art = ART.find((a) => a.id === style);
  const variant = value.coverVariant ?? 0;
  const title = value.coverTitle ?? head?.name ?? "Meu caderno";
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
      <label className="nb-calendar-toggle"><input type="checkbox" checked={calendar.enabled ?? !!head} onChange={(e) => onChange({ ...value, calendar: { ...calendar, enabled: e.target.checked } })}/> Mostrar calendário mensal</label>
      {(calendar.enabled ?? !!head) && <div className="nb-calendar-config">
        <label>Nome do calendário<input value={calendar.title ?? "Meu calendário"} onChange={(e) => onChange({ ...value, calendar: { ...calendar, title: e.target.value } })}/></label>
        <div className="nb-calendar-colors">{colors.map((c) => <button type="button" key={c} aria-label={`Cor ${c}`} aria-pressed={(calendar.color ?? colors[0]) === c} style={{ background: c }} onClick={() => onChange({ ...value, calendar: { ...calendar, color: c } })}/>)}</div>
      </div>}
    </div>}
    {head ? <>
      {createPortal(<div className="nbc-side cover-side"><CoverArt id={id} visual={value} name={head.name} /></div>, head.el)}
      {(calendar.enabled ?? true) && createPortal(<div className="nbc-side cal-side"><MiniCalendar title={calendar.title || "Meu calendário"} color={calendar.color ?? colors[0]} marks={head.marks} /></div>, head.el)}
    </> : art
      ? <div role="img" aria-label={`Capa ${art.label}: ${title} ${year}`} style={{ width: "min(220px, 70%)", margin: "12px auto" }} dangerouslySetInnerHTML={{ __html: coverSvg(art.id, variant, title, year, "preview") }}/>
      : <div className={`nb-cover-preview ${value.theme === "midnight" ? "midnight" : ""}`} style={{ background: cover.css }}><span>MEDNOTES · CADERNO</span><strong>{cover.label}</strong></div>}
  </section>;
}
