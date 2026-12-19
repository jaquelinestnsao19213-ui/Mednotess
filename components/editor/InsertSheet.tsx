"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor as TipEditor } from "@tiptap/core";
import type { LucideIcon } from "lucide-react";
import {
  AudioLines, Bookmark, ChevronRight, ClipboardPaste, Code, Copy, FileText, Globe, Heading1, Heading2, Heading3,
  ImagePlus, Info, Link as LinkIcon, List, ListOrdered, ListTodo, Mic, Minus, Music, Paperclip, Pencil, PenLine,
  Pilcrow, Quote, Search, Table as TableIcon, Tag, Video,
} from "lucide-react";
import "@/app/insert-search.css";

// Menu "Inserir": busca fixa no topo, linha "Mais usados" e, embaixo, todos os itens em grupos com ícone (uma só lista rolável).
// "label" é o nome do item na lista do editor (e do menu "/"); "short" é o nome curto mostrado aqui.
type Entry = { label: string; short: string; Icon: LucideIcon };

const GROUPS: { title: string; entries: Entry[] }[] = [
  {
    title: "Texto",
    entries: [
      { label: "Texto", short: "Texto", Icon: Pilcrow },
      { label: "Título 1", short: "Título 1", Icon: Heading1 },
      { label: "Título 2", short: "Título 2", Icon: Heading2 },
      { label: "Título 3", short: "Título 3", Icon: Heading3 },
      { label: "Citação", short: "Citação", Icon: Quote },
      { label: "Bloco de código", short: "Código", Icon: Code },
      { label: "Divisória", short: "Divisória", Icon: Minus },
    ],
  },
  {
    title: "Listas e blocos",
    entries: [
      { label: "Lista com marcadores", short: "Marcadores", Icon: List },
      { label: "Lista numerada", short: "Numerada", Icon: ListOrdered },
      { label: "Lista de tarefas", short: "Tarefas", Icon: ListTodo },
      { label: "Lista recolhível (toggle)", short: "Recolhível", Icon: ChevronRight },
      { label: "Destaque (callout)", short: "Destaque", Icon: Info },
      { label: "Tabela", short: "Tabela", Icon: TableIcon },
    ],
  },
  {
    title: "Escrita à mão",
    entries: [
      { label: "Escrever à mão (página inteira)", short: "Página inteira", Icon: PenLine },
      { label: "Bloco de caneta (folha dentro do texto)", short: "Caneta", Icon: Pencil },
    ],
  },
  {
    title: "Etiquetas",
    entries: [
      { label: "Etiqueta pastel", short: "Etiqueta", Icon: Tag },
      { label: "Pílula de texto", short: "Pílula", Icon: Bookmark },
      { label: "Fita washi", short: "Fita washi", Icon: Paperclip },
    ],
  },
  {
    title: "Imagens e arquivos",
    entries: [
      { label: "Imagem", short: "Imagem", Icon: ImagePlus },
      { label: "Colar imagem", short: "Colar imagem", Icon: ClipboardPaste },
      { label: "PDF", short: "PDF", Icon: FileText },
      { label: "Site", short: "Site", Icon: Globe },
    ],
  },
  {
    title: "Áudio e vídeo",
    entries: [
      { label: "Gravar áudio", short: "Gravar áudio", Icon: Mic },
      { label: "Transcrever áudio (resumo ou texto)", short: "Transcrever", Icon: AudioLines },
      { label: "Áudio (arquivo)", short: "Áudio", Icon: Music },
      { label: "Vídeo (arquivo)", short: "Vídeo", Icon: Video },
      { label: "Vídeo (link)", short: "Link de vídeo", Icon: LinkIcon },
    ],
  },
  {
    title: "Página",
    entries: [{ label: "Copiar página inteira", short: "Copiar página", Icon: Copy }],
  },
];

const ENTRY = new Map(GROUPS.flatMap((g) => g.entries).map((e) => [e.label, e]));

// Os itens do dia a dia, a um toque, sem rolar.
const POPULAR = ["Texto", "Título 1", "Lista com marcadores", "Lista de tarefas", "Tabela", "Imagem"];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

type Item = { label: string; keywords?: string; run: (e: TipEditor) => void };

export default function InsertSheet({ editor, items, onDone }: { editor: TipEditor; items: Item[]; onDone: () => void }) {
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const tapRef = useRef(0);
  const byLabel = new Map(items.map((item) => [item.label, item]));

  // Tocar na busca tira o foco do texto, e o editor fecha os painéis quando perde o foco.
  // Enquanto este painel está aberto, a perda de foco para o campo de busca não chega ao editor.
  useEffect(() => {
    const onBlur = (e: FocusEvent) => {
      const root = rootRef.current;
      const target = e.target as HTMLElement | null;
      if (!root || !target?.closest?.(".tiptap")) return;
      const next = e.relatedTarget as Node | null;
      if ((next && root.contains(next)) || performance.now() - tapRef.current < 700) e.stopPropagation();
    };
    window.addEventListener("blur", onBlur, true);
    return () => window.removeEventListener("blur", onBlur, true);
  }, []);

  const q = norm(query.trim());
  const matches = q
    ? items.filter((item) => ENTRY.has(item.label) && norm(`${item.label} ${ENTRY.get(item.label)?.short ?? ""} ${item.keywords ?? ""}`).includes(q))
    : [];

  const run = (label: string) => {
    byLabel.get(label)?.run(editor);
    onDone();
  };

  const tile = (label: string, key = label) => {
    const entry = ENTRY.get(label);
    if (!entry || !byLabel.has(label)) return null;
    const { short, Icon } = entry;
    return (
      <button type="button" role="menuitem" key={key} className="ins-item" title={label} aria-label={label} onClick={() => run(label)}>
        <Icon size={18} aria-hidden="true" />
        <span>{short}</span>
      </button>
    );
  };

  return (
    <div ref={rootRef} className="sheet insert-sheet" onMouseDown={(e) => e.preventDefault()} role="dialog" aria-label="Inserir">
      <div className="ins-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Buscar bloco..."
          aria-label="Buscar bloco para inserir"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={() => { tapRef.current = performance.now(); }}
          onTouchStart={() => { tapRef.current = performance.now(); }}
          onBlur={(e) => {
            const next = e.relatedTarget as Node | null;
            if (!next || !rootRef.current?.contains(next)) onDone();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") { e.preventDefault(); onDone(); }
            if (e.key === "Enter" && matches[0]) { e.preventDefault(); run(matches[0].label); }
          }}
        />
      </div>

      <div className="ins-scroll" role="menu">
        {q ? (
          matches.length ? (
            <section className="ins-group">
              <h3 className="ins-title">Resultados</h3>
              <div className="ins-grid">{matches.map((m) => tile(m.label))}</div>
            </section>
          ) : (
            <p className="ins-empty">Nada encontrado. Tente outra palavra.</p>
          )
        ) : (
          <>
            <section className="ins-group">
              <h3 className="ins-title">Mais usados</h3>
              <div className="ins-grid">{POPULAR.map((label) => tile(label, `pop-${label}`))}</div>
            </section>
            {GROUPS.map((group) => {
              const present = group.entries.filter((entry) => byLabel.has(entry.label));
              if (!present.length) return null;
              return (
                <section key={group.title} className="ins-group">
                  <h3 className="ins-title">{group.title}</h3>
                  <div className="ins-grid">{present.map((entry) => tile(entry.label))}</div>
                </section>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
