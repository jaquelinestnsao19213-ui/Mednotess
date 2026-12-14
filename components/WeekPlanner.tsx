"use client";

import { useMemo, useState } from "react";
import "./week-planner.css";

type Kind = "Aula" | "Prova" | "Revisão" | "Prazo";
const KINDS: Kind[] = ["Aula", "Prova", "Revisão", "Prazo"];
const KIND_CLASS: Record<Kind, string> = { Aula: "k-aula", Prova: "k-prova", "Revisão": "k-revisao", Prazo: "k-prazo" };

type CustomEvent = { id: string; date: string; time: string; title: string; kind: Kind };
export type PagePlannerEvent = { id: string; topicId: string; date: string; title: string; kind: string };
type Item = { key: string; date: string; time: string; title: string; kind: Kind; custom: boolean; pageId?: string };

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => new Date(`${s}T12:00:00`);
const startOfWeek = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - x.getDay()); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const short = (d: Date) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");

function toKind(raw: string): Kind {
  const k = raw.toLocaleLowerCase();
  if (k.includes("prova") || k.includes("avalia")) return "Prova";
  if (k.includes("revis")) return "Revisão";
  if (k.includes("prazo") || k.includes("entrega")) return "Prazo";
  return "Aula";
}

function readCustom(key: string): CustomEvent[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(raw) ? raw.filter((e) => e && typeof e.id === "string" && typeof e.date === "string" && typeof e.title === "string").map((e) => ({ id: e.id, date: e.date, time: typeof e.time === "string" ? e.time : "", title: e.title, kind: KINDS.includes(e.kind) ? e.kind : "Aula" })) : [];
  } catch {
    return [];
  }
}

