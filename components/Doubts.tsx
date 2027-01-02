"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toDoc } from "@/lib/doc";
import { supabase } from "@/lib/supabase";

const STEPS = [1, 3, 7]; // dias
const later = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
type Node = { type?: string; text?: string; attrs?: { level?: number }; content?: Node[] };
type Row = { key: string; page_id: string; text: string; step: number; due_at: string; done: boolean };

const plain = (n: Node): string => n.text ?? (n.content ?? []).map(plain).join("");
const blocks = (n: Node): string[] =>
  n.type === "paragraph" || n.type === "heading" ? [plain(n).trim()] : (n.content ?? []).flatMap(blocks);

// tudo que está abaixo do título "Dúvidas para revisar", até o próximo título do mesmo nível
function doubtsOf(content: unknown) {
  const out: string[] = [];
  let level = 0;
  for (const node of (toDoc(content).content ?? []) as Node[]) {
    if (node.type === "heading") {
      if (/d[uú]vidas para revisar/i.test(plain(node))) level = node.attrs?.level ?? 2;
      else if ((node.attrs?.level ?? 2) <= level) level = 0;
    } else if (level) out.push(...blocks(node).filter(Boolean));
  }
  return out;
}

export default function Doubts() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const pages = await supabase.from("pages").select("id,content").order("updated_at", { ascending: false }).limit(2000);
      if (pages.error) return setError("Não consegui ler suas páginas.");
      const found = new Map<string, Row>();
      for (const page of pages.data)
        for (const text of doubtsOf(page.content)) {
          const key = `${page.id}:${text}`.slice(0, 500);
          found.set(key, { key, page_id: page.id, text, step: 0, due_at: later(STEPS[0]), done: false });
        }
      if (!found.size) return;
      const added = await supabase.from("doubts").upsert([...found.values()], { onConflict: "user_id,key", ignoreDuplicates: true });
      const saved = await supabase.from("doubts").select("key,page_id,text,step,due_at,done").eq("done", false).order("due_at").limit(1000);
      if (added.error || saved.error) return setError("Para ativar as dúvidas, rode o schema27.sql no Supabase.");
      setRows((saved.data as Row[]).filter((r) => found.has(r.key)));
    })();
  }, []);

  async function answer(row: Row, learned: boolean) {
    const step = Math.min(row.step + 1, STEPS.length - 1);
    const change = learned ? { done: true } : { step, due_at: later(STEPS[step]) };
    const { error: failed } = await supabase.from("doubts").update(change).eq("key", row.key);
    if (failed) return setError("Não salvou. Tente de novo.");
    setRows((list) => list.filter((r) => r.key !== row.key));
  }

  const due = rows.filter((r) => new Date(r.due_at).getTime() <= Date.now());

  return (
    <section style={{ marginBottom: 24 }}>
      <h2>Dúvidas para hoje ({due.length})</h2>
      {error && <p className="notice">{error}</p>}
      {!error && !due.length && <p className="muted">Nada vencido. Escreva em “Dúvidas para revisar” numa aula e ela volta em 1, 3 e 7 dias.</p>}
      {due.map((r) => (
        <div key={r.key} style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
          <p>{r.text}</p>
          <div className="row">
            <button type="button" className="primary" onClick={() => void answer(r, true)}>Aprendi</button>
            <button type="button" className="secondary" onClick={() => void answer(r, false)}>Ainda não</button>
            <Link href={`/p/${r.page_id}`}>Abrir aula</Link>
          </div>
        </div>
      ))}
    </section>
  );
}
