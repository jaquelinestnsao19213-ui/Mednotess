"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Sparkles, X, Sticker, Move, Check, Upload, RotateCw, Palette, Copy, Star, Plus, Trash2, Layers } from "lucide-react";
import { uploadFile } from "@/lib/upload";
import Polaroid from "./Polaroid";
import { SHAPE_CHOICES, ShapeIcon } from "./Shape";
import { COLLECTIONS, ILLUSTRATED } from "./sticker-collections";
import { PAPER_TEMPLATES, type TemplateId } from "./paper-templates";
import "./notebook-stickers.css";
import "./notebook-freeform.css";
import "./paper-templates.css";
import "./notebook-layers.css";
import { emitContext, watchContext } from "./editor/context-switch";
import { inHiddenRange, measureClosedToggleRanges, sameRanges, type HiddenRange } from "@/lib/toggle-ranges";

type NotebookChild = { id: string; title: string | null };
type StickerItem = { id: string; emoji: string; label: string };

// layer: "front" (padrão, na frente do texto), "behind" (atrás do texto) ou "wrap" (o texto contorna o adesivo)
export type StickerLayer = "front" | "behind" | "wrap";
// size = largura da caixa; h = altura (só quando a forma foi esticada: sem h, a caixa é quadrada)
// refH: altura da folha (px) quando o adesivo foi colocado/movido. Com ele, o topo é absoluto
// (y% de refH) e recolher um bloco não arrasta o adesivo junto; sem ele (adesivos antigos), vale o % atual.
export type PlacedSticker = { uid: string; kind: "emoji" | "image"; value: string; x: number; y: number; size: number; rotate: number; layer?: StickerLayer; h?: number; refH?: number };
export type PaperSetting = { style?: "plain" | "dots" | "grid" | "lines" | TemplateId; color?: string; bg?: string };
// scope: "geral" (todos os cadernos) ou o nome do estilo (wellness, girly...) para aparecer só nos cadernos desse estilo
// folder: pasta criada pela usuária (imagens com pasta aparecem na aba "Minhas pastas")
type LibraryImage = { id: string; src: string; name: string; scope?: string; folder?: string };
// referência leve a um adesivo, usada em favoritos e recentes
type StickerRef = { key: string; kind: "emoji" | "image"; value: string; label: string };
type LibTab = "favoritos" | "recentes" | "estilo" | "geral" | "ilustrados" | "pastas";

const stickerCatalog: Record<string, StickerItem[]> = {
  wellness: [{id:"avocado",emoji:"🥑",label:"Abacate"},{id:"matcha",emoji:"🍵",label:"Matcha"},{id:"glasses",emoji:"🕶️",label:"Óculos"},{id:"tennis",emoji:"🎾",label:"Tênis"},{id:"headphones",emoji:"🎧",label:"Fones"},{id:"weights",emoji:"🏋️",label:"Treino"},{id:"journal",emoji:"📔",label:"Diário"},{id:"skincare",emoji:"🧴",label:"Skincare"},{id:"flower",emoji:"🌿",label:"Folhas"},{id:"water",emoji:"💧",label:"Água"},{id:"sun",emoji:"☀️",label:"Sol"},{id:"heart",emoji:"💚",label:"Coração"}],
  girly: [{id:"bow",emoji:"🎀",label:"Laço"},{id:"tulip",emoji:"🌷",label:"Tulipa"},{id:"ballet",emoji:"🩰",label:"Ballet"},{id:"heart",emoji:"💗",label:"Coração"},{id:"mirror",emoji:"🪞",label:"Espelho"},{id:"cupcake",emoji:"🧁",label:"Doce"},{id:"letter",emoji:"💌",label:"Carta"},{id:"sparkle",emoji:"✨",label:"Brilho"},{id:"pearl",emoji:"🤍",label:"Pérola"},{id:"butterfly",emoji:"🦋",label:"Borboleta"},{id:"lipstick",emoji:"💄",label:"Batom"},{id:"flower",emoji:"🌸",label:"Flor"}],
  classic: [{id:"books",emoji:"📚",label:"Livros"},{id:"coffee",emoji:"☕",label:"Café"},{id:"pen",emoji:"🖋️",label:"Caneta"},{id:"clock",emoji:"🕰️",label:"Relógio"},{id:"key",emoji:"🗝️",label:"Chave"},{id:"paper",emoji:"📰",label:"Jornal"},{id:"feather",emoji:"🪶",label:"Pena"},{id:"bear",emoji:"🧸",label:"Urso"},{id:"glasses",emoji:"👓",label:"Óculos"},{id:"rose",emoji:"🥀",label:"Rosa"},{id:"tea",emoji:"🫖",label:"Chá"},{id:"star",emoji:"⭐",label:"Estrela"}],
  dreamy: [{id:"cloud",emoji:"☁️",label:"Nuvem"},{id:"moon",emoji:"🌙",label:"Lua"},{id:"star",emoji:"⭐",label:"Estrela"},{id:"butterfly",emoji:"🦋",label:"Borboleta"},{id:"bubbles",emoji:"🫧",label:"Bolhas"},{id:"lavender",emoji:"🪻",label:"Lavanda"},{id:"wings",emoji:"🪽",label:"Asas"},{id:"comet",emoji:"💫",label:"Cometa"},{id:"rainbow",emoji:"🌈",label:"Arco-íris"},{id:"crystal",emoji:"🔮",label:"Cristal"},{id:"flower",emoji:"🌸",label:"Flor"},{id:"heart",emoji:"💜",label:"Coração"}],
  elegant: [{id:"candle",emoji:"🕯️",label:"Vela"},{id:"ring",emoji:"💍",label:"Anel"},{id:"rose",emoji:"🥀",label:"Rosa"},{id:"fan",emoji:"🪭",label:"Leque"},{id:"needle",emoji:"🪡",label:"Bordado"},{id:"heart",emoji:"🖤",label:"Coração"},{id:"wine",emoji:"🍷",label:"Taça"},{id:"sparkle",emoji:"✨",label:"Brilho"},{id:"pearl",emoji:"🤍",label:"Pérola"},{id:"perfume",emoji:"🧴",label:"Perfume"},{id:"ribbon",emoji:"🎗️",label:"Fita"},{id:"flower",emoji:"🌹",label:"Flor"}],
  cozy: [{id:"yarn",emoji:"🧶",label:"Tricô"},{id:"socks",emoji:"🧦",label:"Meias"},{id:"leaves",emoji:"🍂",label:"Outono"},{id:"book",emoji:"📖",label:"Livro"},{id:"tea",emoji:"🫖",label:"Chá"},{id:"candle",emoji:"🕯️",label:"Vela"},{id:"cookie",emoji:"🍪",label:"Cookie"},{id:"cat",emoji:"🐈",label:"Gato"},{id:"coffee",emoji:"☕",label:"Café"},{id:"blanket",emoji:"🧣",label:"Cachecol"},{id:"mushroom",emoji:"🍄",label:"Cogumelo"},{id:"heart",emoji:"🤎",label:"Coração"}],
};

