"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/upload";
import "./quick-capture.css";

const INBOX = "Caixa de entrada";
type Item = { file: File; name: string; url?: string };

async function inboxId() {
  const found = await supabase.from("pages").select("id").eq("type", "notebook").eq("title", INBOX).limit(1);
  if (found.error) throw found.error;
  if (found.data?.[0]) return found.data[0].id as string;
  const made = await supabase.from("pages").insert({ title: INBOX, type: "notebook", parent_id: null, icon: "📥" }).select("id").single();
  if (made.error) throw made.error;
  return made.data.id as string;
}

function toNode({ file, name, url }: Item) {
  if (file.type.startsWith("image/")) return { type: "image", attrs: { src: url, alt: name } };
  if (file.type.startsWith("audio/")) return { type: "audioNote", attrs: { url, title: name } };
  return { type: "fileCard", attrs: { url, name } };
}

export default function QuickCapture() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  function add(files: FileList | File[]) {
    const added = Array.from(files).map((file) => ({ file, name: file.name }));
    setItems((list) => [...list, ...added]);
    setSavedId(null);
    setStatus("");
  }

  async function save() {
    if (busy || (!text.trim() && !items.length)) return;
    setBusy(true);
    try {
      // quem já subiu não sobe de novo se ela tentar outra vez
      for (let i = 0; i < items.length; i++) {
        if (items[i].url) continue;
        setStatus(`Salvando ${i + 1} de ${items.length}…`);
        items[i].url = await uploadFile(items[i].file);
      }
      setStatus("Salvando…");
      const content = [
        ...text.trim().split("\n").filter(Boolean).map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })),
        ...items.map((it) => toNode({ ...it, name: it.name.trim() || it.file.name })),
        { type: "paragraph" },
      ];
      const title = (text.trim().split("\n")[0] || items[0]?.name || "Captura").slice(0, 80);
      const { data, error } = await supabase
        .from("pages")
        .insert({ title, type: "page", parent_id: await inboxId(), content: { type: "doc", content } })
        .select("id")
        .single();
      if (error) throw error;
      setText("");
      setItems([]);
      setSavedId(data.id);
      setStatus("Salvo ✓");
    } catch {
      setStatus("Não salvou. Seu conteúdo continua aqui: confira a internet e toque em Salvar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="qc-fab" aria-label="Captura rápida" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "×" : "+"}
      </button>
      {open && (
        <section className="qc" aria-label="Captura rápida">
          <textarea
            autoFocus
            rows={3}
            value={text}
            disabled={busy}
            placeholder="Anota aqui. Organiza depois."
            onChange={(e) => { setText(e.target.value); setSavedId(null); setStatus(""); }}
            onPaste={(e) => { if (e.clipboardData.files.length) add(e.clipboardData.files); }}
          />
          {items.map((it, i) => (
            <div className="qc-file" key={i}>
              <input aria-label="Nome do arquivo" value={it.name} disabled={busy}
                onChange={(e) => setItems((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <button type="button" disabled={busy} aria-label={`Tirar ${it.name}`} onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <input ref={picker} type="file" multiple hidden accept="image/*,audio/*,application/pdf"
            onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
          <div className="qc-actions">
            <button type="button" disabled={busy} onClick={() => picker.current?.click()}>Foto, áudio ou PDF</button>
            <button type="button" className="primary" disabled={busy || (!text.trim() && !items.length)} onClick={() => void save()}>Salvar</button>
          </div>
          <p role="status">{status} {savedId && <Link href={`/p/${savedId}`} onClick={() => setOpen(false)}>Abrir</Link>}</p>
        </section>
      )}
    </>
  );
}
