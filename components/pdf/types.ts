// Modelo das anotações. Tudo é guardado em coordenadas NORMALIZADAS (0 a 1)
// em relação à página, então o desenho acompanha qualquer zoom ou tamanho de tela.
import type { TextItem } from "../editor/ink-text";

export type Tool = "hand" | "pen" | "highlighter" | "circle" | "eraser" | "lasso" | "note" | "select" | "clip" | "sticker";

export type InkItem = {
  id: string;
  kind: "ink";
  tool: "pen" | "highlighter";
  color: string;
  width: number; // fração da largura da página
  pts: number[]; // [x0, y0, x1, y1, ...] normalizados
  keep?: boolean; // "Manter como desenho": nunca vira texto
  force?: boolean; // "Converter como texto": nunca é tratado como desenho
};

export type EllipseItem = {
  id: string;
  kind: "ellipse";
  color: string;
  width: number;
  cx: number;
  cy: number;
  rx: number; // fração da largura
  ry: number; // fração da altura
};

export type Item = InkItem | EllipseItem;

// Áudio gravado dentro de um comentário. dur = segundos; at = quando foi gravado (ms).
// Com url: está no Storage da dona do caderno. Sem url: foi gravado por um visitante e fica só no aparelho dele (IndexedDB, pelo id).
export type NoteAudio = { id: string; url?: string; dur: number; at: number };

// text = texto simples (busca e comentário vazio); html = texto formatado; w/h = tamanho da caixa (px); fs = tamanho da letra (px)
// ro = comentário da dona do caderno (link publicado) visto por um visitante (só leitura; nunca é salvo)
// audios = áudios gravados no comentário (o PDF exportado não leva o áudio, só um aviso de onde ele estava)
export type Note = {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  html?: string;
  w?: number;
  h?: number;
  fs?: number;
  ro?: boolean;
  audios?: NoteAudio[];
};

// Comentário copiado (para colar em outro lugar do PDF)
export type NoteClip = Pick<Note, "text" | "html" | "color" | "w" | "h" | "fs" | "audios">;

// Aceita só áudios bem formados (os dados vêm do banco ou do aparelho e podem estar incompletos).
export function readAudios(value: unknown): NoteAudio[] {
  if (!Array.isArray(value)) return [];
  return value.filter((a): a is NoteAudio => {
    if (!a || typeof a !== "object") return false;
    const x = a as Partial<NoteAudio>;
    return typeof x.id === "string" && x.id !== "" && (x.url === undefined || typeof x.url === "string") && typeof x.dur === "number" && Number.isFinite(x.dur);
  });
}

// Adesivo colocado numa página do PDF (os mesmos da biblioteca do caderno: emoji, imagem, polaroide e formas).
// x e y = centro do adesivo (0 a 1, fração da largura/altura da página); size = lado do adesivo (fração da LARGURA da página);
// rotate = graus. Tudo em fração da página, então o adesivo fica no mesmo lugar em qualquer zoom ou tamanho de tela.
// ro = adesivo da dona do caderno (link publicado) visto por um visitante (só leitura; nunca é salvo)
// layer = camada em relação à escrita/texto: "behind" (atrás, como fita no papel: dá para escrever por cima) é o
// padrão — inclusive para adesivos antigos, salvos sem o campo. "front" = na frente da escrita.
export type StickerLayer = "front" | "behind";
export type PdfSticker = { id: string; kind: "emoji" | "image"; value: string; x: number; y: number; size: number; rotate: number; h?: number; ro?: boolean; layer?: StickerLayer }; // h = altura (só em formas esticadas), em fração da LARGURA da página

export function stickerLayer(s: PdfSticker): StickerLayer {
  return s.layer === "front" ? "front" : "behind";
}

export const STICKER_MIN = 0.04;
export const STICKER_MAX = 0.9;

