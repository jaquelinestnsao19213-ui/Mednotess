"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import { supabase } from "@/lib/supabase";
import "./subject-tabs.css";

type Tab = { id: string; name: string };

// Como num planner: uma aba na borda da tela para cada pasta principal da biblioteca.
export default function SubjectTabs() {
  const path = usePathname() ?? "";
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.from("library_folders").select("id,name").is("parent_id", null).order("created_at");
      if (alive && data) setTabs(data as Tab[]);
    })();
    const read = () => setCurrent(new URLSearchParams(window.location.search).get("pasta"));
    read();
    window.addEventListener("popstate", read);
    return () => { alive = false; window.removeEventListener("popstate", read); };
  }, [path]);

  // Link compartilhado (visitante) não tem as pastas da dona. A página pública de privacidade também não.
  if (path === "/s" || path.startsWith("/s/") || path === "/privacidade" || tabs.length === 0) return null;

  // Já em Cadernos, só troca a pasta na URL (o FolderLibrary escuta o popstate).
  function open(event: MouseEvent, id: string) {
    if (path !== "/cadernos") return;
    event.preventDefault();
    window.history.pushState(null, "", `?pasta=${id}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }

  return (
    <nav className="subject-tabs" aria-label="Pastas">
      {tabs.map((tab) => {
        const active = path === "/cadernos" && current === tab.id;
        return (
          <a
            key={tab.id}
            href={`/cadernos?pasta=${tab.id}`}
            className={"subject-tab" + (active ? " is-active" : "")}
            title={tab.name}
            aria-current={active ? "page" : undefined}
            onClick={(event) => open(event, tab.id)}
          >
            <span>{tab.name}</span>
          </a>
        );
      })}
    </nav>
  );
}
