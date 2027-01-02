"use client";

import { useEffect, useRef, useState } from "react";
import { BubbleMenu, EditorContent, useEditor } from "@tiptap/react";
import type { Editor as TipEditor, JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Placeholder from "@tiptap/extension-placeholder";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { DOMParser as PMDOMParser } from "@tiptap/pm/model";
import {
  Plus, Type, Bold, Italic, Highlighter, List, ListTodo,
  ImagePlus, PenLine, Mic, AudioLines, FileDown, Undo2, Redo2, ChevronDown, MoreHorizontal, Sticker,
} from "lucide-react";
import { Callout, FileCard, FontSize, ResizableImage, StickerLabel, Toggle, TrailingNode, WebEmbed } from "./editor/extensions";
import { FontFamily, StyledTableCell, StyledTableHeader } from "./editor/format-extensions";
import { FontFamilyPicker, TableFormatting } from "./editor/FormatExtras";
import TableGrip from "./editor/TableGrip";
import { AudioNote, VideoNote } from "./editor/media-extensions";
import { InkBlock } from "./editor/ink-extension";
import { CONTEXT_EVENT, type ContextDetail } from "./editor/context-switch";
import { AllSelection, NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import InkOverlay, { readInkLayer, type InkLayer, type InkReflow } from "./editor/InkOverlay";
import { buildAnchors, measureBlocks, parseInkRef, warpItemsTo, type Anchors, type BlockMap } from "@/lib/ink-anchors";
import { measureClosedToggleRanges, sameRanges, type HiddenRange } from "@/lib/toggle-ranges";
import { PasteEnhancer } from "./editor/paste-enhancer";
import AudioRecorder, { type RecordingData } from "./editor/AudioRecorder";
import TranscribeRecorder from "./editor/TranscribeRecorder";
import MediaIndex from "./editor/MediaIndex";
import { fileExtension, uploadFile } from "@/lib/upload";
import { DRIVE_MIME, DriveError, driveConfig, pickFromDrive } from "@/lib/google-drive";
import { extFromFile, mediaErrorMessage, mediaKindOf, parseVideoLink, uploadMedia } from "@/lib/media";
import { Slice } from "@tiptap/pm/model";
import { richClipboard } from "@/lib/copy-html";
import { armScrollGuard, copyRich, installSelectionGuard } from "@/lib/smart-copy";
import { exportEditorAsPdf } from "@/lib/export-pdf";
import { cleanClipboardHTML } from "@/lib/clipboard-clean";
import { looksLikeMarkdown, markdownToHtml } from "@/lib/markdown-paste";
import SelectionBar from "./editor/SelectionBar";
import InsertSheet from "./editor/InsertSheet";
import CalloutBar, { calloutRect } from "./editor/CalloutBar";
import "@/app/bubble-touch.css";
import "@/app/editor-toolbars.css";

type Cmd = { label: string; keywords: string; run: (e: TipEditor) => void };

const PEN_AUTO_KEY = "mednotes-pen-auto"; // caneta automática: lembrada no aparelho ("1" ligada, "0" desligada)
const DOCK_MORE_KEY = "mednotes-dock-more"; // linha de cima da barra de baixo (celular): lembrada no aparelho ("1" aberta)

// Envia vários arquivos (3 por vez) e devolve os endereços na mesma ordem em que foram escolhidos; o que falhar volta como null.
async function uploadMany(files: File[], onProgress?: (done: number) => void): Promise<(string | null)[]> {
  const urls: (string | null)[] = new Array(files.length).fill(null);
  let next = 0;
  let done = 0;
  const worker = async () => {
    for (;;) {
      const index = next++;
      if (index >= files.length) return;
      try {
        urls[index] = await uploadFile(files[index]);
      } catch {
        urls[index] = null;
      }
      done += 1;
      onProgress?.(done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, files.length) }, worker));
  return urls;
}

const BLOCKS: Cmd[] = [
  { label: "Texto", keywords: "texto paragrafo", run: (e) => e.chain().focus().setParagraph().run() },
  { label: "Título 1", keywords: "titulo h1 grande", run: (e) => e.chain().focus().setHeading({ level: 1 }).run() },
  { label: "Título 2", keywords: "titulo h2 medio", run: (e) => e.chain().focus().setHeading({ level: 2 }).run() },
  { label: "Título 3", keywords: "titulo h3 pequeno subtitulo", run: (e) => e.chain().focus().setHeading({ level: 3 }).run() },
  { label: "Lista com marcadores", keywords: "lista marcadores bullet", run: (e) => e.chain().focus().toggleBulletList().run() },
  { label: "Lista numerada", keywords: "lista numerada numeros", run: (e) => e.chain().focus().toggleOrderedList().run() },
  { label: "Lista de tarefas", keywords: "tarefas checklist caixa", run: (e) => e.chain().focus().toggleTaskList().run() },
  { label: "Lista recolhível (toggle)", keywords: "toggle recolher recolhivel", run: (e) => e.chain().focus().toggleWrap("toggle").run() },
  { label: "Citação", keywords: "citacao quote", run: (e) => e.chain().focus().toggleBlockquote().run() },
  { label: "Bloco de código", keywords: "codigo code", run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { label: "Divisória", keywords: "divisoria linha separador", run: (e) => e.chain().focus().setHorizontalRule().run() },
  { label: "Destaque (callout)", keywords: "destaque callout aviso", run: (e) => e.chain().focus().toggleWrap("callout").run() },
  { label: "Tabela", keywords: "tabela", run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
];

const TEXT_COLORS: { name: string; v: string | null }[] = [
  { name: "Padrão", v: null },
  { name: "Cinza", v: "#6b7280" },
  { name: "Vermelho", v: "#dc2626" },
  { name: "Laranja", v: "#ea580c" },
  { name: "Verde", v: "#16a34a" },
  { name: "Azul", v: "#2563eb" },
  { name: "Roxo", v: "#9333ea" },
  { name: "Rosa", v: "#db2777" },
];
const MARKERS = [
  { name: "Amarelo", v: "#fde68a" },
  { name: "Verde", v: "#bbf7d0" },
  { name: "Azul", v: "#bfdbfe" },
  { name: "Rosa", v: "#fbcfe8" },
  { name: "Laranja", v: "#fed7aa" },
  { name: "Roxo", v: "#e9d5ff" },
];
const SIZES: { name: string; v: string | null }[] = [
  { name: "1", v: "12px" },
  { name: "2", v: "14px" },
  { name: "3", v: "16px" },
  { name: "4", v: "18px" },
  { name: "5", v: "20px" },
  { name: "6", v: "24px" },
  { name: "7", v: "28px" },
  { name: "Padrão", v: null },
];

export default function Editor({
  initial,
  onChange,
  onAskMaria,
}: {
  initial: JSONContent;
  onChange: (doc: JSONContent) => void;
  onAskMaria?: (text: string, replace: (replacement: string) => void) => void;
}) {
  const imageInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [message, setMessage] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [sheet, setSheet] = useState<null | "format" | "insert">(null);
  const [source, setSource] = useState<null | "image" | "pdf">(null); // "de onde?" (aparelho ou Google Drive) ao adicionar imagens ou PDFs
  const [slash, setSlash] = useState<null | { query: string; top: number; left: number }>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [linkBox, setLinkBox] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [recorder, setRecorder] = useState(false);
  const [transcriber, setTranscriber] = useState(false);
  const [videoLinkBox, setVideoLinkBox] = useState(false);
  const [videoLinkValue, setVideoLinkValue] = useState("");
  const [videoLinkError, setVideoLinkError] = useState<string | null>(null);

  // Barra de baixo no celular: a linha de cima (imagem, caneta, áudio, transcrever, PDF e fechar teclado) abre no botão ⋯.
  // No computador e no tablet a barra continua em uma linha só e este estado não muda nada.
  const [dockMore, setDockMore] = useState(false);

  // O botão "Adesivos" da barra de baixo só aparece quando o editor está dentro de um caderno (é lá que fica a biblioteca de adesivos).
  const [hasStickers, setHasStickers] = useState(false);

  // Barrinha de seleção: no toque, fica escondida enquanto a seleção ainda está sendo arrastada.
  const [holding, setHolding] = useState(false);
  const holdTimer = useRef<number | undefined>(undefined);

  // Camada de escrita à mão sobre a página inteira (guardada junto com a página, na chave inkLayer).
  const [layer, setLayer] = useState<InkLayer>(() => readInkLayer(initial.inkLayer));
  const [overlayOn, setOverlayOn] = useState(false);
  const layerRef = useRef(layer);
  layerRef.current = layer;
  const withLayer = (doc: JSONContent): JSONContent => (layerRef.current.items.length ? { ...doc, inkLayer: layerRef.current } : doc);

  // Integração entre texto digitado e escrita à mão:
  // - caneta automática: a caneta escreve direto (sem apertar ✍); dedo e teclado continuam no texto;
  // - o texto que cresce ou encolhe empurra a escrita que está abaixo dele.
  const wrapRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const [penAuto, setPenAuto] = useState(false);
  const penAutoRef = useRef(false);
  penAutoRef.current = penAuto;
  const overlayOnRef = useRef(false);
  overlayOnRef.current = overlayOn;
  const penPausedRef = useRef(false); // "Pausar": a caneta não abre a escrita sozinha até você tocar em ✍
  const [reflow, setReflow] = useState<InkReflow | null>(null);
  const reflowN = useRef(0);
  const contentEndRef = useRef(0);

  // Âncoras da escrita: cada traço acompanha o bloco do texto (parágrafo, imagem, tabela...) ao lado do qual foi escrito.
  // "baselineRef" é o mapa dos blocos nesta tela, o último em que a escrita estava no lugar; quando os blocos mudam de lugar
  // sem digitação (outra largura, imagem ou fonte que terminou de carregar, tela girada), a escrita é levada junto.
  // "inkKey" muda a cada reposicionamento: a camada de escrita recomeça limpa (sem histórico de desfazer na posição antiga).
  const [inkKey, setInkKey] = useState(0);
  const baselineRef = useRef<BlockMap | null>(null);
  const typingAtRef = useRef(0);
  // Recolher/reabrir um bloco NÃO é mudança de layout para a escrita acompanhar: a escrita fica onde está
  // (o que está dentro do bloco só some da tela). Sem esta trava, o ResizeObserver media a folha já
  // recolhida como referência e, ao reabrir, "levava" a escrita para baixo de novo — deslocando tudo.
  const toggleAtRef = useRef(0);
  const [hiddenRanges, setHiddenRanges] = useState<HiddenRange[]>([]);

  const slashRef = useRef(slash);
  slashRef.current = slash;
  const indexRef = useRef(0);
  indexRef.current = slashIndex;
  const editorRef = useRef<TipEditor | null>(null);
  const imagesRef = useRef<(files: File[], pos?: number) => Promise<void>>(async () => {});
  const mediaRef = useRef<(files: File[], forced?: "audio" | "video") => Promise<void>>(async () => {});

  function changeLayer(next: InkLayer) {
    layerRef.current = next;
    setLayer(next);
    const e = editorRef.current;
    if (e) onChangeRef.current(withLayer(e.getJSON()));
  }

  // Leva a escrita à mão para onde os blocos do texto estão agora ("from" = onde estavam, "to" = onde estão).
  // Não salva nada: o que está guardado só muda quando você escreve ou digita (aí esta tela passa a ser a referência).
  function warpInk(from: { tops: number[]; h: number; sigs?: string[]; w: number }, to: BlockMap): boolean {
    const cur = layerRef.current;
    if (!cur.items.length) return false;
    let a: Anchors | null = buildAnchors(from.tops, from.h, to.tops, to.h, from.sigs, to.sigs);
    // Poucos blocos casaram: melhor não deslocar errado.
    if (a && a.o.length - 1 < Math.max(2, Math.floor(from.tops.length * 0.5))) a = null;
    if (!a) {
      // Sem como casar os blocos (ou nada mudou de lugar): só acompanha a mudança de largura da folha, se houver.
      if (Math.abs(from.w - to.w) < 1.5) return false;
      a = { o: [0, from.h], v: [0, from.h] };
    }
    const next: InkLayer = { ...cur, items: warpItemsTo(cur.items, from.w, to.w, a) };
    layerRef.current = next;
    setLayer(next);
    setInkKey((k) => k + 1);
    return true;
  }

  const elementRef = useRef(false);
  const resumeRef = useRef(false);
  useEffect(() => {
    const onContext = (event: Event) => {
      const detail = (event as CustomEvent<ContextDetail>).detail;
      const current = editorRef.current;
      if (!current) return;
      const element = detail.kind === "sticker" || detail.kind === "image";
      if (element && overlayOnRef.current) resumeRef.current = true;
      elementRef.current = element;
      if (detail.kind !== "image" && current.state.selection instanceof NodeSelection) {
        current.view.dispatch(current.state.tr.setSelection(Selection.near(current.state.doc.resolve(current.state.selection.to))));
      }
      if (element) {
        setSheet(null); setOverlayOn(false); overlayOnRef.current = false; current.commands.blur();
        if (detail.kind === "image") {
          const target = detail.el.closest(".node-image") ?? detail.el;
          try {
            const pos = current.view.posAtDOM(target, 0);
            const at = [pos, pos - 1].find((p) => p >= 0 && current.state.doc.nodeAt(p)?.type.name === "image");
            if (at !== undefined) current.view.dispatch(current.state.tr.setSelection(NodeSelection.create(current.state.doc, at)));
          } catch { /* o nó pode ter sido removido durante o toque */ }
        }
      } else if (detail.kind === "text") {
        resumeRef.current = false;
        if (overlayOnRef.current) {
          setOverlayOn(false); overlayOnRef.current = false;
          const hit = current.view.posAtCoords({ left: detail.x, top: detail.y });
          if (hit) current.chain().focus().setTextSelection(hit.pos).run();
        }
      } else if (resumeRef.current) {
        resumeRef.current = false; setOverlayOn(true); overlayOnRef.current = true;
      }
    };
    window.addEventListener(CONTEXT_EVENT, onContext);
    return () => window.removeEventListener(CONTEXT_EVENT, onContext);
  }, []);

  function startOverlay() {
    elementRef.current = false;
    resumeRef.current = false;
    penPausedRef.current = false;
    editorRef.current?.commands.blur();
    setSheet(null);
    setOverlayOn(true);
  }

  function changePenAuto(v: boolean) {
    setPenAuto(v);
    if (v) penPausedRef.current = false;
    try {
      window.localStorage.setItem(PEN_AUTO_KEY, v ? "1" : "0");
    } catch {
      // armazenamento indisponível: vale só nesta sessão
    }
  }

  function changeDockMore(v: boolean) {
    setDockMore(v);
    try {
      window.localStorage.setItem(DOCK_MORE_KEY, v ? "1" : "0");
    } catch {
      // armazenamento indisponível: vale só nesta sessão
    }
  }

  const allItems: Cmd[] = [
    ...BLOCKS,
    { label: "Escrever à mão (página inteira)", keywords: "caneta escrever mao manuscrito desenhar caderno s pen pagina inteira camada sobrepor anotar por cima", run: () => startOverlay() },
    { label: "Bloco de caneta (folha dentro do texto)", keywords: "bloco caneta folha escrever mao desenhar ink", run: (e) => e.chain().focus().insertContent({ type: "inkBlock" }).run() },
    { label: "Etiqueta pastel", keywords: "sticker adesivo etiqueta texto pastel", run: (e) => e.chain().focus().insertContent({ type: "stickerLabel", attrs: { variant: "label", color: "rose" }, content: [{ type: "text", text: "Sua anotação" }] }).run() },
    { label: "Pílula de texto", keywords: "sticker pill pílula etiqueta", run: (e) => e.chain().focus().insertContent({ type: "stickerLabel", attrs: { variant: "pill", color: "sage" }, content: [{ type: "text", text: "Conceito-chave" }] }).run() },
    { label: "Fita washi", keywords: "washi tape fita translúcida adesivo", run: (e) => e.chain().focus().insertContent({ type: "stickerLabel", attrs: { variant: "washi", color: "butter" }, content: [{ type: "text", text: "Lembrete" }] }).run() },
    { label: "Imagem", keywords: "imagem foto figura drive galeria", run: () => openSource("image") },
    { label: "Copiar página inteira", keywords: "copiar tudo pagina inteira google docs word formatacao", run: () => { void copyWholePage(); } },
    { label: "Colar imagem", keywords: "colar imagem foto copiar area transferencia print", run: () => { void pasteImageFromClipboard(); } },
    { label: "PDF", keywords: "pdf arquivo anexo drive", run: () => openSource("pdf") },
    { label: "Site", keywords: "site link url pagina web incorporar embed", run: () => { setLinkValue(""); setLinkError(null); setLinkBox(true); } },
    { label: "Gravar áudio", keywords: "gravar audio microfone voz explicacao gravacao", run: () => setRecorder(true) },
    { label: "Transcrever áudio (resumo ou texto)", keywords: "transcrever transcricao gravar aula reuniao resumo ia audio", run: () => setTranscriber(true) },
    { label: "Áudio (arquivo)", keywords: "audio mp3 m4a som arquivo enviar upload", run: () => audioInput.current?.click() },
    { label: "Vídeo (arquivo)", keywords: "video mp4 arquivo enviar upload", run: () => videoInput.current?.click() },
    { label: "Vídeo (link)", keywords: "video youtube vimeo link aula", run: () => { setVideoLinkValue(""); setVideoLinkError(null); setVideoLinkBox(true); } },
  ];
  const filtered = (q: string) => {
    const t = q.trim().toLowerCase();
    return t ? allItems.filter((i) => (i.label + " " + i.keywords).toLowerCase().includes(t)) : allItems;
  };
  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;

  function checkSlash(e: TipEditor) {
    const { selection } = e.state;
    const { $from } = selection;
    const text = $from.parent.textContent;
    const ok =
      selection.empty &&
      $from.parent.type.name === "paragraph" &&
      text.startsWith("/") &&
      text.length <= 24 &&
      $from.parentOffset === text.length;
    if (!ok || filteredRef.current(text.slice(1)).length === 0) return setSlash(null);
    const c = e.view.coordsAtPos($from.pos);
    const room = window.innerHeight - c.bottom;
    const top = room > 250 ? c.bottom + 6 : Math.max(8, c.top - 6 - 240);
    const left = Math.max(8, Math.min(c.left, window.innerWidth - 270));
    setSlash((prev) => {
      if (!prev || prev.query !== text.slice(1)) setSlashIndex(0);
      return { query: text.slice(1), top, left };
    });
  }

  function pickSlash(item: Cmd) {
    const e = editorRef.current;
    if (!e) return;
    const { $from } = e.state.selection;
    e.chain().focus().deleteRange({ from: $from.start(), to: $from.pos }).run();
    setSlash(null);
    item.run(e);
  }

  // No toque (tablet/celular) esconde a barrinha enquanto a seleção ainda muda; ela volta quando o dedo para de arrastar.
  function holdBubble() {
    if (typeof window === "undefined" || !window.matchMedia?.("(pointer: coarse)").matches) return;
    setHolding(true);
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => setHolding(false), 450);
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      FontSize,
      FontFamily,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      ResizableImage,
      Placeholder.configure({
        placeholder: ({ node }) => (node.type.name === "heading" ? "Título" : "Escreva aqui ou digite / para inserir blocos…"),
      }),
      Table.configure({ resizable: true, handleWidth: 10, cellMinWidth: 60, lastColumnResizable: true }),
      TableRow,
      StyledTableHeader,
      StyledTableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Callout,
      Toggle,
      FileCard,
      WebEmbed,
      StickerLabel,
      AudioNote,
      VideoNote,
      InkBlock,
      TrailingNode,
      PasteEnhancer,
    ],
    content: initial,
    onCreate: ({ editor }) => {
      editorRef.current = editor;
    },
    onUpdate: ({ editor }) => {
      onChangeRef.current(withLayer(editor.getJSON()));
      checkSlash(editor);
    },
    onSelectionUpdate: ({ editor }) => {
      checkSlash(editor);
      holdBubble();
    },
    onFocus: () => setFocused(true),
    onBlur: () => {
      setFocused(false);
      setSheet(null);
      setSource(null);
      setSlash(null);
    },
    editorProps: {
      attributes: { spellcheck: "true", "aria-label": "Página" },
      handleDOMEvents: {
        // Ctrl+C / Copiar: leva o texto com a formatação embutida, para o Google Docs e outros apps respeitarem
        copy: (view, event) => {
          try {
            const sel = view.state.selection;
            if (sel.empty || !event.clipboardData) return false;
            const { html, text } = richClipboard(view, sel.content());
            event.clipboardData.setData("text/html", html);
            event.clipboardData.setData("text/plain", text);
            event.preventDefault();
            return true;
          } catch {
            return false; // se algo falhar, vale a cópia normal do editor
          }
        },
      },
      handlePaste: (view, event) => {
        // Imagem copiada (print, galeria, outro app): envia e insere, sem precisar baixar antes.
        const pasted = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (pasted.length && !event.clipboardData?.getData("text/plain")?.trim()) {
          event.preventDefault();
          void imagesRef.current(pasted);
          return true;
        }
        const html = event.clipboardData?.getData("text/html");
        if (!html) return false;

        const doc = cleanClipboardHTML(html);
        if (!doc.body.textContent?.trim() && !doc.body.querySelector("table, img, hr")) return false;

        // Alguns apps (ChatGPT, Claude) copiam o HTML "achatado" (sem negrito, títulos, listas ou tabelas),
        // mas o texto simples vem em Markdown. Nesse caso o Markdown é que vira formatação de verdade.
        const plain = event.clipboardData?.getData("text/plain") ?? "";
        const hasStructure = doc.body.querySelector("table, ul, ol, h1, h2, h3, h4, h5, h6, strong, b, em, i, pre, blockquote, img, hr");
        if (!hasStructure && looksLikeMarkdown(plain) && !view.state.selection.$from.parent.type.spec.code) {
          const mdDoc = new window.DOMParser().parseFromString(markdownToHtml(plain), "text/html");
          const mdSlice = PMDOMParser.fromSchema(view.state.schema).parseSlice(mdDoc.body);
          if (mdSlice.content.size > 0) {
            event.preventDefault();
            view.dispatch(view.state.tr.replaceSelection(mdSlice).scrollIntoView());
            return true;
          }
        }

        // Parse as a slice so pasted paragraphs, lists, and tables fit the current selection naturally.
        const slice = PMDOMParser.fromSchema(view.state.schema).parseSlice(doc.body, { preserveWhitespace: true });
        if (slice.content.size === 0) return false;

        event.preventDefault();
        view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false; // arrastar blocos dentro da página continua normal
        const files = Array.from(event.dataTransfer?.files ?? []);
        // Áudio/vídeo solto na página (computador): envia e insere o player.
        const media = files.filter((f) => mediaKindOf(f) !== null);
        if (media.length) {
          event.preventDefault();
          void mediaRef.current(media);
          return true;
        }
        const dropped = files.filter((f) => f.type.startsWith("image/"));
        if (!dropped.length) return false;
        event.preventDefault();
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void imagesRef.current(dropped, at);
        return true;
      },
      handleKeyDown: (_view, ev) => {
        const s = slashRef.current;
        if (!s) return false;
        const list = filteredRef.current(s.query);
        if (ev.key === "ArrowDown") { setSlashIndex((indexRef.current + 1) % list.length); return true; }
        if (ev.key === "ArrowUp") { setSlashIndex((indexRef.current - 1 + list.length) % list.length); return true; }
        if (ev.key === "Escape") { setSlash(null); return true; }
        if (ev.key === "Enter") {
          const item = list[Math.min(indexRef.current, list.length - 1)];
          if (item) { pickSlash(item); return true; }
        }
        return false;
      },
    },
  });

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const set = () =>
      document.documentElement.style.setProperty(
        "--kb",
        `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`
      );
    set();
    vv.addEventListener("resize", set);
    vv.addEventListener("scroll", set);
    return () => {
      vv.removeEventListener("resize", set);
      vv.removeEventListener("scroll", set);
    };
  }, []);

  useEffect(() => () => window.clearTimeout(holdTimer.current), []);

  // Seleção e cópia no toque: com texto selecionado o teclado fica escondido e a tela não pula para o topo (veja lib/smart-copy.ts).
  useEffect(() => {
    if (!editor) return;
    return installSelectionGuard(editor.view.dom as HTMLElement);
  }, [editor]);

  // Caneta automática: padrão ligado em tablet/celular (toque), desligado no computador; a escolha fica guardada no aparelho.
  useEffect(() => {
    const coarse = !!window.matchMedia?.("(pointer: coarse)").matches;
    try {
      const raw = window.localStorage.getItem(PEN_AUTO_KEY);
      setPenAuto(raw === "1" ? true : raw === "0" ? false : coarse);
    } catch {
      setPenAuto(coarse);
    }
  }, []);

  // Linha de cima da barra de baixo (celular): volta como foi deixada neste aparelho.
  useEffect(() => {
    try {
      setDockMore(window.localStorage.getItem(DOCK_MORE_KEY) === "1");
    } catch {
      // armazenamento indisponível: começa fechada
    }
  }, []);

  // Botão "Adesivos" da barra de baixo: só quando este editor está dentro de um caderno (a biblioteca de adesivos fica no caderno).
  // Depende do editor porque a página só existe na tela depois que o editor fica pronto.
  useEffect(() => {
    setHasStickers(!!wrapRef.current?.closest(".nb-workspace"));
  }, [editor]);

  // Caneta automática: a caneta chegando perto (ou tocando) da página já abre a escrita à mão, sem apertar ✍ e sem fechar o teclado.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !editor) return;
    const onPen = (e: PointerEvent) => {
      if (e.pointerType !== "pen") return;
      if (!penAutoRef.current || overlayOnRef.current || penPausedRef.current || elementRef.current) return;
      if (editor.state.selection instanceof NodeSelection) return;
      setOverlayOn(true);
    };
    el.addEventListener("pointermove", onPen, { passive: true });
    el.addEventListener("pointerdown", onPen, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onPen);
      el.removeEventListener("pointerdown", onPen);
    };
  }, [editor]);

  // O texto digitado empurra a escrita à mão: quando o fim do texto desce ou sobe por causa de uma edição,
  // a escrita que está abaixo de onde você digitou desce ou sobe junto.
  // Mudanças de layout que NÃO vêm de digitação (outra largura, tela girada, imagem ou fonte que terminou de carregar)
  // levam a escrita junto com o bloco do texto ao lado do qual ela está (veja warpInk).
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!editor || !wrap) return;
    const dom = editor.view.dom as HTMLElement;
    const contentEnd = () => {
      const last = dom.lastElementChild as HTMLElement | null;
      if (!last) return 0;
      return last.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top;
    };
    contentEndRef.current = contentEnd();
    let raf = 0;
    let liveTimer = 0;
    let dead = false;
    const onTransaction = ({ transaction }: { transaction: { docChanged: boolean; getMeta: (key: string) => unknown } }) => {
      if (transaction.getMeta("toggleVisibilityOnly")) {
        // Recolher não é uma edição do conteúdo: nunca deslocar ou salvar a tinta.
        // A referência só é remedida depois que a tela assentou (dois quadros), e por um instante
        // nenhuma mudança de layout desloca a escrita — era isso que bagunçava tudo ao reabrir.
        toggleAtRef.current = performance.now();
        cancelAnimationFrame(raf);
        raf = 0;
        window.clearTimeout(liveTimer);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (dead) return;
          baselineRef.current = measureBlocks(dom, wrap, false);
          contentEndRef.current = contentEnd();
          const ranges = measureClosedToggleRanges(dom, wrap);
          setHiddenRanges((cur) => (sameRanges(cur, ranges) ? cur : ranges));
        }));
        return;
      }
      if (!transaction.docChanged) return;
      typingAtRef.current = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        raf = 0;
        const before = contentEndRef.current;
        const now = contentEnd();
        contentEndRef.current = now;
        const dy = now - before;
        if (!before || Math.abs(dy) < 2 || !layerRef.current.items.length || dom.querySelector('.toggle[data-open="false"]')) return;
        if (performance.now() - toggleAtRef.current < 900) return; // logo depois de recolher/reabrir: nada se desloca
        let y: number;
        try {
          y = editor.view.coordsAtPos(editor.state.selection.head).top - wrap.getBoundingClientRect().top;
        } catch {
          return;
        }
        reflowN.current += 1;
        setReflow({ n: reflowN.current, y, dy });
      });
    };
    // Layout mudou sem digitação: mede os blocos e leva a escrita junto. Durante a digitação (ou com a escrita aberta)
    // o empurrão da digitação cuida disso: aqui só se atualiza a referência, para não deslocar duas vezes.
    const live = () => {
      liveTimer = 0;
      if (dead || raf) return;
      const map = measureBlocks(dom, wrap, false);
      if (!map) return;
      const base = baselineRef.current;
      baselineRef.current = map;
      const ranges = measureClosedToggleRanges(dom, wrap);
      setHiddenRanges((cur) => (sameRanges(cur, ranges) ? cur : ranges));
      if (!base || overlayOnRef.current || dom.querySelector('.toggle[data-open="false"]') || performance.now() - typingAtRef.current < 800) return;
      if (performance.now() - toggleAtRef.current < 900) return; // recolher/reabrir nunca desloca a escrita
      warpInk(base, map);
    };
    // Mudanças que não vêm de edição (imagem carregando, janela girando) só atualizam a referência do empurrão
    // e pedem o reposicionamento da escrita.
    const refresh = () => {
      if (!raf) contentEndRef.current = contentEnd();
      if (dead) return;
      window.clearTimeout(liveTimer);
      liveTimer = window.setTimeout(live, 160);
    };
    editor.on("transaction", onTransaction);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(refresh) : null;
    ro?.observe(dom);
    dom.addEventListener("load", refresh, true);
    const fonts = (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
    fonts?.ready?.then(refresh).catch(() => undefined);
    return () => {
      dead = true;
      editor.off("transaction", onTransaction);
      ro?.disconnect();
      dom.removeEventListener("load", refresh, true);
      cancelAnimationFrame(raf);
      window.clearTimeout(liveTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Escrita feita em outra tela (outra largura, imagem que mudou de altura...): ao abrir a página, cada traço acompanha
  // o bloco do texto ao lado do qual foi escrito. Espera as imagens carregarem para medir as alturas certas.
  // Nada é salvo por isso: o que está guardado só muda quando você escreve ou digita (aí esta tela vira a referência).
  useEffect(() => {
    if (!editor) return;
    const startItems = layerRef.current.items;
    const ref = parseInkRef((initial as { inkRef?: unknown }).inkRef);
    let tries = 0;
    const iv = window.setInterval(() => {
      tries += 1;
      const wrap = wrapRef.current;
      const map = wrap ? measureBlocks(editor.view.dom as HTMLElement, wrap, true) : null;
      if (!map && tries < 12) return;
      window.clearInterval(iv);
      if (!map) return;
      baselineRef.current = map;
      if (wrap) setHiddenRanges(measureClosedToggleRanges(editor.view.dom as HTMLElement, wrap));
      // Já escreveu ou digitou escrita antes de a medida ficar pronta: a escrita já está nesta tela.
      if (!startItems.length || layerRef.current.items !== startItems) return;
      if (ref?.tops && ref.h && !editor.view.dom.querySelector('.toggle[data-open="false"]')) warpInk({ tops: ref.tops, h: ref.h, sigs: ref.sigs, w: ref.w }, map);
    }, 400);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // As ferramentas da escrita à mão ficam acima da barra de digitação (sem uma cobrir a outra).
  // A barra agora é flutuante (10px acima da borda), então soma-se essa folga à altura.
  // A altura muda quando a linha de cima da barra abre ou fecha (celular), por isso dockMore entra na lista.
  useEffect(() => {
    const root = document.documentElement;
    const el = dockRef.current;
    root.style.setProperty("--dock-h", el ? `${el.offsetHeight + 12}px` : "0px");
    return () => {
      root.style.setProperty("--dock-h", "0px");
    };
  }, [focused, sheet, source, overlayOn, dockMore]);

  // Várias imagens de uma vez (galeria, Drive, colar ou soltar): todas são enviadas e entram juntas, na ordem escolhida.
  // (Inserir uma por uma fazia cada imagem nova substituir a anterior, porque a recém-inserida fica selecionada.)
  async function insertImages(files: File[], pos?: number) {
    const e = editorRef.current;
    if (!e || !files.length) return;
    const total = files.length;
    setMessage(total > 1 ? `Enviando ${total} imagens…` : "Enviando imagem…");
    const urls = await uploadMany(files, (n) => {
      if (total > 1) setMessage(`Enviando imagens… ${n} de ${total}`);
    });
    const nodes: JSONContent[] = urls.filter((u): u is string => !!u).map((src) => ({ type: "image", attrs: { src } }));
    if (nodes.length) {
      if (pos === undefined) e.chain().focus().insertContent(nodes).run();
      else e.chain().focus().insertContentAt(pos, nodes).run();
    }
    const failed = total - nodes.length;
    setMessage(
      failed
        ? `Não foi possível enviar ${failed} ${failed === 1 ? "imagem" : "imagens"}. Confira se rodou o schema2.sql no Supabase e se você está logada.`
        : null
    );
  }
  imagesRef.current = insertImages;

  // Envia áudios/vídeos escolhidos (ou soltos na página) e insere um player para cada um, na posição do cursor.
  async function insertMediaFiles(files: File[], forced?: "audio" | "video") {
    const e = editorRef.current;
    if (!e || !files.length) return;
    for (const file of files) {
      const kind = forced ?? mediaKindOf(file);
      if (!kind) {
        setMessage(`“${file.name}” não parece ser um áudio ou vídeo que o navegador consegue tocar.`);
        continue;
      }
      setMessage(kind === "audio" ? "Enviando áudio…" : "Enviando vídeo… arquivos grandes podem demorar um pouco.");
      try {
        const url = await uploadMedia(file, extFromFile(file));
        const title = file.name.replace(/\.[^.]+$/, "");
        if (kind === "audio") {
          e.chain().focus().insertContent({ type: "audioNote", attrs: { url, title, description: "", duration: 0, recorded: false } }).run();
        } else {
          e.chain().focus().insertContent({ type: "videoNote", attrs: { kind: "file", url, title, subject: "", description: "" } }).run();
        }
        setMessage(null);
      } catch (cause) {
        setMessage(mediaErrorMessage(cause));
        return;
      }
    }
  }
  mediaRef.current = insertMediaFiles;

  // Salva a gravação feita no app: envia ao Storage e insere o player na página.
  async function saveRecording(data: RecordingData) {
    const e = editorRef.current;
    if (!e) throw new Error("O editor não está pronto. Tente de novo.");
    let url: string;
    try {
      url = await uploadMedia(data.blob, data.ext);
    } catch (cause) {
      throw new Error(mediaErrorMessage(cause));
    }
    const stamp = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    e.chain()
      .focus()
      .insertContent({
        type: "audioNote",
        attrs: { url, title: data.title || `Gravação ${stamp}`, description: data.description, duration: data.duration, recorded: true },
      })
      .run();
    setRecorder(false);
  }

  // Resultado da transcrição (resumo e/ou transcrição, já em HTML): entra na página, na posição do cursor.
  function insertTranscription(html: string) {
    const e = editorRef.current;
    if (e && html) e.chain().focus().insertContent(html).run();
    setTranscriber(false);
  }

  function insertVideoLink() {
    const e = editorRef.current;
    if (!e) return;
    const parsed = parseVideoLink(videoLinkValue);
    if (!parsed) {
      setVideoLinkError("Use o link de um vídeo do YouTube, do Vimeo ou de um arquivo .mp4. Exemplo: https://youtu.be/…");
      return;
    }
    e.chain().focus().insertContent({ type: "videoNote", attrs: { kind: parsed.kind, url: parsed.url, title: "", subject: "", description: "" } }).run();
    setVideoLinkBox(false);
    setVideoLinkValue("");
    setVideoLinkError(null);
  }

  // Copia a página toda (texto, títulos, cores, listas, tabelas, avisos e imagens) pronta para colar em outro app.
  async function copyWholePage() {
    const e = editorRef.current;
    if (!e) return;
    armScrollGuard();
    const result = await copyRich(richClipboard(e.view, new Slice(e.state.doc.content, 0, 0)));
    setMessage(
      result === "rich"
        ? "Página copiada com a formatação. Cole no Google Docs, Word ou outro app."
        : result === "plain"
          ? "Página copiada só como texto (o aparelho não liberou a formatação)."
          : "Não foi possível copiar. Selecione o texto e use Copiar."
    );
    if (result) window.setTimeout(() => setMessage((m) => (m && m.startsWith("Página copiada") ? null : m)), 5000);
  }

  // Botão "Copiar" da barrinha de seleção: copia só o trecho selecionado, com a formatação,
  // sem abrir teclado, sem mexer na seleção e sem a tela pular.
  async function copySelection() {
    const e = editorRef.current;
    if (!e || e.state.selection.empty) return;
    armScrollGuard();
    const result = await copyRich(richClipboard(e.view, e.state.selection.content()));
    setMessage(
      result === "rich"
        ? "Texto copiado com a formatação."
        : result === "plain"
          ? "Texto copiado (só o texto, sem formatação)."
          : "Não foi possível copiar. Toque e segure no texto e use o menu do aparelho."
    );
    if (result) window.setTimeout(() => setMessage((m) => (m && m.startsWith("Texto copiado") ? null : m)), 2500);
  }

  // Botão "Parágrafo" da barrinha de seleção: seleciona o parágrafo inteiro onde a seleção está.
  // Muda só a seleção (sem focar de novo), para o teclado não subir e a tela não rolar.
  function selectParagraph() {
    const e = editorRef.current;
    if (!e) return;
    const { $from } = e.state.selection;
    if (!$from.parent.isTextblock) return;
    e.view.dispatch(e.state.tr.setSelection(TextSelection.create(e.state.doc, $from.start(), $from.end())));
  }

  // Botão "+ Parágrafo": estica a seleção até o fim do próximo parágrafo. Cada toque leva mais um, então dá para
  // selecionar um texto longo sem arrastar a alça pela tela.
  function extendSelection() {
    const e = editorRef.current;
    if (!e) return;
    const { doc, selection } = e.state;
    const { from, to } = selection;
    const found: { end: number | null } = { end: null };
    doc.nodesBetween(to, doc.content.size, (node, pos) => {
      if (found.end !== null) return false;
      if (node.isTextblock) {
        const stop = pos + node.nodeSize - 1;
        if (stop > to) found.end = stop;
        return false;
      }
      return true;
    });
    if (found.end === null) return;
    e.view.dispatch(e.state.tr.setSelection(TextSelection.create(doc, from, found.end)));
  }

  // Botão "Tudo": seleciona a página inteira.
  function selectEverything() {
    const e = editorRef.current;
    if (!e) return;
    e.view.dispatch(e.state.tr.setSelection(new AllSelection(e.state.doc)));
  }

  // Botão "Colar imagem": lê a área de transferência (precisa de toque do usuário e HTTPS).
  async function pasteImageFromClipboard() {
    try {
      if (!navigator.clipboard?.read) throw new Error("sem suporte");
      const clips = await navigator.clipboard.read();
      const files: File[] = [];
      for (const clip of clips) {
        const type = clip.types.find((t) => t.startsWith("image/"));
        if (!type) continue;
        const blob = await clip.getType(type);
        files.push(new File([blob], `colada.${fileExtension({ type })}`, { type }));
      }
      if (!files.length) {
        setMessage("Não achei nenhuma imagem copiada. Copie a imagem primeiro e toque em Colar imagem de novo.");
        return;
      }
      await insertImages(files);
    } catch {
      setMessage("O navegador não liberou a área de transferência. Toque e segure na página e escolha Colar.");
    }
  }

  // Aceita vários arquivos de uma vez (PDFs ou imagens): todos são enviados e entram juntos, na ordem escolhida.
  // Inseridos de uma vez só: um por vez, cada arquivo novo substituía o anterior (o recém-inserido fica selecionado).
  async function send(files: File[], kind: "image" | "pdf") {
    if (!files.length || !editor) return;
    const total = files.length;
    setMessage(total > 1 ? `Enviando ${total} arquivos…` : "Enviando arquivo…");
    const urls = await uploadMany(files, (n) => {
      if (total > 1) setMessage(`Enviando arquivos… ${n} de ${total}`);
    });
    const nodes: JSONContent[] = [];
    urls.forEach((url, index) => {
      if (!url) return;
      nodes.push(kind === "image" ? { type: "image", attrs: { src: url } } : { type: "fileCard", attrs: { url, name: files[index].name } });
    });
    if (nodes.length) editor.chain().focus().insertContent(nodes).run();
    const failed = total - nodes.length;
    setMessage(
      failed
        ? `Não foi possível enviar ${failed} ${failed === 1 ? "arquivo" : "arquivos"}. Confira se rodou o schema2.sql no Supabase.`
        : null
    );
  }

  // Imagens e PDFs: com o Google Drive configurado, pergunta de onde (aparelho ou Drive); sem ele, abre direto o seletor do aparelho.
  function openSource(kind: "image" | "pdf") {
    if (!driveConfig()) {
      fromDevice(kind);
      return;
    }
    setSheet(null);
    setSource(kind);
  }

  function fromDevice(kind: "image" | "pdf") {
    setSource(null);
    (kind === "image" ? imageInput : pdfInput).current?.click();
  }

  // Abre o seletor do Drive (pastas, Drives compartilhados, várias escolhas), baixa o que foi marcado e insere tudo junto.
  // Google Docs e Slides entram como PDF.
  async function fromDrive(kind: "image" | "pdf") {
    setSource(null);
    setMessage("Conectando ao Google Drive…");
    try {
      const result = await pickFromDrive({
        mimeTypes: [...(kind === "image" ? DRIVE_MIME.images : DRIVE_MIME.pdf)],
        onProgress: (p) => setMessage(`Baixando do Drive (${p.fileIndex + 1} de ${p.fileCount}): ${p.name}`),
      });
      if (result.files.length) await send(result.files, kind);
      else setMessage(null);
      if (result.failures.length) setMessage(result.failures.slice(0, 2).map((f) => f.message).join(" "));
    } catch (cause) {
      if (cause instanceof DriveError && cause.kind === "cancelled") {
        setMessage(null);
        return;
      }
      setMessage(cause instanceof Error ? cause.message : "Não consegui acessar o Google Drive agora.");
    }
  }

  // Botão "Adesivos" da barra de baixo: abre (ou fecha) a biblioteca de adesivos do caderno, a mesma do botão "Adesivos" do topo da página.
  // A biblioteca mora no caderno que envolve este editor; aqui só se aperta o botão dela. Ela abre fixa logo acima da barra (veja editor-toolbars.css).
  function toggleStickers() {
    const root = wrapRef.current?.closest(".nb-workspace");
    const toggle = Array.from(root?.querySelectorAll<HTMLButtonElement>(".nb-sticker-drawer-toggle") ?? []).find((b) => b.textContent?.includes("Adesivos"));
    if (toggle) toggle.click();
    else setMessage("Não achei a biblioteca de adesivos desta página.");
  }

  function insertSite() {
    if (!editor) return;
    let raw = linkValue.trim();
    if (!raw) return;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
    try {
      const u = new URL(raw);
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("protocolo");
      if (!u.hostname.includes(".")) throw new Error("host");
      editor.chain().focus().insertContent({ type: "webEmbed", attrs: { url: u.toString(), title: "" } }).run();
      setLinkBox(false);
      setLinkValue("");
      setLinkError(null);
    } catch {
      setLinkError("Esse endereço não parece válido. Exemplo: https://www.gov.br/anvisa");
    }
  }

  const exportPdf = () => {
    if (!editor) return;
    const ok = exportEditorAsPdf(editor, "anotacao");
    if (!ok) setMessage("O navegador bloqueou a abertura da janela de impressão.");
    else setMessage(null);
  };

  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const keep = (e: React.MouseEvent) => e.preventDefault();
  // No toque, a barrinha abre embaixo da seleção (em cima fica o menu do próprio aparelho).
  const coarse = typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;

  // Botão "Maria" da barrinha de seleção: pede à Maria para editar somente o trecho selecionado.
  const askMariaSelection = () => {
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to, "\n\n").trim();
    if (!selected) return;
    onAskMaria?.(selected, (replacement) => {
      const current = editor.state.doc.textBetween(from, to, "\n\n").trim();
      if (current !== selected) { setMessage("O trecho mudou enquanto a Maria preparava a sugestão. Selecione-o novamente."); return; }
      const html = markdownToHtml(replacement);
      const parsed = new window.DOMParser().parseFromString(html, "text/html");
      const slice = PMDOMParser.fromSchema(editor.schema).parseSlice(parsed.body, { preserveWhitespace: true });
      editor.view.dispatch(editor.state.tr.replaceRange(from, to, slice).scrollIntoView());
      editor.commands.focus();
      setMessage("Trecho atualizado. O restante da página foi preservado.");
    });
  };

  const chip = (label: string, run: () => void, active = false, aria?: string) => (
    <button type="button" key={label} aria-label={aria ?? label} className={active ? "chip on" : "chip"} onClick={run}>
      {label}
    </button>
  );
  const items = slash ? filtered(slash.query) : [];

  return (
    <div className="editor">
      <BubbleMenu
        editor={editor}
        tippyOptions={{ duration: 100, placement: coarse ? "bottom" : "top", offset: coarse ? [0, 44] : [0, 10], maxWidth: "none" }}
      >
        <SelectionBar
          editor={editor}
          holding={holding}
          onMaria={askMariaSelection}
          onCopy={() => { void copySelection(); }}
          onSelectParagraph={selectParagraph}
          onExtend={extendSelection}
          onSelectAll={selectEverything}
          onPdf={exportPdf}
          onMore={() => setSheet(sheet === "format" ? null : "format")}
        />
      </BubbleMenu>

      {/* Barrinha de cor do destaque: aparece em cima do quadro quando o cursor está dentro dele (sem texto selecionado). */}
      <BubbleMenu
        editor={editor}
        pluginKey="calloutBar"
        shouldShow={({ editor: e, state }) => e.isActive("callout") && state.selection.empty}
        tippyOptions={{
          duration: 100,
          placement: "top",
          offset: [0, 8],
          maxWidth: "none",
          getReferenceClientRect: () => calloutRect(editor),
        }}
      >
        <CalloutBar editor={editor} />
      </BubbleMenu>

      <MediaIndex editor={editor} />
      <div ref={wrapRef} style={{ position: "relative" }}>
        <EditorContent editor={editor} />
        <InkOverlay
          key={inkKey}
          layer={layer}
          onChange={changeLayer}
          active={overlayOn}
          onClose={() => {
            // Em modo automático, "Pausar" impede a caneta de reabrir a escrita sozinha até você tocar em ✍ de novo.
            if (penAutoRef.current) penPausedRef.current = true;
            setOverlayOn(false);
          }}
          auto={penAuto}
          onAutoChange={changePenAuto}
          reflow={reflow}
          hiddenRanges={hiddenRanges}
        />
      </div>
      <TableGrip editor={editor} />
      {message && <p className="notice">{message}</p>}
      {slash && items.length > 0 && (
        <div className="slash" style={{ top: slash.top, left: slash.left }} onMouseDown={keep} role="listbox" aria-label="Inserir bloco">
          {items.map((it, i) => (
            <button
              type="button"
              key={it.label}
              role="option"
              aria-selected={i === slashIndex}
              className={i === slashIndex ? "slash-item on" : "slash-item"}
              onClick={() => pickSlash(it)}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}

      {(focused || sheet) && (
        <>
          {sheet === "insert" && <InsertSheet editor={editor} items={allItems} onDone={() => setSheet(null)} />}

          {source && (
            <div className="sheet" onMouseDown={keep}>
              <p className="sheet-label">{source === "image" ? "Adicionar imagens de…" : "Adicionar PDFs de…"}</p>
              <div className="sheet-row">
                {chip("📱 Do aparelho", () => fromDevice(source))}
                {chip("☁️ Google Drive", () => { void fromDrive(source); })}
                {chip("Cancelar", () => setSource(null))}
              </div>
            </div>
          )}

          {sheet === "format" && (
            <div className="sheet" onMouseDown={keep}>
              <div className="sheet-row">
                {chip("B", () => chain().toggleBold().run(), editor.isActive("bold"), "Negrito")}
                {chip("I", () => chain().toggleItalic().run(), editor.isActive("italic"), "Itálico")}
                {chip("U", () => chain().toggleUnderline().run(), editor.isActive("underline"), "Sublinhado")}
                {chip("S", () => chain().toggleStrike().run(), editor.isActive("strike"), "Tachado")}
                {chip("<>", () => chain().toggleCode().run(), editor.isActive("code"), "Código em linha")}
              </div>
              <div className="sheet-row">
                {chip("H1", () => chain().toggleHeading({ level: 1 }).run(), editor.isActive("heading", { level: 1 }), "Título 1")}
                {chip("H2", () => chain().toggleHeading({ level: 2 }).run(), editor.isActive("heading", { level: 2 }), "Título 2")}
                {chip("H3", () => chain().toggleHeading({ level: 3 }).run(), editor.isActive("heading", { level: 3 }), "Título 3")}
                {chip("Citação", () => chain().toggleBlockquote().run(), editor.isActive("blockquote"))}
                {chip("Código", () => chain().toggleCodeBlock().run(), editor.isActive("codeBlock"), "Bloco de código")}
              </div>
              <div className="sheet-row">
                {chip("Esquerda", () => chain().setTextAlign("left").run(), editor.isActive({ textAlign: "left" }))}
                {chip("Centro", () => chain().setTextAlign("center").run(), editor.isActive({ textAlign: "center" }))}
                {chip("Direita", () => chain().setTextAlign("right").run(), editor.isActive({ textAlign: "right" }))}
                {chip("Justificado", () => chain().setTextAlign("justify").run(), editor.isActive({ textAlign: "justify" }))}
              </div>
              <FontFamilyPicker editor={editor} />
              <p className="sheet-label">Tamanho da fonte</p>
              <div className="sheet-row">
                {SIZES.map((s) =>
                  chip(
                    s.name,
                    () => (s.v ? chain().setFontSize(s.v).run() : chain().unsetFontSize().run()),
                    s.v ? editor.isActive("textStyle", { fontSize: s.v }) : false,
                    `Tamanho ${s.name}`
                  )
                )}
                {chip("Personalizado", () => {
                  const value = window.prompt("Digite o tamanho da fonte em pixels:", "22");
                  if (value === null) return;
                  const size = Number(value);
                  if (!Number.isFinite(size) || size < 6 || size > 100) {
                    window.alert("Digite um tamanho entre 6 e 100 pixels.");
                    return;
                  }
                  chain().setFontSize(`${size}px`).run();
                })}
              </div>
              <p className="sheet-label">Cor do texto</p>
              <div className="sheet-row">
                {TEXT_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c.name}
                    aria-label={`Cor ${c.name}`}
                    className="swatch"
                    style={{ background: c.v ?? "var(--ink)" }}
                    onClick={() => (c.v ? chain().setColor(c.v).run() : chain().unsetColor().run())}
                  />
                ))}
              </div>
              <p className="sheet-label">Marca-texto</p>
              <div className="sheet-row">
                {MARKERS.map((c) => (
                  <button
                    type="button"
                    key={c.name}
                    aria-label={`Marca-texto ${c.name}`}
                    className="swatch"
                    style={{ background: c.v }}
                    onClick={() => chain().setHighlight({ color: c.v }).run()}
                  />
                ))}
                {chip("Tirar", () => chain().unsetHighlight().run(), false, "Tirar marca-texto")}
              </div>
              {editor.isActive("callout") && (
                <>
                  <p className="sheet-label">Personalizar bloco de destaque</p>
                  <div className="sheet-row">
                    <span className="sheet-label">Fundo:</span>
                    {["#fef3c7", "#dcfce7", "#dbeafe", "#fce7f3", "#ede9fe", "#fee2e2", "#f3f4f6", "#ffffff"].map((color) => (
                      <button type="button" key={color} aria-label={`Fundo ${color}`} className="swatch" style={{ background: color }} onClick={() => chain().updateAttributes("callout", { backgroundColor: color }).run()} />
                    ))}
                    {chip("Personalizada", () => {
                      const color = window.prompt("Digite a cor de fundo em hexadecimal:", "#fff3cd");
                      if (color && /^#[0-9a-fA-F]{6}$/.test(color)) chain().updateAttributes("callout", { backgroundColor: color }).run();
                    })}
                  </div>
                  <div className="sheet-row">
                    <span className="sheet-label">Texto:</span>
                    {["#1b2430", "#991b1b", "#166534", "#1d4ed8", "#6b21a8", "#9d174d", "#ffffff"].map((color) => (
                      <button type="button" key={color} aria-label={`Texto ${color}`} className="swatch" style={{ background: color }} onClick={() => chain().updateAttributes("callout", { textColor: color }).run()} />
                    ))}
                    {chip("Personalizada", () => {
                      const color = window.prompt("Digite a cor do texto em hexadecimal:", "#1b2430");
                      if (color && /^#[0-9a-fA-F]{6}$/.test(color)) chain().updateAttributes("callout", { textColor: color }).run();
                    })}
                  </div>
                  <div className="sheet-row">
                    {chip("Restaurar cores", () => chain().updateAttributes("callout", { backgroundColor: null, textColor: null }).run())}
                  </div>
                </>
              )}
              {editor.isActive("table") && (
                <>
                  <p className="sheet-label">Tabela</p>
                  <div className="sheet-row">
                    {chip("+ Linha", () => chain().addRowAfter().run())}
                    {chip("+ Coluna", () => chain().addColumnAfter().run())}
                    {chip("− Linha", () => chain().deleteRow().run())}
                    {chip("− Coluna", () => chain().deleteColumn().run())}
                    {chip("Apagar tabela", () => chain().deleteTable().run())}
                  </div>
                  <TableFormatting editor={editor} />
                </>
              )}
            </div>
          )}

          <div
            ref={dockRef}
            className={dockMore ? "dock more" : "dock"}
            onMouseDown={keep}
            role="toolbar"
            aria-label="Ferramentas de escrita"
          >
            {/* Linha de cima (celular: abre no botão ⋯). No computador e no tablet tudo fica em uma linha só. */}
            <div className="dock-row dock-extra">
              <div className="dock-group dock-media" aria-label="Mídia e escrita manual">
                <button type="button" title="Inserir imagem" aria-label="Inserir imagem" onClick={() => openSource("image")}>
                  <ImagePlus size={18} />
                </button>

                <button type="button" title="Escrever à mão" aria-label="Escrever à mão sobre a página inteira" onClick={startOverlay}>
                  <PenLine size={18} />
                </button>

                <button type="button" title="Gravar áudio" aria-label="Gravar áudio" onClick={() => setRecorder(true)}>
                  <Mic size={18} />
                </button>

                <button type="button" title="Gravar e transcrever (resumo ou texto)" aria-label="Gravar e transcrever áudio" onClick={() => setTranscriber(true)}>
                  <AudioLines size={18} />
                </button>

                <button type="button" title="Baixar PDF" aria-label="Baixar PDF" className="pdf-export-btn" onClick={exportPdf}>
                  <FileDown size={18} />
                </button>
              </div>

              <span className="dock-divider d3" aria-hidden="true" />

              <button
                type="button"
                className="dock-close"
                title="Fechar teclado"
                aria-label="Fechar teclado"
                onClick={() => editor.commands.blur()}
              >
                <ChevronDown size={19} />
              </button>
            </div>

            {/* Linha de baixo: o que se usa o tempo todo. */}
            <div className="dock-row dock-main">
              <div className="dock-group dock-insert" aria-label="Inserção e formatação">
                <button
                  type="button"
                  title="Inserir bloco"
                  aria-label="Inserir bloco"
                  className={sheet === "insert" ? "on" : ""}
                  aria-pressed={sheet === "insert"}
                  onClick={() => setSheet(sheet === "insert" ? null : "insert")}
                >
                  <Plus size={19} />
                </button>

                <button
                  type="button"
                  title="Mais opções de formatação"
                  aria-label="Formatação do texto"
                  className={sheet === "format" ? "on" : ""}
                  aria-pressed={sheet === "format"}
                  onClick={() => setSheet(sheet === "format" ? null : "format")}
                >
                  <Type size={19} />
                </button>

                {hasStickers && (
                  <button type="button" title="Adesivos" aria-label="Adesivos" onClick={toggleStickers}>
                    <Sticker size={19} />
                  </button>
                )}
              </div>

              <span className="dock-divider d1" aria-hidden="true" />

              <div className="dock-group dock-quick" aria-label="Formatação rápida">
                <button
                  type="button"
                  title="Negrito"
                  aria-label="Negrito"
                  className={editor.isActive("bold") ? "on" : ""}
                  aria-pressed={editor.isActive("bold")}
                  onClick={() => chain().toggleBold().run()}
                >
                  <Bold size={18} />
                </button>

                <button
                  type="button"
                  title="Itálico"
                  aria-label="Itálico"
                  className={editor.isActive("italic") ? "on" : ""}
                  aria-pressed={editor.isActive("italic")}
                  onClick={() => chain().toggleItalic().run()}
                >
                  <Italic size={18} />
                </button>

                <button
                  type="button"
                  title="Marca-texto"
                  aria-label="Marca-texto amarelo"
                  className={editor.isActive("highlight") ? "on" : ""}
                  aria-pressed={editor.isActive("highlight")}
                  onClick={() => chain().toggleHighlight({ color: MARKERS[0].v }).run()}
                >
                  <Highlighter size={18} />
                </button>

                <button
                  type="button"
                  title="Lista com marcadores"
                  aria-label="Lista com marcadores"
                  className={editor.isActive("bulletList") ? "on" : ""}
                  aria-pressed={editor.isActive("bulletList")}
                  onClick={() => chain().toggleBulletList().run()}
                >
                  <List size={18} />
                </button>

                <button
                  type="button"
                  title="Lista de tarefas"
                  aria-label="Lista de tarefas"
                  className={editor.isActive("taskList") ? "on" : ""}
                  aria-pressed={editor.isActive("taskList")}
                  onClick={() => chain().toggleTaskList().run()}
                >
                  <ListTodo size={18} />
                </button>
              </div>

              <span className="dock-divider d2" aria-hidden="true" />

              <div className="dock-group dock-history" aria-label="Histórico de edição">
                <button type="button" title="Desfazer" aria-label="Desfazer" disabled={!editor.can().undo()} onClick={() => chain().undo().run()}>
                  <Undo2 size={18} />
                </button>

                <button type="button" title="Refazer" aria-label="Refazer" disabled={!editor.can().redo()} onClick={() => chain().redo().run()}>
                  <Redo2 size={18} />
                </button>
              </div>

              <button
                type="button"
                className={dockMore ? "dock-more on" : "dock-more"}
                title={dockMore ? "Ocultar imagem, caneta, áudio e PDF" : "Mais: imagem, caneta, áudio, PDF e fechar teclado"}
                aria-label={dockMore ? "Ocultar mais ferramentas" : "Mostrar mais ferramentas"}
                aria-expanded={dockMore}
                onClick={() => changeDockMore(!dockMore)}
              >
                <MoreHorizontal size={19} />
              </button>
            </div>
          </div>
        </>
      )}

      {linkBox && (
        <div className="sheet link-box" onMouseDown={(e) => e.stopPropagation()}>
          <label className="link-box-label" htmlFor="site-url">Endereço do site</label>
          <input
            id="site-url"
            className="link-box-input"
            type="url"
            inputMode="url"
            autoFocus
            placeholder="https://…"
            value={linkValue}
            onChange={(e) => { setLinkValue(e.target.value); setLinkError(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); insertSite(); } if (e.key === "Escape") setLinkBox(false); }}
          />
          {linkError && <p className="link-box-error">{linkError}</p>}
          <div className="sheet-row">
            <button type="button" className="chip on" onClick={insertSite}>Incorporar</button>
            <button type="button" className="chip" onClick={() => setLinkBox(false)}>Cancelar</button>
          </div>
        </div>
      )}

      {videoLinkBox && (
        <div className="sheet link-box" onMouseDown={(e) => e.stopPropagation()}>
          <label className="link-box-label" htmlFor="video-url">Link do vídeo (YouTube, Vimeo ou .mp4)</label>
          <input
            id="video-url"
            className="link-box-input"
            type="url"
            inputMode="url"
            autoFocus
            placeholder="https://youtu.be/…"
            value={videoLinkValue}
            onChange={(e) => { setVideoLinkValue(e.target.value); setVideoLinkError(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); insertVideoLink(); } if (e.key === "Escape") setVideoLinkBox(false); }}
          />
          {videoLinkError && <p className="link-box-error">{videoLinkError}</p>}
          <div className="sheet-row">
            <button type="button" className="chip on" onClick={insertVideoLink}>Inserir vídeo</button>
            <button type="button" className="chip" onClick={() => setVideoLinkBox(false)}>Cancelar</button>
          </div>
        </div>
      )}

      {recorder && <AudioRecorder onClose={() => setRecorder(false)} onSave={saveRecording} />}
      {transcriber && <TranscribeRecorder onClose={() => setTranscriber(false)} onInsert={insertTranscription} />}

      <input ref={imageInput} type="file" accept="image/*" multiple hidden onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; void send(files, "image"); }} />
      <input ref={pdfInput} type="file" accept="application/pdf" multiple hidden onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; void send(files, "pdf"); }} />
      <input ref={audioInput} type="file" accept="audio/*,.m4a,.mp3,.wav,.ogg,.aac,.opus,.flac,.webm" multiple hidden onChange={(e) => { void insertMediaFiles(Array.from(e.target.files ?? []), "audio"); e.target.value = ""; }} />
      <input ref={videoInput} type="file" accept="video/*,.mp4,.mov,.m4v,.webm" multiple hidden onChange={(e) => { void insertMediaFiles(Array.from(e.target.files ?? []), "video"); e.target.value = ""; }} />
    </div>
  );
}
