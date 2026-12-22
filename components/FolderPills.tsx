"use client";

import { useEffect, useState } from "react";
import { BookOpen, FlaskConical, GraduationCap, Heart, Laptop, LayoutGrid, Search, Stethoscope } from "lucide-react";
import { supabase } from "@/lib/supabase";
import "./meus-cadernos.css";

function iconFor(name: string) {
  const n = name.toLowerCase();
  if (/semestre|medicina/.test(n)) return Stethoscope;
  if (/pesquisa/.test(n)) return Search;
  if (/pessoal/.test(n)) return Heart;
  if (/qu[ií]mica/.test(n)) return FlaskConical;
  if (/\bif/.test(n)) return GraduationCap;
  if (/projeto/.test(n)) return Laptop;
  return BookOpen;
}

// Filtros das pastas principais. Usam o mesmo ?pasta= que o FolderLibrary já lê.
export default function FolderPills() {
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      setCurrent(new URLSearchParams(window.location.search).get("pasta"));
      void supabase
        .from("library_folders")
        .select("id,name")
        .is("parent_id", null)
        .order("created_at")
        .then(({ data }) => setFolders(data ?? []));
    };
    read();
    // o clique nas pastas muda a URL sem avisar; confere depois de cada toque
    const later = () => window.setTimeout(() => setCurrent(new URLSearchParams(window.location.search).get("pasta")), 50);
    window.addEventListener("popstate", read);
    window.addEventListener("click", later);
    return () => {
      window.removeEventListener("popstate", read);
      window.removeEventListener("click", later);
    };
  }, []);

  function open(id: string | null) {
    window.history.pushState(null, "", id ? `?pasta=${id}` : window.location.pathname);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }

  if (!folders.length) return null;
  return (
    <nav className="fl-pills" aria-label="Filtrar por pasta">
      <button aria-pressed={!current} onClick={() => open(null)}><LayoutGrid size={16} aria-hidden="true" /> Todos</button>
      {folders.map((f) => {
        const Icon = iconFor(f.name);
        return (
          <button key={f.id} aria-pressed={current === f.id} onClick={() => open(f.id)}><Icon size={16} aria-hidden="true" /> {f.name}</button>
        );
      })}
    </nav>
  );
}
