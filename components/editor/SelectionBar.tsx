"use client";

import { useState } from "react";
import type { Editor as TipEditor } from "@tiptap/core";
import { Bold, ChevronDown, Copy, FileDown, Highlighter, Italic, Sparkles, Strikethrough, Type, Underline } from "lucide-react";

// Barra que aparece sobre o texto selecionado. Mesma linguagem da barra de baixo (dock):
// superfície clara, ícones de linha, grupos separados por divisórias e estado ativo suave.
// Duas linhas: ações (Maria, Copiar, Selecionar) em cima e formatação (B I U S, marca-texto, Aa, PDF) embaixo.
export default function SelectionBar({
  editor,
  holding,
  onMaria,
  onCopy,
  onSelectParagraph,
  onExtend,
  onSelectAll,
  onPdf,
  onMore,
}: {
  editor: TipEditor;
  holding: boolean;
  onMaria: () => void;
  onCopy: () => void;
  onSelectParagraph: () => void;
  onExtend: () => void;
  onSelectAll: () => void;
  onPdf: () => void;
  onMore: () => void;
}) {
  const [pick, setPick] = useState(false);
  const chain = () => editor.chain().focus();
  const toggle = (name: string, run: () => void, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={editor.isActive(name)}
      className={editor.isActive(name) ? "bar-btn on" : "bar-btn"}
      onClick={run}
    >
      {icon}
    </button>
  );

  return (
    <div
      className={holding ? "bubble bubble-v2 is-hold" : "bubble bubble-v2"}
      onMouseDown={(e) => e.preventDefault()}
      role="toolbar"
      aria-label="Formatação do trecho selecionado"
    >
      <div className="bar-row">
        <button type="button" className="bar-btn bar-ai" aria-label="Pedir à Maria para editar somente o trecho selecionado" onClick={onMaria}>
          <Sparkles size={16} aria-hidden="true" />
          <span>Maria</span>
        </button>
        <span className="bar-divider" aria-hidden="true" />
        <button type="button" className="bar-btn" aria-label="Copiar texto selecionado" onClick={onCopy}>
          <Copy size={16} aria-hidden="true" />
          <span>Copiar</span>
        </button>
        <span className="bar-divider" aria-hidden="true" />
        <button
          type="button"
          className={pick ? "bar-btn on" : "bar-btn"}
          aria-label="Opções para selecionar mais texto"
          aria-expanded={pick}
          onClick={() => setPick(!pick)}
        >
          <span>Selecionar</span>
          <ChevronDown size={14} aria-hidden="true" className={pick ? "bar-chev open" : "bar-chev"} />
        </button>
      </div>

      {pick && (
        <div className="bar-sub">
          <button type="button" className="bar-chip" aria-label="Selecionar o parágrafo inteiro" onClick={() => { onSelectParagraph(); setPick(false); }}>Parágrafo</button>
          <button type="button" className="bar-chip" aria-label="Esticar a seleção até o fim do próximo parágrafo" onClick={onExtend}>+ Parágrafo</button>
          <button type="button" className="bar-chip" aria-label="Selecionar a página inteira" onClick={() => { onSelectAll(); setPick(false); }}>Tudo</button>
        </div>
      )}

      <div className="bar-row">
        {toggle("bold", () => chain().toggleBold().run(), "Negrito", <Bold size={17} aria-hidden="true" />)}
        {toggle("italic", () => chain().toggleItalic().run(), "Itálico", <Italic size={17} aria-hidden="true" />)}
        {toggle("underline", () => chain().toggleUnderline().run(), "Sublinhado", <Underline size={17} aria-hidden="true" />)}
        {toggle("strike", () => chain().toggleStrike().run(), "Tachado", <Strikethrough size={17} aria-hidden="true" />)}
        {toggle("highlight", () => chain().toggleHighlight({ color: "#fde68a" }).run(), "Marca-texto amarelo", <Highlighter size={17} aria-hidden="true" />)}
        <span className="bar-divider" aria-hidden="true" />
        <button type="button" className="bar-btn" title="Mais opções de texto" aria-label="Mais opções de texto" onClick={onMore}>
          <Type size={17} aria-hidden="true" />
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        <button type="button" className="bar-btn bar-pdf" aria-label="Baixar em PDF" onClick={onPdf}>
          <FileDown size={16} aria-hidden="true" />
          <span>PDF</span>
        </button>
      </div>
    </div>
  );
}
