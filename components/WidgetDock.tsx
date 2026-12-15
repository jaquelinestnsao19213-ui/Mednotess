"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CalendarDays, ListChecks, Plus, X } from "lucide-react";
import PlanningFocus from "@/components/PlanningFocus";
import "./widget-dock.css";

export type DockWidget = { id: string; label: string; node: ReactNode };

const ICONS: Record<string, ReactNode> = {
  calendar: <CalendarDays size={20} />,
  checklist: <ListChecks size={20} />,
};

/**
 * Widgets da disciplina. No computador ficam na coluna ao lado; no celular viram abas na borda da tela
 * (não ocupam espaço na página) e abrem num painel lateral. Cada widget pode ser removido e trazido de volta.
 */
export default function WidgetDock({ subjectId, widgets }: { subjectId: string; widgets: DockWidget[] }) {
  const storageKey = `mednotes:subject-widgets-hidden:${subjectId}`;
  const [hidden, setHidden] = useState<string[]>([]);
  const [panel, setPanel] = useState<string | null>(null); // widget aberto no celular, ou "menu"

  useEffect(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
      setHidden(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
    } catch {
      setHidden([]);
    }
  }, [storageKey]);

  const save = (next: string[]) => {
    setHidden(next);
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* armazenamento local indisponível */ }
  };

  const visible = widgets.filter((w) => !hidden.includes(w.id));
  const removed = widgets.filter((w) => hidden.includes(w.id));
  const hide = (id: string) => { save([...hidden, id]); setPanel(null); };
  const show = (id: string) => { save(hidden.filter((h) => h !== id)); setPanel(id); };
  const open = panel !== null;
  const heading = panel === "menu" || !panel ? "Widgets" : widgets.find((w) => w.id === panel)?.label ?? "Widgets";

  return (
    <>
      {open && <button type="button" className="sw-backdrop" aria-label="Fechar painel" onClick={() => setPanel(null)} />}
      <nav className="sw-rail" aria-label="Widgets">
        {visible.map((w) => (
          <button key={w.id} type="button" className={`sw-tab ${panel === w.id ? "on" : ""}`} aria-label={w.label} aria-pressed={panel === w.id} onClick={() => setPanel(panel === w.id ? null : w.id)}>
            {ICONS[w.id] ?? w.label.slice(0, 1)}
          </button>
        ))}
        {removed.length > 0 && (
          <button type="button" className={`sw-tab ${panel === "menu" ? "on" : ""}`} aria-label="Adicionar widget" aria-pressed={panel === "menu"} onClick={() => setPanel(panel === "menu" ? null : "menu")}>
            <Plus size={20} />
          </button>
        )}
      </nav>

      <aside className={`subject-sidebar sw-aside ${open ? "open" : ""}`} aria-label="Widgets da disciplina">
        <div className="sw-head">
          <strong>{heading}</strong>
          <button type="button" className="sw-close" aria-label="Fechar" onClick={() => setPanel(null)}><X size={18} /></button>
        </div>
        {removed.length > 0 && (
          <div className={`sw-restore ${panel === "menu" ? "menu" : ""}`}>
            {removed.map((w) => <button key={w.id} type="button" onClick={() => show(w.id)}><Plus size={14} /> {w.label}</button>)}
          </div>
        )}
        {visible.map((w) => (
          <div key={w.id} className={`sw-item ${panel === w.id ? "is-active" : ""}`}>
            {w.id === "checklist" && <PlanningFocus subjectId={subjectId} active={panel === w.id} />}
            {w.node}
            <button type="button" className="sw-remove" aria-label={`Remover ${w.label}`} title="Remover widget" onClick={() => hide(w.id)}><X size={14} /></button>
          </div>
        ))}
      </aside>
    </>
  );
}
