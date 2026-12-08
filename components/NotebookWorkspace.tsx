"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, NotebookPen, Sparkles } from "lucide-react";
import { MiniCalendar, PlannerChecklist } from "@/components/NotebookCover";

type NotebookChild = {
  id: string;
  title: string | null;
  type?: string | null;
  props?: Record<string, unknown> | null;
};

function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\\d{4}-\\d{2}-\\d{2}$/.test(value);
}

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function NotebookWorkspace({
  pageId,
  title,
  items,
  calendarEnabled = true,
  calendarColor = "#8b9b82",
  calendarTitle = "Calendário",
  children,
}: {
  pageId: string;
  title: string;
  items: NotebookChild[];
  calendarEnabled?: boolean;
  calendarColor?: string;
  calendarTitle?: string;
  children: ReactNode;
}) {
  const [selectedDate, setSelectedDate] = useState<string | null>(todayISO);
  const events = useMemo(
    () => items.flatMap((item) => {
      const date = item.props?.date;
      return validDate(date) ? [{ ...item, date }] : [];
    }),
    [items],
  );
  const selectedEvents = selectedDate ? events.filter((item) => item.date === selectedDate) : [];
  const dateLabel = selectedDate
    ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })
    : "Escolha uma data";

  return (
    <section className="nb-workspace">
      <header className="nb-workspace-banner">
        <div className="nb-workspace-banner-art" aria-hidden="true">
          <span className="nb-art-orbit nb-art-orbit-one" />
          <span className="nb-art-orbit nb-art-orbit-two" />
          <span className="nb-art-sun" />
          <span className="nb-art-leaf">✳</span>
        </div>
        <div className="nb-workspace-banner-copy">
          <span className="nb-workspace-kicker"><Sparkles size={13} /> SEU ESPAÇO DE ESTUDO</span>
          <h2>Um lugar para aprender com calma.</h2>
          <p>Organize suas aulas, acompanhe suas prioridades e mantenha suas anotações por perto.</p>
        </div>
        <div className="nb-workspace-banner-stamp"><NotebookPen size={18} /><span>MEDNOTES</span></div>
      </header>

      <div className="nb-workspace-grid">
        <main className="nb-workspace-main">
          <div className="nb-workspace-section-heading">
            <div><span>ÁREA DE ESTUDO</span><h3>{title || "Meu caderno"}</h3></div>
            <span className="nb-workspace-count">{items.length} {items.length === 1 ? "página" : "páginas"}</span>
          </div>
          {children}
        </main>

        <aside className="nb-workspace-sidebar">
          {calendarEnabled && <section className="nb-workspace-widget nb-workspace-calendar">
            <div className="nb-workspace-widget-heading"><span>PLANEJAMENTO</span><h3>Minha agenda</h3></div>
            <MiniCalendar
              title={calendarTitle}
              color={calendarColor}
              marks={events.map((item) => item.date)}
              selectedDate={selectedDate}
              onSelect={setSelectedDate}
            />
            <div className="nb-workspace-events">
              <div className="nb-workspace-events-title"><strong>{dateLabel}</strong><span>{selectedEvents.length}</span></div>
              {selectedEvents.length ? (
                <ul>{selectedEvents.map((item) => (
                  <li key={item.id}><Link href={`/p/${item.id}`}><span className="nb-event-dot" />{item.title || "Sem título"}</Link></li>
                ))}</ul>
              ) : <p>{selectedDate ? "Nenhuma aula ou atividade cadastrada para este dia." : "Selecione um dia para ver suas atividades."}</p>}
            </div>
          </section>}

          <PlannerChecklist subjectId={pageId} />
          <div className="nb-workspace-note"><CalendarDays size={16} /><p>Pequenos avanços, todos os dias. Seu planejamento fica salvo neste dispositivo.</p></div>
        </aside>
      </div>
    </section>
  );
}
