"use client";

import { useParams } from "next/navigation";
import { createContext, useEffect, useState, type ReactNode } from "react";
import { docPdfUrls } from "@/lib/doc";
import { supabase } from "@/lib/supabase";

type Source = { url: string; name: string };
export const Sources = createContext<Source[]>([]);

/** Transforma "arquivo.pdf, p. 12" em link que abre o PDF naquela página. */
export function linkCitations(text: string, files: Source[]) {
  for (const { url, name } of files) {
    const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`${safe},?\\s*(?:p\\.|pág\\.|página)\\s*(\\d+)`, "gi"), (found, page) =>
      `[${found.replace(/[[\]]/g, "")}](${encodeURI(decodeURI(url)).replace(/\)/g, "%29")}#page=${page})`);
  }
  return text;
}

export default function CiteSources({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const [files, setFiles] = useState<Source[]>([]);

  useEffect(() => {
    let stale = false;
    setFiles([]);
    supabase.from("pages").select("content").eq("id", id).maybeSingle().then(({ data }) => {
      if (!stale) setFiles(docPdfUrls(data?.content));
    });
    return () => { stale = true; };
  }, [id]);

  return <Sources.Provider value={files}>{children}</Sources.Provider>;
}
