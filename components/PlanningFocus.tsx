"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { StudyTask } from "@/lib/types";
import "./planning-focus.css";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmt = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");

/** Atividades do planejamento desta disciplina: as atrasadas e as de hoje até domingo. */
export default function PlanningFocus({ subjectId, active }: { subjectId: string; active: boolean }) {
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [error, setError] = useState("");
  const now = new Date();
  const today = iso(now);
  const sunday = iso(addDays(now, (7 - now.getDay()) % 7));

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("study_tasks").select("*").eq("subject_id", subjectId)
      .gte("scheduled_date", iso(addDays(new Date(), -60))).order("scheduled_date").limit(500);
    if (error) return setError("Não foi possível carregar o planejamento.");
    setError("");
    setTasks((data ?? []) as StudyTask[]);
  }, [subjectId]);

  useEffect(() => {
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [load, active]);

  async function toggle(task: StudyTask) {
    const { error } = await supabase.from("study_tasks").update({ completed: !task.completed }).eq("id", task.id);
    if (error) return setError("Não foi possível salvar.");
    // avisa o calendário e esta lista para recarregarem
    document.dispatchEvent(new Event("visibilitychange"));
  }

  const late = tasks.filter((t) => !t.completed && t.scheduled_date < today);
  const week = tasks.filter((t) => t.scheduled_date >= today && t.scheduled_date <= sunday);

  const list = (title: string, items: StudyTask[]) => items.length > 0 && (
    <>
      <h3>{title} ({items.length})</h3>
      <ul>
        {items.map((t) => (
          <li key={t.id} className={t.completed ? "done" : ""}>
            <input type="checkbox" checked={t.completed} onChange={() => toggle(t)} aria-label={`Concluir ${t.title}`} />
            <Link href={`/planejamento?date=${t.scheduled_date}&task=${t.id}`}><strong>{t.title}</strong><small>{fmt(t.scheduled_date)} · {t.time_label}</small></Link>
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <section className="subject-widget pf">
      <h2>No planejamento</h2>
      {error && <p className="notice">{error}</p>}
      {list("Atrasadas", late)}
      {list("Esta semana", week)}
      {!error && late.length === 0 && week.length === 0 && <p className="pf-empty">Nada atrasado nem marcado até domingo.</p>}
      <Link className="pf-open" href="/planejamento">Abrir planejamento →</Link>
    </section>
  );
}