const generalPack: StickerItem[] = [
  {id:"steth",emoji:"🩺",label:"Estetoscópio"},{id:"pill",emoji:"💊",label:"Remédio"},{id:"micro",emoji:"🔬",label:"Microscópio"},{id:"dna",emoji:"🧬",label:"DNA"},
  {id:"brain",emoji:"🧠",label:"Cérebro"},{id:"heartg",emoji:"❤️",label:"Coração"},{id:"pin",emoji:"📌",label:"Alfinete"},{id:"clip",emoji:"📎",label:"Clipe"},
  {id:"pencil",emoji:"✏️",label:"Lápis"},{id:"alarm",emoji:"⏰",label:"Despertador"},{id:"check",emoji:"✅",label:"Feito"},{id:"warn",emoji:"⚠️",label:"Atenção"},
  {id:"bulb",emoji:"💡",label:"Ideia"},{id:"target",emoji:"🎯",label:"Meta"},{id:"star",emoji:"⭐",label:"Estrela"},{id:"spark",emoji:"✨",label:"Brilho"},
];
const PACK_NAMES: Record<string, string> = { wellness: "Wellness", girly: "Girly", classic: "Classic", dreamy: "Dreamy", elegant: "Elegant", cozy: "Cozy" };

const PAPER_STYLES: { id: NonNullable<PaperSetting["style"]>; label: string }[] = [
  { id: "plain", label: "Branco liso" },
  { id: "dots", label: "Pontilhado" },
  { id: "grid", label: "Quadriculado" },
  { id: "lines", label: "Pautado" },
];
// Modelos de estudo (Cornell, margem, checklist...): ficam numa seção própria do seletor de papel.
const TEMPLATE_STYLES: { id: NonNullable<PaperSetting["style"]>; label: string }[] = [...PAPER_TEMPLATES];
const PAPER_BG = ["#ffffff", "#faf8f4", "#fdf1f4", "#f1f6fb", "#f5f1fb", "#f1f7f0"];
const PAPER_INK = ["#8d9c8a", "#d49aaa", "#8fa8c8", "#c9b06a", "#a999c9", "#8a8a8a"];
const LIBRARY_KEY = "mednotes:sticker-library";
const FAVS_KEY = "mednotes:sticker-favs";
const RECENT_KEY = "mednotes:sticker-recent";
const FOLDERS_KEY = "mednotes:sticker-folders";
// contorno branco de adesivo para as ilustrações em SVG
const OUTLINE = "drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff) drop-shadow(0 2px 3px rgba(40,36,30,.2))";
// linha de chips que rola para o lado (cabe no celular sem quebrar em várias linhas)
const CHIP_ROW: React.CSSProperties = { display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4, scrollbarWidth: "none" };
const CHIP: React.CSSProperties = { flex: "0 0 auto", whiteSpace: "nowrap" };

const LAYER_OPTIONS: { id: StickerLayer; label: string }[] = [
  { id: "front", label: "Na frente do texto" },
  { id: "behind", label: "Atrás do texto" },
  { id: "wrap", label: "Texto contorna" },
];

// Alças de redimensionar: [lado horizontal, lado vertical] (-1 esquerda/topo, 1 direita/base, 0 meio).
// As formas usam as 8 (esticam livremente); os demais adesivos usam só os 4 cantos (mantêm a proporção).
const SHAPE_HANDLES: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]];
const CORNER_HANDLES = SHAPE_HANDLES.slice(0, 4);
const SHAPE_MIN = 28;
const SHAPE_MAX = 900;
const HANDLE_CURSOR: Record<string, string> = { "-1,-1": "nwse-resize", "1,1": "nwse-resize", "1,-1": "nesw-resize", "-1,1": "nesw-resize", "0,-1": "ns-resize", "0,1": "ns-resize", "1,0": "ew-resize", "-1,0": "ew-resize" };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const newUid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

// A polaroide com foto é mais estreita que alta (0,82); formas e demais adesivos continuam quadrados.
// Assim a caixa do adesivo acompanha o desenho, sem sobrar espaço vazio ao redor.
function boxWidth(item: PlacedSticker): number {
  if (!item.value.startsWith("polaroid:")) return item.size;
  try {
    const data = JSON.parse(item.value.slice("polaroid:".length)) as { shape?: unknown } | null;
    return data && data.shape ? item.size : Math.round(item.size * 0.82);
  } catch {
    return Math.round(item.size * 0.82);
  }
}

// Altura da caixa: igual à largura, a não ser que a forma tenha sido esticada (retângulo, elipse...).
function boxHeight(item: PlacedSticker): number {
  return item.h ?? item.size;
}

// Linha pontilhada/seta: ela é selecionada tocando na própria linha (não pela caixa do adesivo).
// "drawn" = já tem traço desenhado; nesse caso a caixa fica escondida, pois só atrapalharia.
// "solid" = forma fechada (retângulo, círculo, triângulo...): estica livremente e tem a própria barra de ajustes.
function lineKind(item: PlacedSticker): { arrow: boolean; drawn: boolean; solid: boolean } {
  if (!item.value.startsWith("polaroid:")) return { arrow: false, drawn: false, solid: false };
  try {
    const data = JSON.parse(item.value.slice("polaroid:".length)) as { shape?: unknown; points?: unknown } | null;
    const arrow = !!data && data.shape === "arrow";
    const solid = !!data && typeof data.shape === "string" && data.shape !== "arrow";
    return { arrow, drawn: arrow && Array.isArray(data?.points) && (data?.points as unknown[]).length > 1, solid };
  } catch {
    return { arrow: false, drawn: false, solid: false };
  }
}

// Espaços invisíveis (floats) no começo da folha, um para cada adesivo "Texto contorna":
// o texto passa ao lado do adesivo em vez de ficar por baixo dele.
function wrapSpacers(list: PlacedSticker[], width: number, height: number): { uid: string; style: React.CSSProperties }[] {
  if (width < 50 || height < 50) return [];
  const GAP = 10;
  const boxes = list
    .filter((item) => item.layer === "wrap")
    .map((item) => {
      const w = boxWidth(item);
      const h = boxHeight(item);
      const rad = (item.rotate * Math.PI) / 180;
      const bw = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
      const bh = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
      const cx = (item.x / 100) * width;
      const cy = (item.y / 100) * height;
      return { uid: item.uid, left: cx - bw / 2, top: cy - bh / 2, w: bw, h: bh };
    })
    .sort((a, b) => a.top - b.top);

  const out: { uid: string; style: React.CSSProperties }[] = [];
  let cursor = 0; // topo do último espaço colocado (um float nunca fica acima do anterior)
  const bottom = { left: 0, right: 0 }; // fim do último espaço de cada lado
  for (const box of boxes) {
    const side: "left" | "right" = box.left + box.w / 2 < width / 2 ? "left" : "right";
    const top = Math.max(0, box.top - GAP);
    const h = box.h + GAP * 2;
    let w = Math.min(width, box.w + GAP * 2);
    let offset = side === "left" ? Math.max(0, box.left - GAP) : Math.max(0, width - (box.left + box.w) - GAP);
    if (offset + w > width) offset = Math.max(0, width - w);
    // Sobrou pouco espaço para o texto: ocupa a linha inteira (o texto passa só acima e abaixo).
    const full = width - (offset + w) < 140;
    if (full) { offset = 0; w = width; }
    const natural = Math.max(cursor, bottom[side]);
    const marginTop = Math.max(0, top - natural);
    cursor = natural;
    const end = natural + marginTop + h;
    bottom[side] = end;
    if (full) { bottom.left = Math.max(bottom.left, end); bottom.right = Math.max(bottom.right, end); }
    out.push({
      uid: box.uid,
      style: {
        float: side,
        clear: side,
        width: w,
        height: h,
        marginTop,
        marginBottom: 0,
        marginLeft: side === "left" ? offset : 0,
        marginRight: side === "right" ? offset : 0,
      },
    });
  }
  return out;
}

