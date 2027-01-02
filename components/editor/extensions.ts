import { Extension, Node, mergeAttributes } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import Image from "@tiptap/extension-image";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { normalizeStrokes } from "../../lib/image-strokes";
import ImageView from "./ImageView";
import PdfCardView from "./PdfCardView";
import WebEmbedView from "./WebEmbedView";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fontSize: {
      setFontSize: (size: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
  }
}

// Tamanho da fonte (guardado dentro da marca "textStyle").
export const FontSize = Extension.create({
  name: "fontSize",
  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (el: HTMLElement) => el.style.fontSize || null,
            renderHTML: (attrs: Record<string, unknown>) =>
              attrs.fontSize ? { style: `font-size: ${attrs.fontSize}` } : {},
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setFontSize: (size: string) => ({ chain }) => chain().setMark("textStyle", { fontSize: size }).run(),
      unsetFontSize: () => ({ chain }) =>
        chain().setMark("textStyle", { fontSize: null }).removeEmptyTextStyle().run(),
    };
  },
});

// Imagem com largura salva (para lembrar o tamanho que você escolheu).
export const ImageWithWidth = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const w = parseInt(el.getAttribute("width") ?? "", 10);
          return Number.isFinite(w) ? w : null;
        },
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.width ? { width: attrs.width, style: `width:${attrs.width}px;max-width:100%` } : {},
      },
      // Lado a lado: fração da linha (ex.: 50 = duas imagens por linha, 33 = três). Vazio = imagem normal.
      span: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const v = parseInt(el.getAttribute("data-span") ?? "", 10);
          return Number.isFinite(v) && v >= 10 && v < 100 ? v : null;
        },
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.span
            ? {
                "data-span": String(attrs.span),
                style: `display:inline-block;vertical-align:top;width:calc(${attrs.span}% - 9px);margin:0 8px 8px 0`,
              }
            : {},
      },
      // Onde a imagem fica na linha: esquerda, centro ou direita.
      align: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const v = el.getAttribute("data-align");
          return v === "left" || v === "center" || v === "right" ? v : null;
        },
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.align === "center"
            ? { "data-align": "center", style: "display:block;margin-left:auto;margin-right:auto" }
            : attrs.align === "right"
              ? { "data-align": "right", style: "display:block;margin-left:auto" }
              : attrs.align === "left"
                ? { "data-align": "left" }
                : {},
      },
      // Imagem ao lado do texto: fica à esquerda ou à direita e o texto escreve em volta dela. Vazio = imagem normal.
      wrap: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const v = el.getAttribute("data-wrap");
          return v === "left" || v === "right" ? v : null;
        },
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.wrap === "left"
            ? { "data-wrap": "left", style: "float:left;margin:4px 14px 8px 0;max-width:60%" }
            : attrs.wrap === "right"
              ? { "data-wrap": "right", style: "float:right;margin:4px 0 8px 14px;max-width:60%" }
              : {},
      },
      // Desenho feito por cima da imagem (coordenadas de 0 a 1). Guardado no bloco; a imagem original não muda.
      strokes: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const list = normalizeStrokes(el.getAttribute("data-strokes"));
          return list.length ? list : null;
        },
        renderHTML: (attrs: Record<string, unknown>) => {
          const list = normalizeStrokes(attrs.strokes);
          return list.length ? { "data-strokes": JSON.stringify(list) } : {};
        },
      },
    };
  },
});

export const ResizableImage = ImageWithWidth.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },
});

// Bloco de destaque (callout): quadro colorido com fundo e cor do texto escolhidos pela barrinha de cor.
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      icon: {
        default: "💡",
        rendered: false,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-icon") ?? "💡",
      },
      backgroundColor: {
        default: null,
        rendered: false,
        parseHTML: (el: HTMLElement) => el.style.backgroundColor || null,
      },
      textColor: {
        default: null,
        rendered: false,
        parseHTML: (el: HTMLElement) => el.style.color || null,
      },
    };
  },
  parseHTML() {
    // O conteúdo fica em ".callout-body"; quando o HTML vem sem essa camada (ex.: copiado para o Google Docs e de volta),
    // o próprio quadro é o conteúdo. Antes o destaque colado chegava vazio.
    return [
      {
        tag: "div[data-callout]",
        contentElement: (node: globalThis.Node) => ((node as HTMLElement).querySelector(".callout-body") ?? node) as HTMLElement,
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    const styles = [
      node.attrs.backgroundColor
        ? `background-color: ${node.attrs.backgroundColor}`
        : "",
      node.attrs.textColor
        ? `color: ${node.attrs.textColor}`
        : "",
    ].filter(Boolean).join("; ");

    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-callout": "",
        "data-icon": node.attrs.icon,
        class: "callout",
        style: styles || null,
      }),
      ["div", { class: "callout-body" }, 0],
    ];
  },
});

