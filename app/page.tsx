"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import HomeChat from "@/components/HomeChat";
import { supabase } from "@/lib/supabase";
import type { PageRow, StudyExam, StudyTask, Subject } from "@/lib/types";

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function monthStart(date: Date) { return new Date(date.getFullYear(), date.getMonth(), 1); }

function monthEnd(date: Date) { return new Date(date.getFullYear(), date.getMonth() + 1, 0); }

function mondayOf(date: Date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

export default function Dashboard() {
  const [subjects, setSubjects] = useState<Subject[] | null>(null);
  const [notebooks, setNotebooks] = useState<PageRow[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dueCount, setDueCount] = useState<number | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => monthStart(new Date()));
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => dateKey(new Date()));
  const [monthTasks, setMonthTasks] = useState<StudyTask[]>([]);
  const [exams, setExams] = useState<StudyExam[]>([]);

  useEffect(() => {
    const weekStart = mondayOf(new Date());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    // quantos itens de Revisões estão prontos (ignora erro: a tabela pode ainda não existir)
    void supabase
      .from("study_cards")
      .select("id", { count: "exact", head: true })
      .lte("due_at", new Date().toISOString())
      .then(({ count, error: countError }) => {
        if (!countError) setDueCount(count ?? 0);
      });

    (async () => {
      const [subjectResult, notebookResult, taskResult] = await Promise.all([
        supabase.from("subjects").select("*").order("position").order("created_at"),
        supabase
          .from("pages")
          .select("id,title,icon,type,parent_id,cover_url,content,props,position,created_at,updated_at")
          .eq("type", "notebook")
          .is("parent_id", null)
          .order("created_at", { ascending: true }),
        supabase
          .from("study_tasks")
          .select("*")
          .gte("scheduled_date", dateKey(weekStart))
          .lte("scheduled_date", dateKey(weekEnd))
          .order("time_label"),
      ]);

      if (subjectResult.error || notebookResult.error || taskResult.error) {
        setError("Não foi possível carregar seu espaço. Confira se as tabelas do app estão configuradas no Supabase.");
        setSubjects([]);
        return;
      }

      setSubjects((subjectResult.data ?? []) as Subject[]);
      setNotebooks((notebookResult.data ?? []) as PageRow[]);
      setTasks((taskResult.data ?? []) as StudyTask[]);
    })();
  }, []);

  useEffect(() => {
    const start = monthStart(calendarMonth);
    const end = monthEnd(calendarMonth);
    const startKey = dateKey(start);
    const endKey = dateKey(end);
    let active = true;
    void Promise.all([
      supabase.from("study_tasks").select("*").gte("scheduled_date", startKey).lte("scheduled_date", endKey).order("time_label"),
      supabase.from("study_exams").select("*").gte("exam_date", startKey).lte("exam_date", endKey).order("exam_date"),
    ]).then(([taskResult, examResult]) => {
      if (!active) return;
      setMonthTasks(taskResult.error ? [] : (taskResult.data ?? []) as StudyTask[]);
      setExams(examResult.error ? [] : (examResult.data ?? []) as StudyExam[]);
    });
    return () => { active = false; };
  }, [calendarMonth]);

  const today = dateKey(new Date());
  const todaysTasks = tasks
    .filter((task) => task.scheduled_date === today)
    .sort((a, b) => a.time_label.localeCompare(b.time_label));
  const weekStart = mondayOf(new Date());
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekTasks = tasks.filter((task) => task.scheduled_date >= dateKey(weekStart) && task.scheduled_date <= dateKey(weekEnd));
  const done = weekTasks.filter((task) => task.completed).length;
  const progress = weekTasks.length ? Math.round((done / weekTasks.length) * 100) : 0;
  const calendarOffset = (monthStart(calendarMonth).getDay() + 6) % 7;
  const calendarCells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1 - calendarOffset + index);
    return dateKey(date);
  });
  const selectedDayTasks = monthTasks.filter((task) => task.scheduled_date === selectedCalendarDate).sort((a, b) => a.time_label.localeCompare(b.time_label));
  const selectedDayExams = exams.filter((exam) => exam.exam_date === selectedCalendarDate);
  const upcomingExams = exams.filter((exam) => exam.exam_date >= today).slice(0, 4);
  const subjectNames = new Map((subjects ?? []).map((subject) => [subject.id, subject.name]));

  return (
    <div className="dashboard-page">
      <section className="welcome-card">
        <div className="welcome-copy">
          <span className="eyebrow">SEU ESPAÇO DE APRENDIZAGEM</span>
          <h1 className="display">Estude com mais clareza.</h1>
          <p>Suas anotações, disciplinas e planos de estudo em um só lugar.</p>
          <Link className="welcome-action" href="/planejamento">
            Organizar minha semana <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <span>✦</span>
          <i>✎</i>
          <b>◷</b>
        </div>
      </section>

      <HomeChat />
      {error && <p className="notice">{error}</p>}

      <section className="calendar-overview" aria-label="Calendário acadêmico">
        <div className="calendar-main-panel">
          <div className="calendar-panel-heading">
            <div><span className="eyebrow">VISÃO GERAL</span><h2>Seu calendário</h2><p>Um olhar sobre tarefas e avaliações do mês.</p></div>
            <div className="calendar-month-controls"><button type="button" aria-label="Mês anterior" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button><strong>{new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(calendarMonth)}</strong><button type="button" aria-label="Próximo mês" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button><button type="button" className="calendar-today-button" onClick={() => { setCalendarMonth(monthStart(new Date())); setSelectedCalendarDate(today); }}>Hoje</button></div>
          </div>
          <div className="calendar-grid" role="grid" aria-label="Dias do mês">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((day) => <span className="calendar-weekday" key={day}>{day}</span>)}
            {calendarCells.map((day) => {
              const dayDate = new Date(`${day}T12:00:00`);
              const inMonth = dayDate.getMonth() === calendarMonth.getMonth();
              const dayTasks = monthTasks.filter((task) => task.scheduled_date === day);
              const dayExams = exams.filter((exam) => exam.exam_date === day);
              const isToday = day === today;
              return <button type="button" role="gridcell" key={day} aria-pressed={selectedCalendarDate === day} aria-label={`${dayDate.getDate()} de ${new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(dayDate)}${dayTasks.length ? `, ${dayTasks.length} atividades` : ""}${dayExams.length ? `, ${dayExams.length} avaliações` : ""}`} className={`calendar-day${inMonth ? "" : " outside"}${isToday ? " today" : ""}${selectedCalendarDate === day ? " selected" : ""}`} onClick={() => { setSelectedCalendarDate(day); if (!inMonth) setCalendarMonth(monthStart(dayDate)); }}><span>{dayDate.getDate()}</span><i className="calendar-markers" aria-hidden="true">{dayTasks.length > 0 && <b className="task-marker" />}{dayExams.length > 0 && <b className="exam-marker" />}</i></button>;
            })}
          </div>
          <div className="calendar-legend"><span><i className="task-marker" /> Atividades</span><span><i className="exam-marker" /> Avaliações</span></div>
        </div>
        <aside className="calendar-side-panel">
          <div className="calendar-selected-heading"><span className="eyebrow">DIA SELECIONADO</span><h3>{new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${selectedCalendarDate}T12:00:00`))}</h3></div>
          {selectedDayTasks.length || selectedDayExams.length ? <ul className="calendar-event-list">{selectedDayExams.map((exam) => <li key={exam.id} className="calendar-event exam-event"><span className="event-kind">AVALIAÇÃO</span><strong>{exam.title}</strong><small>{exam.kind}</small></li>)}{selectedDayTasks.slice(0, 4).map((task) => <li key={task.id} className="calendar-event"><span className="event-kind">ATIVIDADE · {task.time_label}</span><strong>{task.title}</strong><small>{subjectNames.get(task.subject_id ?? "") ?? "Estudo"}</small></li>)}</ul> : <p className="calendar-no-events">Nenhum compromisso registrado neste dia.</p>}
          <Link href="/planejamento" className="calendar-open-planner">Abrir planejamento <span aria-hidden="true">→</span></Link>
          <div className="calendar-upcoming"><span className="eyebrow">PRÓXIMAS AVALIAÇÕES</span>{upcomingExams.length ? upcomingExams.map((exam) => <div className="upcoming-exam" key={exam.id}><span>{new Date(`${exam.exam_date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</span><strong>{exam.title}</strong></div>) : <p>Nenhuma avaliação cadastrada neste mês.</p>}</div>
        </aside>
      </section>

      <section className="workspace-section" aria-labelledby="workspace-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">COMECE POR AQUI</span>
            <h2 id="workspace-title">Meu espaço</h2>
          </div>
          <span className="section-hint">Tudo para manter seus estudos em movimento</span>
        </div>
        <div className="workspace-grid">
          <Link href="/cadernos" className="workspace-card workspace-notes">
            <span className="workspace-icon" aria-hidden="true">▤</span>
            <span className="workspace-label">ANOTAÇÕES</span>
            <strong>Cadernos</strong>
            <span>Matérias, aulas e resumos em um só lugar.</span>
            <span className="workspace-link">
              Abrir cadernos <b aria-hidden="true">↗</b>
            </span>
          </Link>

          <Link href="/disciplinas" className="workspace-card workspace-subjects">
            <span className="workspace-icon" aria-hidden="true">✳</span>
            <span className="workspace-label">SEU CONTEÚDO</span>
            <strong>Disciplinas</strong>
            <span>Organize temas e acesse cada caderno.</span>
            <span className="workspace-link">
              Ver disciplinas <b aria-hidden="true">↗</b>
            </span>
          </Link>

          <Link href="/planejamento" className="workspace-card workspace-planner">
            <span className="workspace-icon" aria-hidden="true">▦</span>
            <span className="workspace-label">PRÓXIMOS PASSOS</span>
            <strong>Planejamento semanal</strong>
            <span>Transforme seus objetivos em uma rotina possível.</span>
            <span className="workspace-link">
              Planejar estudos <b aria-hidden="true">↗</b>
            </span>
          </Link>

          <Link href="/revisoes" className="workspace-card workspace-review">
            <span className="workspace-icon" aria-hidden="true">🧠</span>
            <span className="workspace-label">MEMÓRIA</span>
            <strong>Revisões</strong>
            <span>
              {dueCount === null
                ? "Flashcards e questões criados a partir das suas páginas."
                : dueCount > 0
                  ? `${dueCount} ${dueCount === 1 ? "item pronto" : "itens prontos"} para revisar agora.`
                  : "Flashcards e questões criados a partir das suas páginas."}
            </span>
            <span className="workspace-link">
              Abrir revisões <b aria-hidden="true">↗</b>
            </span>
          </Link>

          <Link href="/desempenho" className="workspace-card workspace-notes">
            <span className="workspace-icon" aria-hidden="true">📈</span>
            <span className="workspace-label">EVOLUÇÃO</span>
            <strong>Desempenho</strong>
            <span>Aproveitamento, retenção e assuntos que precisam de reforço.</span>
            <span className="workspace-link">
              Ver painel <b aria-hidden="true">↗</b>
            </span>
          </Link>

          <Link href="/reunioes" className="workspace-card workspace-planner">
            <span className="workspace-icon" aria-hidden="true">🎙</span>
            <span className="workspace-label">INTELIGÊNCIA ARTIFICIAL</span>
            <strong>Anotações IA</strong>
            <span>Grave reuniões e transforme áudio em anotações organizadas.</span>
            <span className="workspace-link">
              Abrir transcritor <b aria-hidden="true">↗</b>
            </span>
          </Link>
        </div>
      </section>

      <section className="dashboard-lower">
        <div className="today-panel">
          <div className="section-heading compact-heading">
            <div>
              <span className="eyebrow">SEU DIA</span>
              <h2>Hoje</h2>
            </div>
            <Link href="/planejamento" className="text-link">
              Ver semana <span aria-hidden="true">→</span>
            </Link>
          </div>

          {todaysTasks.length ? (
            <ul className="today-list">
              {todaysTasks.slice(0, 4).map((task) => (
                <li
                  key={task.id}
                  className={task.completed ? "today-task is-done" : "today-task"}
                >
                  <span className="today-dot" aria-hidden="true">
                    {task.completed ? "✓" : ""}
                  </span>
                  <span className="today-time">{task.time_label}</span>
                  <span className="today-task-copy">
                    <strong>{task.title}</strong>
                    <small>
                      {subjectNames.get(task.subject_id ?? "") ?? "Disciplina removida"}
                      {task.topic ? ` · ${task.topic}` : ""}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="today-empty">
              <span aria-hidden="true">☀</span>
              <p>Um dia com espaço para aprender. Adicione uma atividade ao seu planejamento.</p>
              <Link href="/planejamento">Montar minha semana</Link>
            </div>
          )}
        </div>

        <aside className="progress-panel">
          <span className="eyebrow">RITMO DA SEMANA</span>
          <h2>Um passo de cada vez.</h2>
          <div className="progress-number">
            <strong>{done}</strong>
            <span>de {weekTasks.length} atividades concluídas</span>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Progresso das atividades nesta semana"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ width: `${progress}%` }} />
          </div>
          <p>
            {weekTasks.length
              ? `${progress}% da sua semana de estudos concluída`
              : "Seu progresso aparece aqui quando planejar atividades."}
          </p>
          <Link href="/planejamento" className="progress-link">
            Acompanhar planejamento <span aria-hidden="true">→</span>
          </Link>
        </aside>
      </section>

      {subjects?.length ? (
        <section className="subject-shortcuts">
          <div className="section-heading compact-heading">
            <div>
              <span className="eyebrow">SEUS TEMAS</span>
              <h2>Continue de onde parou</h2>
            </div>
            <Link href="/disciplinas" className="text-link">
              Todos <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="subject-shortcut-list">
            {subjects.slice(0, 4).map((subject) => (
              <Link
                key={subject.id}
                href={subject.notebook_page_id ? `/p/${subject.notebook_page_id}` : `/disciplinas/${subject.id}`}
                className="subject-shortcut"
              >
                <span className="subject-shortcut-icon" aria-hidden="true">
                  {subject.icon || "✦"}
                </span>
                <span>{subject.name}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {notebooks.length > 0 && (
        <p className="dashboard-footnote">
          Seus cadernos recentes estão disponíveis em <Link href="/cadernos">Cadernos</Link>.
        </p>
      )}
    </div>
  );
}