function readList<T>(key: string, ok: (x: unknown) => x is T): T[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(saved) ? saved.filter(ok) : [];
  } catch { return []; }
}
const isRef = (x: unknown): x is StickerRef => {
  const r = x as Record<string, unknown> | null;
  return !!r && typeof r.key === "string" && typeof r.value === "string" && typeof r.label === "string" && (r.kind === "emoji" || r.kind === "image");
};
const isLibraryImage = (x: unknown): x is LibraryImage => {
  const r = x as Record<string, unknown> | null;
  return !!r && typeof r.id === "string" && typeof r.src === "string";
};
const isText = (x: unknown): x is string => typeof x === "string";

function sanitizePlaced(raw: unknown): PlacedSticker[] {
  if (!Array.isArray(raw)) return [];
  const all = Object.values(stickerCatalog).flat();
  const out: PlacedSticker[] = [];
  for (const entry of raw) {
    const r = entry as Record<string, unknown> | null;
    if (!r || !Number.isFinite(r.x) || !Number.isFinite(r.y)) continue;
    const x = clamp(Number(r.x), 0, 100);
    const y = clamp(Number(r.y), 0, 100);
    const rotate = Number.isFinite(r.rotate) ? Number(r.rotate) : 0;
    if (typeof r.uid === "string" && typeof r.value === "string" && (r.kind === "emoji" || r.kind === "image")) {
      const layer: StickerLayer | undefined = r.layer === "behind" || r.layer === "wrap" ? r.layer : undefined;
      const h = Number.isFinite(r.h) ? clamp(Number(r.h), 24, SHAPE_MAX) : undefined;
      const refH = Number.isFinite(r.refH) && Number(r.refH) > 100 ? Math.round(Number(r.refH)) : undefined;
      out.push({ uid: r.uid, kind: r.kind, value: r.value, x, y, rotate, size: Number.isFinite(r.size) ? clamp(Number(r.size), 24, SHAPE_MAX) : 72, ...(layer ? { layer } : {}), ...(h ? { h } : {}), ...(refH ? { refH } : {}) });
    } else if (typeof r.id === "string") {
      const found = all.find((item) => item.id === r.id);
      if (found) out.push({ uid: newUid(), kind: "emoji", value: found.emoji, x, y, rotate, size: 56 });
    }
  }
  return out.slice(0, 120);
}

const barBtn = (active = false): React.CSSProperties => ({
  width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: 0, borderRadius: 999,
  background: active ? "#f6e7ec" : "transparent", color: "#3b2b30", cursor: "pointer",
});
const chipBtn = (active = false): React.CSSProperties => ({
  padding: "7px 12px", borderRadius: 999, border: "1px solid " + (active ? "#6f8a6c" : "#e4d5d8"), background: active ? "#f1f6f0" : "#fff",
  color: "#3b2b30", font: "inherit", fontSize: 12, cursor: "pointer", whiteSpace: "nowrap",
});

