"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { supabase } from "@/lib/supabase";
import type { Subject } from "@/lib/types";
import "./subject-tabs.css";

type Tab = Pick<Subject, "id" | "name" | "color" | "icon" | "notebook_page_id">;

// Como num planner: uma aba colorida na borda da tela para cada disciplina (até 12), na ordem da lista.
const MAX_TABS = 12;

export default function SubjectTabs() {
  const path = usePathname() ?? "";
  const [tabs, setTabs] = useState<Tab[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.from("subjects").select("id,name,color,icon,notebook_page_id").order("position").order("created_at");
      if (alive && data) setTabs((data as Tab[]).slice(0, MAX_TABS));
    })();
    return () => { alive = false; };
  }, [path]);

  // Link compartilhado (visitante) não tem as disciplinas da dona.
  if (path === "/s" || path.startsWith("/s/") || tabs.length === 0) return null;

  return (
    <nav className="subject-tabs" aria-label="Disciplinas">
      {tabs.map((tab, index) => {
        const active = path === "/disciplinas/" + tab.id || (!!tab.notebook_page_id && path === "/p/" + tab.notebook_page_id);
        return (
          <Link
            key={tab.id}
            href={"/disciplinas/" + tab.id}
            className={"subject-tab" + (active ? " is-active" : "")}
            style={{ "--tab-color": tab.color || "#526d62" } as CSSProperties}
            data-name={tab.name}
            title={tab.name}
            aria-label={tab.name}
            aria-current={active ? "page" : undefined}
          >
            <span>{tab.icon || index + 1}</span>
          </Link>
        );
      })}
    </nav>
  );
}