// Aceita só adesivos bem formados (os dados vêm do banco ou do aparelho e podem estar incompletos).
export function readStickers(value: unknown): PdfSticker[] {
  if (!Array.isArray(value)) return [];
  const out: PdfSticker[] = [];
  for (const entry of value) {
    const r = entry as Partial<PdfSticker> | null;
    if (!r || typeof r.id !== "string" || r.id === "" || typeof r.value !== "string") continue;
    if (r.kind !== "emoji" && r.kind !== "image") continue;
    if (!Number.isFinite(r.x) || !Number.isFinite(r.y)) continue;
    out.push({
      id: r.id,
      kind: r.kind,
      value: r.value,
      x: Math.min(1, Math.max(0, Number(r.x))),
      y: Math.min(1, Math.max(0, Number(r.y))),
      size: Number.isFinite(r.size) ? Math.min(STICKER_MAX, Math.max(STICKER_MIN, Number(r.size))) : 0.16,
      rotate: Number.isFinite(r.rotate) ? Number(r.rotate) : 0,
      ...(Number.isFinite(r.h) ? { h: Math.min(1.4, Math.max(0.02, Number(r.h))) } : {}),
      ...(r.ro ? { ro: true } : {}),
      ...(r.layer === "front" || r.layer === "behind" ? { layer: r.layer } : {}),
    });
  }
  return out.slice(0, 200);
}

// texts = escrita à mão convertida em fonte. Mesmo formato do caderno: x, y e size divididos pela LARGURA da página.
export type PageAnn = { items: Item[]; notes: Note[]; texts?: TextItem[]; stickers?: PdfSticker[] };

export const EMPTY: PageAnn = { items: [], notes: [] };

export function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeAnn(data: unknown): PageAnn {
  const d = (data ?? {}) as Partial<PageAnn>;
  return {
    items: Array.isArray(d.items) ? (d.items as Item[]) : [],
    notes: Array.isArray(d.notes) ? (d.notes as Note[]) : [],
    texts: Array.isArray(d.texts) ? (d.texts as TextItem[]) : [],
    stickers: readStickers(d.stickers),
  };
}

// ---------- Histórico (desfazer / refazer) ----------
// Cada operação sabe se desfazer e se refazer sobre o estado ATUAL da página,
// então mexer num comentário depois de desenhar não atrapalha o "desfazer".
export type Op = {
  page: number;
  undo: (a: PageAnn) => PageAnn;
  redo: (a: PageAnn) => PageAnn;
};

export const opAddItem = (page: number, item: Item): Op => ({
  page,
  redo: (a) => ({ ...a, items: [...a.items, item] }),
  undo: (a) => ({ ...a, items: a.items.filter((i) => i.id !== item.id) }),
});

export const opRemoveItems = (page: number, items: Item[]): Op => {
  const ids = new Set(items.map((i) => i.id));
  return {
    page,
    redo: (a) => ({ ...a, items: a.items.filter((i) => !ids.has(i.id)) }),
    undo: (a) => ({ ...a, items: [...a.items, ...items] }),
  };
};

// Troca traços e textos de uma vez (conversão da escrita, correção de palavras, "manter como desenho", borracha).
export const opTextChange = (
  page: number,
  c: { rmItems: Item[]; addItems: Item[]; rmTexts: TextItem[]; addTexts: TextItem[] }
): Op => {
  const rmI = new Set(c.rmItems.map((i) => i.id));
  const addI = new Set(c.addItems.map((i) => i.id));
  const rmT = new Set(c.rmTexts.map((t) => t.id));
  const addT = new Set(c.addTexts.map((t) => t.id));
  return {
    page,
    redo: (a) => ({
      ...a,
      items: [...a.items.filter((i) => !rmI.has(i.id)), ...c.addItems],
      texts: [...(a.texts ?? []).filter((t) => !rmT.has(t.id)), ...c.addTexts],
    }),
    undo: (a) => ({
      ...a,
      items: [...a.items.filter((i) => !addI.has(i.id)), ...c.rmItems],
      texts: [...(a.texts ?? []).filter((t) => !addT.has(t.id)), ...c.rmTexts],
    }),
  };
};