// Lista recolhível (toggle): a primeira linha é o título; o resto some ao recolher.
// Visibility changes are tagged so the ink layer does not treat them as text edits.
export const Toggle = Node.create({
  name: "toggle",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    // hiddenH: altura (px) do conteúdo escondido, medida ao recolher. É ela que permite esconder também a
    // escrita à mão e os adesivos que estão dentro do bloco, sem deslocar nada ao reabrir.
    return { open: { default: true, rendered: false }, hiddenH: { default: 0, rendered: false } };
  },
  parseHTML() {
    return [{ tag: "div[data-toggle]", contentElement: ".toggle-content" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-toggle": "" }), ["div", { class: "toggle-content" }, 0]];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement("div");
      dom.className = "toggle";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toggle-btn";
      btn.contentEditable = "false";
      btn.setAttribute("aria-label", "Abrir ou recolher");
      const contentDOM = document.createElement("div");
      contentDOM.className = "toggle-content";
      // Selo discreto do que está escondido (quantos blocos), visível só com o recolhível fechado.
      const chip = document.createElement("span");
      chip.className = "toggle-count";
      chip.contentEditable = "false";
      chip.setAttribute("aria-hidden", "true");
      dom.append(btn, contentDOM, chip);

      let current = node;
      const paint = () => {
        const open = !!current.attrs.open;
        dom.dataset.open = String(open);
        dom.dataset.hiddenH = String(Math.round(Number(current.attrs.hiddenH) || 0));
        btn.textContent = "▾";
        btn.setAttribute("aria-expanded", String(open));
        btn.setAttribute("aria-label", open ? "Recolher" : "Abrir");
        const hidden = Math.max(0, current.childCount - 1);
        chip.textContent = !open && hidden > 0 ? `${hidden} ${hidden === 1 ? "bloco" : "blocos"} escondido${hidden === 1 ? "" : "s"}` : "";
        chip.style.display = chip.textContent ? "" : "none";
      };
      paint();
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => {
        const pos = getPos();
        if (typeof pos !== "number") return;
        const open = !!current.attrs.open;
        let hiddenH = Number(current.attrs.hiddenH) || 0;
        if (open) {
          // Mede o que vai sumir ANTES de recolher (a altura do conteúdo abaixo do título).
          const first = contentDOM.firstElementChild as HTMLElement | null;
          const bottom = contentDOM.getBoundingClientRect().bottom;
          const titleBottom = first ? first.getBoundingClientRect().bottom : bottom;
          hiddenH = Math.max(0, Math.round(bottom - titleBottom));
        }
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, open: !open, hiddenH }).setMeta("toggleVisibilityOnly", true)
        );
      });
      return {
        dom,
        contentDOM,
        update(updated) {
          if (updated.type !== current.type) return false;
          current = updated;
          paint();
          return true;
        },
      };
    };
  },
});

// PDF anexado: aparece aberto dentro da página (com zoom e anotações).
// O HTML de reserva continua sendo um link que abre o arquivo em outra aba.
export const FileCard = Node.create({
  name: "fileCard",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      url: { default: "", rendered: false, parseHTML: (el: HTMLElement) => el.getAttribute("href") ?? "" },
      name: { default: "arquivo", rendered: false, parseHTML: (el: HTMLElement) => el.getAttribute("data-name") ?? "arquivo" },
    };
  },
  parseHTML() {
    return [{ tag: "a[data-file-card]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "a",
      mergeAttributes(HTMLAttributes, {
        href: node.attrs.url,
        target: "_blank",
        rel: "noopener",
        class: "file-card",
        "data-file-card": "",
        "data-name": node.attrs.name,
      }),
      `📄 ${node.attrs.name}`,
    ];
  },
  addNodeView() {
    // stopEvent: o editor não interfere nos toques e na caneta dentro do leitor.
    return ReactNodeViewRenderer(PdfCardView, { stopEvent: () => true });
  },
});

// Site incorporado: aparece dentro da página (ou em modo leitura, quando o site não permite).
// O HTML de reserva continua sendo um link que abre o site em outra aba.
export const WebEmbed = Node.create({
  name: "webEmbed",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      url: { default: "", rendered: false, parseHTML: (el: HTMLElement) => el.getAttribute("href") ?? "" },
      title: { default: "", rendered: false, parseHTML: (el: HTMLElement) => el.getAttribute("data-title") ?? "" },
    };
  },
  parseHTML() {
    return [{ tag: "a[data-web-embed]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "a",
      mergeAttributes(HTMLAttributes, {
        href: node.attrs.url,
        target: "_blank",
        rel: "noopener",
        class: "file-card",
        "data-web-embed": "",
        "data-title": node.attrs.title,
      }),
      `🌐 ${node.attrs.title || node.attrs.url}`,
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(WebEmbedView, { stopEvent: () => true });
  },
});

// Etiquetas decorativas editáveis: adesivo pastel, pílula e fita washi.
export const StickerLabel = Node.create({
  name: "stickerLabel",
  group: "block",
  content: "inline*",
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: "label",
        parseHTML: (el: HTMLElement) => el.getAttribute("data-sticker-variant") || "label",
        renderHTML: (attrs: Record<string, unknown>) => ({ "data-sticker-variant": String(attrs.variant || "label") }),
      },
      color: {
        default: "rose",
        parseHTML: (el: HTMLElement) => el.getAttribute("data-sticker-color") || "rose",
        renderHTML: (attrs: Record<string, unknown>) => ({ "data-sticker-color": String(attrs.color || "rose") }),
      },
    };
  },
  parseHTML() { return [{ tag: "div[data-sticker-label]" }]; },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-sticker-label": "", class: "sticker-label" }), 0];
  },
});

// Garante sempre uma linha livre no fim da página, para continuar escrevendo depois de tabelas, imagens etc.
export const TrailingNode = Extension.create({
  name: "trailingNode",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("trailingNode"),
        appendTransaction: (_transactions, _old, state) => {
          const { doc, tr, schema } = state;
          const last = doc.lastChild;
          if (last && last.type.name !== "paragraph") {
            return tr.insert(doc.content.size, schema.nodes.paragraph.create());
          }
          return null;
        },
      }),
    ];
  },
});