// Barra de ajustes dos adesivos (emoji, imagem e polaroide): mesma barra flutuante minimalista das formas e da seta.
function StickerBar({ layer, onLayer, onOrder, onDuplicate, onDelete, onDone }: {
  layer: StickerLayer;
  onLayer: (layer: StickerLayer) => void;
  onOrder: (where: "front" | "back") => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  return createPortal(
    <div onPointerDown={(e) => e.stopPropagation()}>
      <div
        role="toolbar"
        aria-label="Ajustes do adesivo"
        style={{ position: "fixed", left: "50%", bottom: "calc(76px + env(safe-area-inset-bottom, 0px))", transform: "translateX(-50%)", zIndex: 1000, display: "flex", alignItems: "center", gap: 2, padding: 4, borderRadius: 999, background: "#fff", boxShadow: "0 6px 24px rgba(0,0,0,.2)" }}
      >
        {open && (
          <div style={{ position: "absolute", left: "50%", bottom: "calc(100% + 8px)", transform: "translateX(-50%)", width: "min(92vw, 320px)", display: "flex", flexWrap: "wrap", gap: 6, padding: 12, borderRadius: 16, background: "#fff", boxShadow: "0 6px 24px rgba(0,0,0,.18)" }}>
            {LAYER_OPTIONS.map((option) => (
              <button type="button" key={option.id} style={chipBtn(layer === option.id)} aria-pressed={layer === option.id} onClick={() => onLayer(option.id)}>{option.label}</button>
            ))}
            <button type="button" style={chipBtn()} onClick={() => onOrder("front")}>Trazer para frente</button>
            <button type="button" style={chipBtn()} onClick={() => onOrder("back")}>Enviar para trás</button>
          </div>
        )}
        <button type="button" style={barBtn(open)} aria-label="Camadas" aria-expanded={open} title="Camadas" onClick={() => setOpen((value) => !value)}><Layers size={18} /></button>
        <button type="button" style={barBtn()} aria-label="Duplicar" title="Duplicar" onClick={onDuplicate}><Copy size={18} /></button>
        <span aria-hidden="true" style={{ width: 1, height: 22, background: "#eadfe2", margin: "0 2px" }} />
        <button type="button" style={{ ...barBtn(), color: "#b34a4a" }} aria-label="Apagar" title="Apagar" onClick={onDelete}><Trash2 size={18} /></button>
        <button type="button" style={barBtn()} aria-label="Concluir" title="Concluir" onClick={onDone}><Check size={20} /></button>
      </div>
    </div>,
    document.body,
  );
}

export default function NotebookWorkspace({
  pageId, title, items, accentColor = "#526d62", stickerPack = "wellness",
  paper, onPaperChange, placed: placedProp, onPlacedChange, children,
}: {
  pageId: string; title: string; items: NotebookChild[]; calendarEnabled?: boolean;
  calendarColor?: string; calendarTitle?: string; widgets?: string[]; accentColor?: string;
  stickers?: string[]; stickerPack?: string;
  paper?: PaperSetting; onPaperChange?: (next: PaperSetting) => void;
  placed?: unknown; onPlacedChange?: (next: PlacedSticker[]) => void;
  children: ReactNode;
}) {
  const [stickerDrawer, setStickerDrawer] = useState(false);
  const [shapesOpen, setShapesOpen] = useState(false);
  const [libTab, setLibTab] = useState<LibTab>("estilo");
  const [collection, setCollection] = useState("todas");
  const [query, setQuery] = useState("");
  const [paperOpen, setPaperOpen] = useState(false);
  const [editStickers, setEditStickers] = useState(false);
  const [placed, setPlaced] = useState<PlacedSticker[]>(() => sanitizePlaced(placedProp));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [library, setLibrary] = useState<LibraryImage[]>([]);
  const [libraryReady, setLibraryReady] = useState(false);
  const [favs, setFavs] = useState<StickerRef[]>([]);
  const [recent, setRecent] = useState<StickerRef[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [activeFolder, setActiveFolder] = useState("todas");
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [stickerError, setStickerError] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });
  const [hiddenRanges, setHiddenRanges] = useState<HiddenRange[]>([]);
  const canvasRef = useRef<HTMLDivElement>(null);
  const placedRef = useRef(placed);
  placedRef.current = placed;
  const notifyRef = useRef(onPlacedChange);
  notifyRef.current = onPlacedChange;
  const gestureRef = useRef<{ uid: string; addPointer: (id: number, x: number, y: number) => void } | null>(null);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const editingRef = useRef(editStickers);
  editingRef.current = editStickers;
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    return watchContext(el, {
      selected: () => selectedRef.current,
      isEditing: () => editingRef.current,
      selectSticker: (uid) => { selectedRef.current = uid; setSelectedId(uid); },
      clear: () => { selectedRef.current = null; editingRef.current = false; setSelectedId(null); setEditStickers(false); },
    });
  }, []);


  const packId = stickerCatalog[stickerPack] ? stickerPack : "wellness";
  const packName = PACK_NAMES[packId] ?? "do estilo";
  const scope = libTab === "estilo" ? packId : "geral";
  const q = query.trim().toLowerCase();
  const has = (text: string) => text.toLowerCase().includes(q);
  const favKeys = new Set(favs.map((f) => f.key));
  const allFolders = Array.from(new Set([...folders, ...library.map((i) => i.folder).filter((f): f is string => !!f)]));

  const emojiRef = (s: StickerItem): StickerRef => ({ key: "e:" + s.emoji, kind: "emoji", value: s.emoji, label: s.label });
  const libRef = (i: LibraryImage): StickerRef => ({ key: "l:" + i.id, kind: "image", value: i.src, label: i.name });
  const illusRef = (s: { id: string; name: string; src: string }): StickerRef => ({ key: "s:" + s.id, kind: "image", value: s.src, label: s.name });
  const collectionLabel = (id: string) => COLLECTIONS.find((c) => c.id === id)?.label ?? "";

  // O que aparece na gaveta: com busca, procura em tudo (estilo, geral, ilustrados, importados e pastas); sem busca, só a aba aberta.
  let emojiShown: StickerRef[] = [];
  let imagesShown: { ref: StickerRef; lib?: LibraryImage }[] = [];
  if (q) {
    emojiShown = [...stickerCatalog[packId], ...generalPack].filter((s) => has(s.label)).map(emojiRef);
    imagesShown = [
      ...ILLUSTRATED.filter((s) => has(s.name + " " + s.tags + " " + collectionLabel(s.collection))).map((s) => ({ ref: illusRef(s) })),
      ...library.filter((i) => has(i.name + " " + (i.folder ?? ""))).map((i) => ({ ref: libRef(i), lib: i })),
    ];
  } else if (libTab === "estilo") {
    emojiShown = stickerCatalog[packId].map(emojiRef);
    imagesShown = library.filter((i) => !i.folder && (i.scope ?? "geral") === packId).map((i) => ({ ref: libRef(i), lib: i }));
  } else if (libTab === "geral") {
    emojiShown = generalPack.map(emojiRef);
    imagesShown = library.filter((i) => !i.folder && (i.scope ?? "geral") === "geral").map((i) => ({ ref: libRef(i), lib: i }));
  } else if (libTab === "ilustrados") {
    imagesShown = ILLUSTRATED.filter((s) => collection === "todas" || s.collection === collection).map((s) => ({ ref: illusRef(s) }));
  } else if (libTab === "pastas") {
    imagesShown = library.filter((i) => activeFolder === "todas" || i.folder === activeFolder).map((i) => ({ ref: libRef(i), lib: i }));
  } else {
    const refs = libTab === "favoritos" ? favs : recent;
    emojiShown = refs.filter((r) => r.kind === "emoji");
    imagesShown = refs.filter((r) => r.kind === "image").map((r) => ({ ref: r, lib: r.key.startsWith("l:") ? library.find((i) => "l:" + i.id === r.key) : undefined }));
  }

  useEffect(() => {
    if (placedRef.current.length > 0) return;
    try {
      const legacy = sanitizePlaced(JSON.parse(window.localStorage.getItem("mednotes:placed-stickers:" + pageId) || "[]"));
      if (legacy.length > 0) { setPlaced(legacy); notifyRef.current?.(legacy); }
    } catch { /* armazenamento local indisponível */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  useEffect(() => {
    setLibrary(readList(LIBRARY_KEY, isLibraryImage));
    setFavs(readList(FAVS_KEY, isRef));
    setRecent(readList(RECENT_KEY, isRef));
    setFolders(readList(FOLDERS_KEY, isText));
    setLibraryReady(true);
  }, []);
  useEffect(() => {
    if (!libraryReady) return;
    try { window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(library)); } catch { /* armazenamento local indisponível */ }
  }, [library, libraryReady]);
  useEffect(() => {
    if (!libraryReady) return;
    try { window.localStorage.setItem(FAVS_KEY, JSON.stringify(favs)); } catch { /* armazenamento local indisponível */ }
  }, [favs, libraryReady]);
  useEffect(() => {
    if (!libraryReady) return;
    try { window.localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch { /* armazenamento local indisponível */ }
  }, [recent, libraryReady]);
  useEffect(() => {
    if (!libraryReady) return;
    try { window.localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders)); } catch { /* armazenamento local indisponível */ }
  }, [folders, libraryReady]);

  // Mede a folha (largura e altura em pixels) para calcular o espaço dos adesivos "Texto contorna".
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const read = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      setCanvasSize((cur) => (Math.abs(cur.w - w) < 3 && Math.abs(cur.h - h) < 3 ? cur : { w, h }));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Faixas escondidas por recolhíveis fechados: adesivo de dentro some junto, sem sair do lugar.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const read = () => {
      const ranges = measureClosedToggleRanges(el, el);
      setHiddenRanges((cur) => (sameRanges(cur, ranges) ? cur : ranges));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ["data-open", "data-hidden-h"] });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => { mo.disconnect(); ro?.disconnect(); };
  }, []);

  function commit(next: PlacedSticker[]) {
    // Carimba a altura de referência nos adesivos que ainda não têm (só com tudo aberto: recolhido, a altura não é a real).
    const canvas = canvasRef.current;
    if (canvas && canvas.clientHeight > 100 && !canvas.querySelector('.toggle[data-open="false"]')) {
      const refH = Math.round(canvas.clientHeight);
      next = next.map((item) => (item.refH ? item : { ...item, refH }));
    }
    setPlaced(next);
    notifyRef.current?.(next);
  }

  // Altura (em % da folha) do meio do que a usuária está vendo agora: itens novos nascem ali, não no topo da página.
  function visibleY(): number {
    const canvas = canvasRef.current;
    if (!canvas) return 12;
    const rect = canvas.getBoundingClientRect();
    return Math.round(clamp(((window.innerHeight / 2 - rect.top) / Math.max(1, rect.height)) * 100, 6, 94) * 10) / 10;
  }

  // Adesivo novo: aparece no meio da tela, já selecionado (barra de ajustes e alças prontas), sem precisar do modo "Editar adesivos".
  function addSticker(kind: "emoji" | "image", value: string, ref?: StickerRef) {
    const count = placedRef.current.length;
    // Nasce atrás do texto, como fita no papel: dá para escrever por cima sem ajustar nada (a barra de camadas muda).
    const item: PlacedSticker = { uid: newUid(), kind, value, x: 50 + ((count % 4) - 1.5) * 10, y: visibleY(), size: kind === "image" ? 120 : 72, rotate: 0, layer: "behind" };
    commit([...placedRef.current, item].slice(-120));
    emitContext({ kind: "sticker" });
    setSelectedId(item.uid);
    if (ref) setRecent((cur) => [ref, ...cur.filter((r) => r.key !== ref.key)].slice(0, 18));
  }

  // Forma nova: aparece no meio do que a usuária está vendo, já selecionada e pronta para editar
  // (cor, borda, tamanho pelas alças), sem precisar ligar o modo "Editar adesivos".
  function addShape(shape: string, ratio: number) {
    const size = 150;
    const item: PlacedSticker = {
      uid: newUid(),
      kind: "image",
      value: "polaroid:" + JSON.stringify({ shape }),
      x: 50,
      y: visibleY(),
      size,
      rotate: 0,
      ...(ratio !== 1 ? { h: Math.round(size * ratio) } : {}),
    };
    commit([...placedRef.current, item].slice(-120));
    setSelectedId(item.uid);
    setStickerDrawer(false);
    setShapesOpen(false);
  }

  function toggleFav(ref: StickerRef) {
    setFavs((cur) => (cur.some((f) => f.key === ref.key) ? cur.filter((f) => f.key !== ref.key) : [ref, ...cur].slice(0, 150)));
  }

  function createFolder() {
    const name = (newFolder ?? "").trim().slice(0, 24);
    if (!name) { setNewFolder(null); return; }
    if (!allFolders.some((f) => f.toLowerCase() === name.toLowerCase())) setFolders((cur) => [...cur, name]);
    setActiveFolder(allFolders.find((f) => f.toLowerCase() === name.toLowerCase()) ?? name);
    setNewFolder(null);
  }

  function deleteFolder(name: string) {
    setFolders((cur) => cur.filter((f) => f !== name));
    setLibrary((cur) => cur.map((i) => (i.folder === name ? { ...i, folder: undefined } : i)));
    setActiveFolder("todas");
  }

  function moveImage(id: string, folder: string) {
    setLibrary((cur) => cur.map((i) => (i.id === id ? { ...i, folder: folder || undefined } : i)));
  }

  function duplicateSticker(uid: string) {
    const original = placedRef.current.find((item) => item.uid === uid);
    if (!original) return;
    const copy: PlacedSticker = { ...original, uid: newUid(), x: clamp(original.x + 4, 0, 100), y: clamp(original.y + 3, 0, 100) };
    commit([...placedRef.current, copy].slice(-120));
    setSelectedId(copy.uid);
  }

  function removeSticker(uid: string) {
    commit(placedRef.current.filter((item) => item.uid !== uid));
    setSelectedId(null);
  }

  // Camada do adesivo: na frente do texto (padrão), atrás do texto ou com o texto contornando.
  function setLayer(uid: string, layer: StickerLayer) {
    commit(placedRef.current.map((item) => (item.uid === uid ? { ...item, layer: layer === "front" ? undefined : layer } : item)));
  }

  // Ordem entre adesivos: trazer para frente ou enviar para trás dos outros adesivos.
  function reorderSticker(uid: string, where: "front" | "back") {
    const current = placedRef.current;
    const item = current.find((entry) => entry.uid === uid);
    if (!item) return;
    const rest = current.filter((entry) => entry.uid !== uid);
    commit(where === "front" ? [...rest, item] : [item, ...rest]);
  }

  async function importImages(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setStickerError(null);
    const added: LibraryImage[] = [];
    const folder = libTab === "pastas" && activeFolder !== "todas" ? activeFolder : undefined;
    for (const file of Array.from(files).slice(0, 30)) {
      if (!file.type.startsWith("image/")) continue;
      try {
        added.push({ id: newUid(), src: await uploadFile(file), name: file.name, scope, folder });
      } catch {
        setStickerError("Não foi possível enviar “" + file.name + "”. Tente de novo.");
      }
    }
    if (added.length) setLibrary((current) => [...added, ...current].slice(0, 400));
    setUploading(false);
  }

  // handle: só nas formas. [-1|0|1, -1|0|1] diz qual lado/canto está sendo puxado; o lado oposto fica parado.
  function begin(event: ReactPointerEvent<HTMLElement>, item: PlacedSticker, mode: "move" | "resize" | "rotate", handle?: [number, number]) {
    const kind = lineKind(item);
    const solid = kind.solid;
    // A seta se seleciona pela própria linha; todos os outros adesivos, tocando neles.
    if (!editStickers && kind.arrow) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    event.stopPropagation();
    // Fora do modo de edição, o primeiro toque só seleciona (a página continua rolando);
    // com o adesivo selecionado, arrastar move.
    if (!editStickers && selectedId !== item.uid) {
      setSelectedId(item.uid);
      return;
    }
    event.preventDefault();
    setSelectedId(item.uid);

    // Um segundo dedo no mesmo adesivo ativa o gesto de pinça.
    const running = gestureRef.current;
    if (running) {
      if (running.uid === item.uid) running.addPointer(event.pointerId, event.clientX, event.clientY);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + (item.x / 100) * rect.width;
    const cy = rect.top + (item.refH ? (item.y / 100) * item.refH : (item.y / 100) * rect.height);
    const startX = event.clientX;
    const startY = event.clientY;
    const angleOffset = (Math.atan2(startY - cy, startX - cx) * 180) / Math.PI - item.rotate;
    const pointers = new Map<number, { x: number; y: number }>([[event.pointerId, { x: startX, y: startY }]]);
    let pinch: { dist: number; size: number; h?: number } | null = null;
    let latest: Partial<PlacedSticker> = {};
    let frame = 0; // no máximo um redesenho por quadro da tela

    const spread = () => {
      const [a, b] = Array.from(pointers.values());
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const apply = (patch: Partial<PlacedSticker>) => {
      latest = { ...latest, ...patch };
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        setPlaced((current) => current.map((entry) => (entry.uid === item.uid ? { ...entry, ...latest } : entry)));
      });
    };

    const move = (ev: PointerEvent) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size >= 2) {
        if (!pinch) pinch = { dist: Math.max(1, spread()), size: latest.size ?? item.size, h: latest.h ?? item.h };
        const k = spread() / pinch.dist;
        apply({
          size: Math.round(clamp(pinch.size * k, 28, solid ? SHAPE_MAX : 500)),
          ...(pinch.h ? { h: Math.round(clamp(pinch.h * k, 28, SHAPE_MAX)) } : {}),
        });
        return;
      }
      if (pinch) return;
      if (mode === "move") {
        apply({
          x: clamp(item.x + ((ev.clientX - startX) / rect.width) * 100, 0, 100),
          y: clamp(item.y + ((ev.clientY - startY) / (item.refH ?? rect.height)) * 100, 0, 100),
        });
      } else if (mode === "resize" && handle) {
        // Redimensiona só pelo lado puxado, no sentido da própria forma (mesmo girada); o lado oposto não sai do lugar.
        const rad = (item.rotate * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        const w0 = boxWidth(item);
        const h0 = boxHeight(item);
        let nw = handle[0] ? clamp(w0 + handle[0] * lx, SHAPE_MIN, SHAPE_MAX) : w0;
        let nh = handle[1] ? clamp(h0 + handle[1] * ly, SHAPE_MIN, SHAPE_MAX) : h0;
        // Segurando Shift num canto (teclado), mantém a proporção.
        if (ev.shiftKey && handle[0] && handle[1]) {
          const k = Math.max(nw / w0, nh / h0);
          nw = clamp(w0 * k, SHAPE_MIN, SHAPE_MAX);
          nh = clamp(h0 * k, SHAPE_MIN, SHAPE_MAX);
        }
        const lcx = (handle[0] * (nw - w0)) / 2;
        const lcy = (handle[1] * (nh - h0)) / 2;
        const gx = lcx * cos - lcy * sin;
        const gy = lcx * sin + lcy * cos;
        apply({
          size: Math.round(nw),
          h: Math.round(nh),
          x: clamp(item.x + (gx / rect.width) * 100, 0, 100),
          y: clamp(item.y + (gy / (item.refH ?? rect.height)) * 100, 0, 100),
        });
      } else if (mode === "resize") {
        apply({ size: Math.round(clamp(Math.hypot(ev.clientX - cx, ev.clientY - cy) * Math.SQRT2, 28, 500)) });
      } else {
        apply({ rotate: Math.round((Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI - angleOffset) });
      }
    };

    const end = (ev: PointerEvent) => {
      if (!pointers.delete(ev.pointerId)) return;
      if (pointers.size > 0) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      gestureRef.current = null;
      cancelAnimationFrame(frame);
      commit(placedRef.current.map((entry) => (entry.uid === item.uid ? { ...entry, ...latest } : entry)));
    };

    gestureRef.current = {
      uid: item.uid,
      addPointer: (id, x, y) => {
        pointers.set(id, { x, y });
        if (pointers.size === 2) pinch = { dist: Math.max(1, spread()), size: latest.size ?? item.size, h: latest.h ?? item.h };
      },
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  const paperStyle = paper?.style ?? "grid";
  const paperBg = paper?.bg ?? "#faf8f4";
  const css: Record<string, string> = { "--nb-widget-accent": accentColor, "--paper-bg": paperBg };
  if (paper?.color) {
    css["--paper-line"] = "color-mix(in srgb, " + paper.color + " 42%, transparent)";
    css["--paper-dot"] = "color-mix(in srgb, " + paper.color + " 80%, transparent)";
  }
  const patchPaper = (patch: PaperSetting) => onPaperChange?.({ ...paper, ...patch });
  const paperButton = (option: { id: NonNullable<PaperSetting["style"]>; label: string }) => (
    <button type="button" key={option.id} aria-pressed={paperStyle === option.id} onClick={() => patchPaper({ style: option.id })}>
      <i className="nb-paper-swatch" data-paper={option.id} style={css as React.CSSProperties} />
      {option.label}
    </button>
  );
  const nothingShown = emojiShown.length + imagesShown.length === 0;
  const emptyMessage = q
    ? "Nenhum adesivo encontrado."
    : libTab === "favoritos" ? "Toque na ★ de qualquer adesivo para guardar aqui."
    : libTab === "recentes" ? "Os adesivos que você usar aparecem aqui."
    : libTab === "pastas" ? (activeFolder === "todas" ? "Importe imagens e organize em pastas." : "Esta pasta está vazia. Importe imagens ou mova de outra pasta.")
    : "Nada aqui ainda. Importe imagens para esta aba.";
  const tabs: { id: LibTab; label: string }[] = [
    { id: "favoritos", label: "★ Favoritos" },
    { id: "recentes", label: "Recentes" },
    { id: "estilo", label: "Estilo " + packName },
    { id: "geral", label: "Geral" },
    { id: "ilustrados", label: "Ilustrados" },
    { id: "pastas", label: "Minhas pastas" },
  ];
  const favButtonStyle: React.CSSProperties = { left: 2, top: 2, right: "auto" };
  const spacers = wrapSpacers(placed, canvasSize.w, canvasSize.h);
  const picked = selectedId ? placed.find((entry) => entry.uid === selectedId) : undefined;
  const pickedKind = picked ? lineKind(picked) : undefined;
  // Adesivo comum (não é seta nem forma) selecionado: ganha a barra de ajustes. Forma e seta têm a própria barra.
  const barItem = picked && pickedKind && !pickedKind.arrow && !pickedKind.solid ? picked : undefined;
  // A barra de camadas aparece sempre que uma forma estiver selecionada, sem exigir "Editar adesivos".
  const selectedItem = picked && pickedKind?.solid ? picked : undefined;

  return (
    <section className="nb-workspace notebook-paper" data-paper={paperStyle} style={css as React.CSSProperties}>
      <div className="nb-workspace-topline">
        <span><Sparkles size={13} /> {title || "MEU CADERNO"}</span>
        <div className="nb-topline-actions">
          <button type="button" className="nb-sticker-drawer-toggle" onClick={() => setPaperOpen((value) => !value)} aria-expanded={paperOpen}>
            <Palette size={15} /> Papel
          </button>
          <button type="button" className="nb-sticker-drawer-toggle" onClick={() => setStickerDrawer((value) => !value)} aria-expanded={stickerDrawer}>
            <Sticker size={15} /> Adesivos
          </button>
        </div>
      </div>

      {paperOpen && (
        <section className="nb-paper-panel" aria-label="Tipo de página">
          <strong>Tipo de página</strong>
          <div className="nb-paper-styles">
            {PAPER_STYLES.map(paperButton)}
          </div>
          <strong>Modelos de estudo</strong>
          <div className="nb-paper-styles">
            {TEMPLATE_STYLES.map(paperButton)}
          </div>
          <strong>Cor do papel</strong>
          <div className="nb-paper-colors">
            {PAPER_BG.map((color) => (
              <button type="button" key={color} aria-label={"Papel " + color} aria-pressed={paperBg === color} style={{ background: color }} onClick={() => patchPaper({ bg: color })} />
            ))}
          </div>
          {paperStyle !== "plain" && (
            <>
              <strong>Cor dos pontos e linhas</strong>
              <div className="nb-paper-colors">
                {PAPER_INK.map((color) => (
                  <button type="button" key={color} aria-label={"Linhas " + color} aria-pressed={paper?.color === color} style={{ background: color }} onClick={() => patchPaper({ color })} />
                ))}
              </div>
            </>
          )}
          <button type="button" className="nb-sticker-drawer-close" onClick={() => setPaperOpen(false)}>Concluir</button>
        </section>
      )}

      {stickerDrawer && (
        <section className="nb-sticker-drawer" aria-label="Biblioteca de adesivos">
          <div><strong>Biblioteca de adesivos</strong><small>Toque para colocar na página. Toque na ★ para favoritar. Depois toque no adesivo na página para mover, mudar o tamanho, girar ou duplicar.</small></div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar adesivo (ex.: coração, prova, água)…"
            aria-label="Buscar adesivo"
            style={{ padding: "9px 12px", border: "1px solid #e4e7dd", borderRadius: 12, font: "inherit", fontSize: ".85rem", background: "#fffefa" }}
          />
          {!q && (
            <div className="nb-paper-styles" role="tablist" style={CHIP_ROW}>
              {tabs.map((tab) => (
                <button type="button" key={tab.id} role="tab" style={CHIP} aria-pressed={libTab === tab.id} onClick={() => setLibTab(tab.id)}>{tab.label}</button>
              ))}
            </div>
          )}
          {!q && libTab === "ilustrados" && (
            <div className="nb-paper-styles" style={CHIP_ROW}>
              {[{ id: "todas", label: "Todas" }, ...COLLECTIONS].map((c) => {
                const count = c.id === "todas" ? ILLUSTRATED.length : ILLUSTRATED.filter((s) => s.collection === c.id).length;
                return <button type="button" key={c.id} style={CHIP} aria-pressed={collection === c.id} onClick={() => setCollection(c.id)}>{c.label} ({count})</button>;
              })}
            </div>
          )}
          {!q && libTab === "pastas" && (
            <>
              <div className="nb-paper-styles" style={CHIP_ROW}>
                {["todas", ...allFolders].map((f) => (
                  <button type="button" key={f} style={CHIP} aria-pressed={activeFolder === f} onClick={() => setActiveFolder(f)}>
                    {f === "todas" ? "Todas" : f} ({f === "todas" ? library.length : library.filter((i) => i.folder === f).length})
                  </button>
                ))}
                <button type="button" style={CHIP} onClick={() => setNewFolder(newFolder === null ? "" : null)}><Plus size={13} /> Nova pasta</button>
              </div>
              {newFolder !== null && (
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    autoFocus
                    value={newFolder}
                    maxLength={24}
                    onChange={(e) => setNewFolder(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") createFolder(); }}
                    placeholder="Nome da pasta (ex.: Farmaco, Pediatria)"
                    aria-label="Nome da nova pasta"
                    style={{ flex: 1, padding: "8px 12px", border: "1px solid #e4e7dd", borderRadius: 12, font: "inherit", fontSize: ".85rem", background: "#fffefa" }}
                  />
                  <button type="button" className="nb-sticker-drawer-close" onClick={createFolder}>Criar</button>
                </div>
              )}
              {activeFolder !== "todas" && (
                <button type="button" onClick={() => deleteFolder(activeFolder)} style={{ display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "flex-start", background: "none", border: 0, color: "#a0615a", font: "inherit", fontSize: ".78rem", padding: 0, cursor: "pointer" }}>
                  <Trash2 size={13} /> Excluir pasta “{activeFolder}” (as imagens ficam na biblioteca)
                </button>
              )}
            </>
          )}
          {(libTab === "estilo" || libTab === "geral" || libTab === "pastas") && !q && (
            <label className="nb-sticker-upload">
              <Upload size={15} /> {uploading ? "Enviando…" : libTab === "estilo" ? "Importar para o estilo " + packName : libTab === "pastas" ? "Importar para " + (activeFolder === "todas" ? "minhas pastas" : "a pasta " + activeFolder) : "Importar para a biblioteca geral"}
              <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(e) => { void importImages(e.target.files); e.target.value = ""; }} />
            </label>
          )}
          {stickerError && <p className="nb-sticker-error">{stickerError}</p>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="nb-sticker-drawer-close" aria-expanded={shapesOpen} onClick={() => setShapesOpen((value) => !value)}>
              <ShapeIcon kind="diamond" size={15} /> Formas
            </button>
            <button type="button" className="nb-sticker-drawer-close" onClick={() => { addSticker("image", "polaroid:" + JSON.stringify({ shape: "arrow", arrowHead: false })); setStickerDrawer(false); setShapesOpen(false); }}>┄ Linha pontilhada</button>
          </div>
          {shapesOpen && (
            <div role="menu" aria-label="Formas" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))", gap: 8 }}>
              {SHAPE_CHOICES.map((choice) => (
                <button
                  type="button"
                  role="menuitem"
                  key={choice.key}
                  onClick={() => addShape(choice.shape, choice.ratio)}
                  style={{ display: "grid", justifyItems: "center", gap: 5, padding: "10px 4px 8px", border: "1px solid #eeebe3", borderRadius: 14, background: "#fffefa", color: "#6f5a60", font: "inherit", fontSize: ".66rem", cursor: "pointer" }}
                >
                  <ShapeIcon kind={choice.key} size={26} />
                  {choice.label}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="nb-sticker-drawer-close" onClick={() => addSticker("image", "polaroid:{}")}>+ Polaroide com minha foto</button>
          {imagesShown.length > 0 && (
            <div className="nb-sticker-library">
              {imagesShown.map(({ ref, lib }) => {
                const fav = favKeys.has(ref.key);
                return (
                  <div className="nb-sticker-library-item" key={ref.key} style={{ position: "relative" }}>
                    <button type="button" onClick={() => addSticker("image", ref.value, ref)} title={"Adicionar " + ref.label}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ref.value} alt={ref.label} draggable={false} />
                    </button>
                    <button type="button" className="nb-lib-remove" style={{ ...favButtonStyle, color: fav ? "#d9a53b" : undefined }} aria-pressed={fav} aria-label={(fav ? "Tirar dos favoritos: " : "Favoritar: ") + ref.label} onClick={() => toggleFav(ref)}>
                      <Star size={12} fill={fav ? "currentColor" : "none"} />
                    </button>
                    {lib && libTab !== "favoritos" && libTab !== "recentes" && (
                      <button type="button" className="nb-lib-remove" aria-label={"Tirar " + lib.name + " da biblioteca"} onClick={() => setLibrary((current) => current.filter((entry) => entry.id !== lib.id))}><X size={12} /></button>
                    )}
                    {lib && libTab === "pastas" && (
                      <select
                        value={lib.folder ?? ""}
                        aria-label={"Mover " + lib.name + " para uma pasta"}
                        onChange={(e) => moveImage(lib.id, e.target.value)}
                        style={{ position: "absolute", left: 2, right: 2, bottom: 2, width: "calc(100% - 4px)", fontSize: 10, padding: "1px 2px", border: "1px solid #e4e7dd", borderRadius: 8, background: "rgba(255,254,250,.94)", color: "#5d6657" }}
                      >
                        <option value="">Sem pasta</option>
                        {allFolders.map((f) => <option key={f} value={f}>{f}</option>)}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {emojiShown.length > 0 && (
            <div className="nb-sticker-drawer-grid">
              {emojiShown.map((ref) => {
                const fav = favKeys.has(ref.key);
                return (
                  <button type="button" key={ref.key} style={{ position: "relative" }} onClick={() => addSticker("emoji", ref.value, ref)} title={"Adicionar " + ref.label}>
                    <span>{ref.value}</span><small>{ref.label}</small>
                    <i
                      role="button"
                      tabIndex={0}
                      aria-pressed={fav}
                      aria-label={(fav ? "Tirar dos favoritos: " : "Favoritar: ") + ref.label}
                      style={{ position: "absolute", top: 3, right: 3, lineHeight: 0, padding: 3, fontStyle: "normal", cursor: "pointer", color: fav ? "#d9a53b" : "#b9bfb2" }}
                      onClick={(e) => { e.stopPropagation(); toggleFav(ref); }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); toggleFav(ref); } }}
                    >
                      <Star size={13} fill={fav ? "currentColor" : "none"} />
                    </i>
                  </button>
                );
              })}
            </div>
          )}
          {nothingShown && <p className="nb-sticker-error" style={{ color: "#8d9486" }}>{emptyMessage}</p>}
          <button type="button" className="nb-sticker-drawer-close" onClick={() => setStickerDrawer(false)}>Concluir</button>
        </section>
      )}

      <div className="nb-workspace-grid">
        <main className="nb-workspace-main">
          <div className="nb-workspace-section-heading">
            <div><span>SEU ESPAÇO DE ESTUDO</span><h3>{title || "Meu caderno"}</h3></div>
            <span className="nb-workspace-count">{items.length} {items.length === 1 ? "página" : "páginas"}</span>
          </div>
          <div
            className={"nb-sticker-canvas" + (editStickers ? " is-editing-stickers" : "")}
            ref={canvasRef}
          >
            {spacers.map((spacer) => <div key={spacer.uid} className="nb-wrap-spacer" aria-hidden style={spacer.style} />)}
            {children}
            {placed.map((item) => {
              const kind = lineKind(item);
              // Todos os adesivos (e as formas) se selecionam com um toque, sem precisar do modo "Editar adesivos".
              // A seta continua sendo selecionada tocando na própria linha.
              const selected = selectedId === item.uid;
              const direct = !kind.arrow && (!kind.solid || editStickers);
              const bw = boxWidth(item);
              const bh = boxHeight(item);
              const small = Math.min(bw, bh) < 70;
              const handles = kind.solid ? SHAPE_HANDLES.filter(([sx, sy]) => !small || (sx !== 0 && sy !== 0)) : CORNER_HANDLES;
              return (
                <div
                  key={item.uid}
                  data-uid={item.uid}
                  data-layer={item.layer}
                  data-solid={kind.solid ? "" : undefined}
                  data-shape-editing={kind.solid && editStickers ? "true" : undefined}
                  className={"nb-placed-sticker nb-free" + (editStickers ? " is-editing" : "") + (selected ? " is-selected" : "")}
                  style={{
                    left: item.x + "%",
                    top: item.refH ? Math.round((item.y / 100) * item.refH) : item.y + "%",
                    width: bw,
                    height: bh,
                    fontSize: item.size * 0.72,
                    transform: "translate(-50%,-50%) rotate(" + item.rotate + "deg)",
                    zIndex: item.layer === "behind" && !selected ? -1 : undefined,
                    display: kind.drawn || (!selected && item.refH && inHiddenRange((item.y / 100) * item.refH, hiddenRanges)) ? "none" : undefined,
                    // As formas só respondem ao toque no próprio desenho (veja Shape); os demais adesivos, na caixa toda.
                    ...(direct ? { pointerEvents: "auto" as const } : {}),
                    ...(direct && selected ? { touchAction: "none" as const } : {}),
                    // Selecionado: contorno fino e contínuo (no lugar do tracejado).
                    ...(direct ? { outline: selected ? "1px solid rgba(111,138,108,.6)" : "none", outlineOffset: 0 } : {}),
                  }}
                  onPointerDown={(event) => { if (kind.solid && !editStickers) return; begin(event, item, "move"); }}
                >
                  {item.value.startsWith("polaroid:")
  ? <Polaroid value={item.value} selected={selected} onChange={(value) => commit(placedRef.current.map((p) => (p.uid === item.uid ? { ...p, value } : p)))} onSelect={() => setSelectedId(item.uid)} onDelete={() => removeSticker(item.uid)} onDone={() => setSelectedId(null)} onDuplicate={() => duplicateSticker(item.uid)} />
  : item.kind === "image"
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={item.value} alt="" draggable={false} style={item.value.startsWith("data:image/svg") ? { filter: OUTLINE } : undefined} />
                    : <span>{item.value}</span>}
                  {selected && direct && (
                    <>
                      {handles.map(([sx, sy]) => (
                        <button
                          type="button"
                          key={sx + "," + sy}
                          aria-label="Redimensionar"
                          onPointerDown={(event) => begin(event, item, "resize", kind.solid ? [sx, sy] : undefined)}
                          style={{
                            position: "absolute",
                            left: sx < 0 ? -14 : sx > 0 ? "calc(100% - 14px)" : "calc(50% - 14px)",
                            top: sy < 0 ? -14 : sy > 0 ? "calc(100% - 14px)" : "calc(50% - 14px)",
                            width: 28,
                            height: 28,
                            padding: 0,
                            border: 0,
                            background: "transparent",
                            display: "grid",
                            placeItems: "center",
                            pointerEvents: "auto",
                            touchAction: "none",
                            cursor: HANDLE_CURSOR[sx + "," + sy],
                            zIndex: 6,
                          }}
                        >
                          <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#fff", border: "1.5px solid #6f8a6c", boxShadow: "0 1px 3px rgba(0,0,0,.25)" }} />
                        </button>
                      ))}
                      <button
                        type="button"
                        aria-label="Girar"
                        onPointerDown={(event) => begin(event, item, "rotate")}
                        style={{ position: "absolute", left: "calc(50% - 14px)", top: -46, width: 28, height: 28, padding: 0, border: 0, background: "transparent", display: "grid", placeItems: "center", pointerEvents: "auto", touchAction: "none", cursor: "grab", zIndex: 6 }}
                      >
                        <span style={{ width: 22, height: 22, borderRadius: "50%", background: "#fff", color: "#6f8a6c", display: "grid", placeItems: "center", boxShadow: "0 1px 4px rgba(0,0,0,.25)" }}><RotateCw size={12} /></span>
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {barItem && (
            <StickerBar
              key={barItem.uid}
              layer={barItem.layer ?? "front"}
              onLayer={(layer) => setLayer(barItem.uid, layer)}
              onOrder={(where) => reorderSticker(barItem.uid, where)}
              onDuplicate={() => duplicateSticker(barItem.uid)}
              onDelete={() => removeSticker(barItem.uid)}
              onDone={() => setSelectedId(null)}
            />
          )}
          {placed.length > 0 && (
            <div
              className="nb-sticker-controls"
              style={{ position: "sticky", bottom: 12, zIndex: 20, width: "fit-content", padding: 6, borderRadius: 999, background: "rgba(251,252,248,.94)", boxShadow: "0 4px 14px rgba(32,36,30,.14)" }}
            >
              <button type="button" onClick={() => { if (!editStickers) emitContext({ kind: "sticker" }); setEditStickers(!editStickers); setSelectedId(null); }}>
                {editStickers ? <Check size={14} /> : <Move size={14} />}
                {editStickers ? "Concluir edição" : "Editar adesivos"}
              </button>
              {editStickers && <span className="nb-hint">Arraste para mover · pinça com 2 dedos para aumentar</span>}
            </div>
          )}
          {selectedItem && (
            <div className="nb-layer-bar" role="group" aria-label="Camadas da forma selecionada">
              {LAYER_OPTIONS.map((option) => (
                <button type="button" key={option.id} aria-pressed={(selectedItem.layer ?? "front") === option.id} onClick={() => setLayer(selectedItem.uid, option.id)}>{option.label}</button>
              ))}
              <button type="button" onClick={() => reorderSticker(selectedItem.uid, "front")}>Trazer para frente</button>
              <button type="button" onClick={() => reorderSticker(selectedItem.uid, "back")}>Enviar para trás</button>
            </div>
          )}
        </main>
      </div>
    </section>
  );
}