/** Calendário da disciplina: semana por padrão, mês quando quiser. Eventos próprios podem ser adicionados e excluídos a qualquer momento. */
export default function WeekPlanner({ subjectId, color, pageEvents, onOpenPage }: { subjectId: string; color: string; pageEvents: PagePlannerEvent[]; onOpenPage: (pageId: string) => void }) {
  const storageKey = `mednotes:week-events:${subjectId}`;
  const [mode, setMode] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState(() => new Date());
  const [custom, setCustom] = useState<CustomEvent[]>(() => (typeof window === "undefined" ? [] : readCustom(storageKey)));
  const [adding, setAdding] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [kind, setKind] = useState<Kind>("Aula");

  const save = (next: CustomEvent[]) => {
    setCustom(next);
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* armazenamento local indisponível */ }
  };

  const byDate = useMemo(() => {
    const list: Item[] = [
      ...pageEvents.map((e) => ({ key: `p-${e.id}`, date: e.date, time: "", title: e.title, kind: toKind(e.kind), custom: false, pageId: e.id })),
      ...custom.map((e) => ({ key: e.id, date: e.date, time: e.time, title: e.title, kind: e.kind, custom: true })),
    ];
    const map = new Map<string, Item[]>();
    for (const it of list) map.set(it.date, [...(map.get(it.date) ?? []), it]);
    for (const arr of map.values()) arr.sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99") || a.title.localeCompare(b.title));
    return map;
  }, [pageEvents, custom]);

  const todayIso = iso(new Date());
  const weekStart = startOfWeek(anchor);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const y = anchor.getFullYear(), m = anchor.getMonth();
  const first = new Date(y, m, 1);
  const monthCells = [...Array(first.getDay()).fill(null), ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1)] as (number | null)[];

  const go = (dir: -1 | 1) => setAnchor(mode === "week" ? addDays(anchor, dir * 7) : new Date(y, m + dir, 1));
  const label = mode === "week" ? `${short(weekDays[0])} – ${short(weekDays[6])}` : anchor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  function openAdd(date: string) {
    setAdding(date);
    setTitle("");
    setTime("");
    setKind("Aula");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || !adding) return;
    save([...custom, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, date: adding, time, title: clean, kind }]);
    setAdding(null);
    setTitle("");
    setTime("");
  }

  return (
    <section className="subject-widget wp" style={{ ["--wp-c" as string]: color }}>
      <div className="subject-widget-heading"><div><span className="subject-eyebrow">ORGANIZAÇÃO</span><h2>Meu calendário</h2></div></div>

      <div className="wp-top">
        <button type="button" className="wp-nav" aria-label={mode === "week" ? "Semana anterior" : "Mês anterior"} onClick={() => go(-1)}>‹</button>
        <strong className="wp-title">{label}</strong>
        <button type="button" className="wp-nav" aria-label={mode === "week" ? "Próxima semana" : "Próximo mês"} onClick={() => go(1)}>›</button>
      </div>

      <div className="wp-seg" role="group" aria-label="Tipo de visualização">
        <button type="button" className={mode === "week" ? "on" : ""} aria-pressed={mode === "week"} onClick={() => setMode("week")}>Semana</button>
        <button type="button" className={mode === "month" ? "on" : ""} aria-pressed={mode === "month"} onClick={() => setMode("month")}>Mês</button>
      </div>

      <div className="wp-legend">
        {KINDS.map((k) => <span key={k}><i className={KIND_CLASS[k]} />{k}</span>)}
        <button type="button" className="wp-today" onClick={() => setAnchor(new Date())}>Hoje</button>
      </div>

      {mode === "week" ? (
        <div className="wp-week">
          {weekDays.map((d) => {
            const date = iso(d);
            const items = byDate.get(date) ?? [];
            return (
              <div key={date} className={`wp-day ${date === todayIso ? "today" : ""}`}>
                <div className="wp-dn"><small>{d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "").toUpperCase()}</small><b>{d.getDate()}</b></div>
                <div className="wp-evs">
                  {items.map((it) => (
                    <div key={it.key} className="wp-ev">
                      <i className={KIND_CLASS[it.kind]} />
                      {it.pageId ? (
                        <button type="button" className="wp-ev-main" onClick={() => onOpenPage(it.pageId!)}>
                          <strong>{it.title}</strong><small>{it.kind} · abrir página</small>
                        </button>
                      ) : (
                        <div className="wp-ev-main"><strong>{it.title}</strong><small>{it.time ? `${it.time} · ` : ""}{it.kind}</small></div>
                      )}
                      {it.custom && <button type="button" className="wp-del" aria-label={`Excluir ${it.title}`} onClick={() => save(custom.filter((x) => x.id !== it.key))}>×</button>}
                    </div>
                  ))}
                  {items.length === 0 && adding !== date && <span className="wp-free">Livre</span>}
                  {adding === date ? (
                    <form className="wp-form" onSubmit={submit}>
                      <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Novo evento…" aria-label="Título do evento" />
                      <div className="wp-form-row">
                        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Horário (opcional)" />
                        {KINDS.map((k) => <button type="button" key={k} className={`wp-kind ${kind === k ? "on" : ""}`} aria-pressed={kind === k} onClick={() => setKind(k)}><i className={KIND_CLASS[k]} />{k}</button>)}
                      </div>
                      <div className="wp-form-row">
                        <button type="submit" className="wp-save" disabled={!title.trim()}>Salvar</button>
                        <button type="button" className="wp-cancel" onClick={() => setAdding(null)}>Cancelar</button>
                      </div>
                    </form>
                  ) : (
                    <button type="button" className="wp-add" aria-label={`Adicionar evento em ${short(d)}`} onClick={() => openAdd(date)}>＋</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="wp-month">
          <div className="wp-dow">{["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <b key={i}>{d}</b>)}</div>
          <div className="wp-grid">
            {monthCells.map((d, i) => {
              if (!d) return <span key={`e${i}`} />;
              const date = iso(new Date(y, m, d));
              const kinds = [...new Set((byDate.get(date) ?? []).map((it) => it.kind))];
              const inWeek = date >= iso(weekStart) && date <= iso(weekDays[6]);
              return (
                <button type="button" key={date} className={`wp-cell ${date === todayIso ? "today" : ""} ${inWeek ? "inweek" : ""}`} aria-label={`Abrir semana de ${d} de ${anchor.toLocaleDateString("pt-BR", { month: "long" })}`} onClick={() => { setAnchor(parse(date)); setMode("week"); }}>
                  {d}
                  <span className="wp-dots">{kinds.map((k) => <i key={k} className={KIND_CLASS[k]} />)}</span>
                </button>
              );
            })}
          </div>
          <p className="wp-hint">Toque num dia para abrir a semana dele.</p>
        </div>
      )}
    </section>
  );
}