export const opAddNote = (page: number, note: Note): Op => ({
  page,
  redo: (a) => ({ ...a, notes: [...a.notes, note] }),
  undo: (a) => ({ ...a, notes: a.notes.filter((n) => n.id !== note.id) }),
});

export const opRemoveNote = (page: number, note: Note): Op => ({
  page,
  redo: (a) => ({ ...a, notes: a.notes.filter((n) => n.id !== note.id) }),
  undo: (a) => ({ ...a, notes: [...a.notes, note] }),
});

// Mover o emblema do comentário de lugar (desfazer volta para a posição anterior)
export const opMoveNote = (
  page: number,
  id: string,
  from: { x: number; y: number },
  to: { x: number; y: number }
): Op => ({
  page,
  redo: (a) => ({ ...a, notes: a.notes.map((n) => (n.id === id ? { ...n, x: to.x, y: to.y } : n)) }),
  undo: (a) => ({ ...a, notes: a.notes.map((n) => (n.id === id ? { ...n, x: from.x, y: from.y } : n)) }),
});

export const opAddSticker = (page: number, s: PdfSticker): Op => ({
  page,
  redo: (a) => ({ ...a, stickers: [...(a.stickers ?? []), s] }),
  undo: (a) => ({ ...a, stickers: (a.stickers ?? []).filter((x) => x.id !== s.id) }),
});

export const opRemoveSticker = (page: number, s: PdfSticker): Op => ({
  page,
  redo: (a) => ({ ...a, stickers: (a.stickers ?? []).filter((x) => x.id !== s.id) }),
  undo: (a) => ({ ...a, stickers: [...(a.stickers ?? []), s] }),
});

// Mover, redimensionar, girar ou editar (polaroide/forma) um adesivo: desfazer volta ao estado anterior.
export const opPatchSticker = (page: number, from: PdfSticker, to: PdfSticker): Op => ({
  page,
  redo: (a) => ({ ...a, stickers: (a.stickers ?? []).map((x) => (x.id === to.id ? to : x)) }),
  undo: (a) => ({ ...a, stickers: (a.stickers ?? []).map((x) => (x.id === from.id ? from : x)) }),
});

// ---------- Ferramentas ----------
// Ferramentas disponíveis na barra do PDF.
// Adesivos fica em 6º lugar de propósito: a fila de ferramentas rola para o lado no celular, e quem está lá no fim some da tela.
export const TOOLS: { id: Tool; label: string; glyph: string }[] = [
  { id: "hand", label: "Navegar", glyph: "✋" },
  { id: "pen", label: "Caneta", glyph: "✎" },
  { id: "highlighter", label: "Marca-texto", glyph: "▮" },
  { id: "circle", label: "Círculo", glyph: "◯" },
  { id: "eraser", label: "Borracha", glyph: "⌫" },
  { id: "sticker", label: "Adesivos", glyph: "⭐" },
  { id: "lasso", label: "Laço", glyph: "⬚" },
  { id: "note", label: "Comentário", glyph: "💬" },
  { id: "select", label: "Selecionar texto", glyph: "T" },
  { id: "clip", label: "Copiar imagem", glyph: "✂" },
];

export const INK_COLORS = ["#1b2430", "#dc2626", "#2563eb", "#16a34a", "#9333ea", "#ea580c"];
export const MARK_COLORS = ["#facc15", "#4ade80", "#f472b6", "#60a5fa", "#fb923c", "#c084fc"];

// Espessuras como fração da largura da página (fina, média, grossa).
export const PEN_WIDTHS = [0.0022, 0.0038, 0.0065];
export const MARK_WIDTHS = [0.014, 0.022, 0.034];
