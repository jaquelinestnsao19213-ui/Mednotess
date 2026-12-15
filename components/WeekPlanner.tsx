"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { StudyExam, StudyTask } from "@/lib/types";
import "./week-planner.css";

export type PagePlannerEvent = { id: string; topicId: string; date: string; title: string; kind: string };
type LocalEvent = { id: string; date: string; time: string; title: string; kind: string };
type Item = { key: string; date: string; time: string; title: string; kind: string; color: string; done?: boolean; task?: StudyTask; localId?: string; pageId?: string; href?: string };

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => new Date(`${s}T12:00:00`);
const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const fmt = (s: string) => parse(s).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");

function colorOf(kind: string) {
  const k = kind.toLocaleLowerCase();
  if (/prova|avalia|simulado/.test(k)) return "#d6456a";
  if (k.includes("revis")) return "#c99a2e";
  if (/prazo|entrega|trabalho/.test(k)) return "#6560b8";
  return "var(--wp-c)";
}

function readLocal(key: string): LocalEvent[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(raw) ? raw.filter((e) => e && e.id && e.date && e.title) : [];
  } catch {
    return [];
  }
}

/** Agenda da disciplina: um dia por vez, com tarefas, provas e aulas, e o que vem a seguir. */
export default function WeekPlanner({ subjectId, color, pageEvents, onOpenPage }: { subjectId: string; color: string; pageEvents: PagePlannerEvent[]; onOpenPage: (pageId: string) => void }) {
  const storageKey = `mednotes:week-events:${subjectId}`;
  const today = iso(new Date());
  const [day, setDay] = useState(today);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [exams, setExams] = useState<StudyExam[]>([]);
  const [local, setLocal] = useState<LocalEvent[]>([]);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [t, e, tp] = await Promise.all([
      supabase.from("study_tasks").select("*").eq("subject_id", subjectId).gte("scheduled_date", addDays(iso(new Date()), -60)).order("scheduled_date").limit(500),
      supabase.from("study_exams").select("*"),
      supabase.from("topics").select("id").eq("subject_id", subjectId),
    ]);
    if (t.error) setError("Não foi possível carregar as tarefas.");
    else setTasks((t.data ?? []) as StudyTask[]);
    const mine = new Set((tp.data ?? []).map((x) => x.id as string));
    setExams(((e.data ?? []) as StudyExam[]).filter((x) => x.topic_ids?.some((id) => mine.has(id))));
  }, [subjectId]);

  useEffect(() => {
    setLocal(readLocal(storageKey));
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [load, storageKey]);

  const items: Item[] = [
    ...tasks.map((t) => ({ key: t.id, date: t.scheduled_date, time: t.time_label === "Dia" ? "" : t.time_label, title: t.title, kind: t.topic || "Tarefa", color: colorOf(t.topic || ""), done: t.completed, task: t })),
    ...exams.map((e) => ({ key: e.id, date: e.exam_date, time: "", title: e.title, kind: "Prova", color: colorOf("prova"), href: "/avaliacoes" })),
    ...pageEvents.map((e) => ({ key: `p-${e.id}`, date: e.date, time: "", title: e.title, kind: e.kind, color: colorOf(e.kind), pageId: e.id })),
    ...local.map((e) => ({ key: e.id, date: e.date, time: e.time || "", title: e.title, kind: e.kind, color: colorOf(e.kind), localId: e.id })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.time || "99").localeCompare(b.time || "99"));

  const dayItems = items.filter((i) => i.date === day);
  const next = items.filter((i) => i.date > day && !i.done).slice(0, 4);
  const late = items.filter((i) => i.task && !i.done && i.date < today);
  const nextExam = items.find((i) => i.kind === "Prova" && i.date >= today);
  const daysToExam = nextExam ? Math.round((parse(nextExam.date).getTime() - parse(today).getTime()) / 86400000) : null;

  async function toggle(task: StudyTask) {
    const completed = !task.completed;
    setTasks((l) => l.map((x) => (x.id === task.id ? { ...x, completed } : x)));
    const { error } = await supabase.from("study_tasks").update({ completed }).eq("id", task.id);
    if (error) { setError("Não foi possível salvar."); void load(); }
  }

  async function remove(i: Item) {
    if (!window.confirm(`Excluir "${i.title}"?`)) return;
    if (i.localId) {
      const rest = local.filter((x) => x.id !== i.localId);
      setLocal(rest);
      try { window.localStorage.setItem(storageKey, JSON.stringify(rest)); } catch { /* sem armazenamento local */ }
      return;
    }
    const { error } = await supabase.from("study_tasks").delete().eq("id", i.key);
    if (error) setError("Não foi possível excluir.");
    else setTasks((l) => l.filter((x) => x.id !== i.key));
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    const { data, error } = await supabase.from("study_tasks").insert({ subject_id: subjectId, title: title.trim(), time_label: time || "Dia", scheduled_date: day }).select("*").single();
    if (error || !data) return setError("Não foi possível adicionar.");
    setTasks((l) => [...l, data as StudyTask]);
    setTitle("");
    setTime("");
  }

  const row = (i: Item, showDate = false) => {
    const text = <><strong>{i.title}</strong><small>{showDate ? `${fmt(i.date)} · ` : ""}{i.kind}</small></>;
    return (
      <li key={i.key} className={`ag-row ${i.done ? "done" : ""}`}>
        <i style={{ background: i.color }} />
        <time>{i.time.slice(0, 5) || "—"}</time>
        {i.pageId ? <button type="button" className="ag-main" onClick={() => onOpenPage(i.pageId!)}>{text}</button>
          : i.href ? <a className="ag-main" href={i.href}>{text}</a>
          : <div className="ag-main">{text}</div>}
        {i.task && <input type="checkbox" checked={i.task.completed} onChange={() => toggle(i.task!)} aria-label={`Concluir ${i.title}`} />}
        {(i.task || i.localId) && <button type="button" className="ag-del" aria-label={`Excluir ${i.title}`} onClick={() => remove(i)}>×</button>}
      </li>
    );
  };

  return (
    <section className="subject-widget ag" style={{ ["--wp-c" as string]: color }}>
      <header className="ag-head">
        <h2>{day === today ? "Hoje" : fmt(day)}</h2>
        <span>{dayItems.length} {dayItems.length === 1 ? "evento" : "eventos"}</span>
      </header>
      <div className="ag-nav">
        <button type="button" aria-label="Dia anterior" onClick={() => setDay(addDays(day, -1))}>‹</button>
        <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Escolher dia" />
        <button type="button" aria-label="Próximo dia" onClick={() => setDay(addDays(day, 1))}>›</button>
        {day !== today && <button type="button" onClick={() => setDay(today)}>Hoje</button>}
      </div>

      {daysToExam !== null && <p className="ag-exam">{nextExam!.title}: {daysToExam === 0 ? "é hoje" : daysToExam === 1 ? "amanhã" : `em ${daysToExam} dias`}</p>}
      {error && <p className="notice">{error}</p>}

      <div className="ag-body">
        {dayItems.length ? <ul>{dayItems.map((i) => row(i))}</ul> : <p className="ag-empty">Nada marcado para este dia.</p>}
        {day === today && late.length > 0 && <><h3>Atrasadas</h3><ul>{late.map((i) => row(i, true))}</ul></>}
        {next.length > 0 && <><h3>A seguir</h3><ul>{next.map((i) => row(i, true))}</ul></>}
      </div>

      <form className="ag-add" onSubmit={add}>
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Horário (opcional)" />
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Adicionar neste dia…" aria-label="Título" />
        <button type="submit" disabled={!title.trim()} aria-label="Adicionar">＋</button>
      </form>
    </section>
  );
}
