"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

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
      <button aria-pressed={!current} onClick={() => open(null)}>Todos</button>
      {folders.map((f) => (
        <button key={f.id} aria-pressed={current === f.id} onClick={() => open(f.id)}>{f.name}</button>
      ))}
    </nav>
  );
}
