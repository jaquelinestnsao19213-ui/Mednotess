"use client";

import type { Editor as TipEditor } from "@tiptap/core";
import type { LucideIcon } from "lucide-react";
import {
  AudioLines, Bookmark, ChevronRight, ClipboardPaste, Code, Copy, FileText, Globe, Heading1, Heading2, Heading3,
  ImagePlus, Info, Link as LinkIcon, List, ListOrdered, ListTodo, Mic, Minus, Music, Paperclip, Pencil, PenLine,
  Pilcrow, Quote, Table as TableIcon, Tag, Video,
} from "lucide-react";

// Menu "Inserir": os mesmos itens de antes, agora em grupos com ícone (em vez de um paredão de botões).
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
      { label: "Bloco de caneta (folha dentro do texto)", short: "Bloco de caneta", Icon: Pencil },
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

export default function InsertSheet({
  editor,
  items,
  onDone,
}: {
  editor: TipEditor;
  items: { label: string; run: (e: TipEditor) => void }[];
  onDone: () => void;
}) {
  const byLabel = new Map(items.map((item) => [item.label, item]));
  return (
    <div className="sheet insert-sheet" onMouseDown={(e) => e.preventDefault()} role="menu" aria-label="Inserir">
      {GROUPS.map((group) => {
        const present = group.entries.filter((entry) => byLabel.has(entry.label));
        if (!present.length) return null;
        return (
          <section key={group.title} className="ins-group">
            <h3 className="ins-title">{group.title}</h3>
            <div className="ins-grid">
              {present.map(({ label, short, Icon }) => (
                <button
                  type="button"
                  role="menuitem"
                  key={label}
                  className="ins-item"
                  title={label}
                  aria-label={label}
                  onClick={() => {
                    byLabel.get(label)?.run(editor);
                    onDone();
                  }}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{short}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
