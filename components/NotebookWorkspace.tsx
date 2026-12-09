"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Sparkles, X, Sticker, Move, Check, Upload, RotateCw, Palette, Copy } from "lucide-react";
import { uploadFile } from "@/lib/upload";
import { COLLECTIONS, ILLUSTRATED } from "./sticker-collections";
import "./notebook-stickers.css";
import "./notebook-sticker-touch.css";
import "./notebook-freeform.css";

type NotebookChild = { id: string; title: string | null };
type StickerItem = { id: string; emoji: string; label: string };

export type PlacedSticker = { uid: string; kind: "emoji" | "image"; value: string; x: number; y: number; size: number; rotate: number };
export type PaperSetting = { style?: "plain" | "dots" | "grid" | "lines"; color?: string; bg?: string };
// scope: "geral" (todos os cadernos) ou o nome do estilo (wellness, girly...) para aparecer só nos cadernos desse estilo
type LibraryImage = { id: string; src: string; name: string; scope?: string };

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
const PAPER_BG = ["#ffffff", "#faf8f4", "#fdf1f4", "#f1f6fb", "#f5f1fb", "#f1f7f0"];
const PAPER_INK = ["#8d9c8a", "#d49aaa", "#8fa8c8", "#c9b06a", "#a999c9", "#8a8a8a"];
const LIBRARY_KEY = "mednotes:sticker-library";
// contorno branco de adesivo para as ilustrações em SVG
const OUTLINE = "drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff) drop-shadow(0 2px 3px rgba(40,36,30,.2))";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const newUid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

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
      out.push({ uid: r.uid, kind: r.kind, value: r.value, x, y, rotate, size: Number.isFinite(r.size) ? clamp(Number(r.size), 24, 500) : 72 });
    } else if (typeof r.id === "string") {
      const found = all.find((item) => item.id === r.id);
      if (found) out.push({ uid: newUid(), kind: "emoji", value: found.emoji, x, y, rotate, size: 56 });
    }
  }
  return out.slice(0, 120);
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
  const [libTab, setLibTab] = useState<"estilo" | "geral" | "ilustrados">("estilo");
  const [collection, setCollection] = useState("todas");
  const [query, setQuery] = useState("");
  const [paperOpen, setPaperOpen] = useState(false);
  const [editStickers, setEditStickers] = useState(false);
  const [placed, setPlaced] = useState<PlacedSticker[]>(() => sanitizePlaced(placedProp));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [library, setLibrary] = useState<LibraryImage[]>([]);
  const [libraryReady, setLibraryReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stickerError, setStickerError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const placedRef = useRef(placed);
  placedRef.current = placed;
  const notifyRef = useRef(onPlacedChange);
  notifyRef.current = onPlacedChange;
  // gesto em andamento (arrastar ou pinça) — permite que um segundo dedo vire pinça
  const gestureRef = useRef<{ uid: string; addPointer: (id: number, x: number, y: number) => void } | null>(null);

  const packId = stickerCatalog[stickerPack] ? stickerPack : "wellness";
  const packName = PACK_NAMES[packId] ?? "do estilo";
  const scope = libTab === "estilo" ? packId : "geral";
  const q = query.trim().toLowerCase();
  const has = (text: string) => text.toLowerCase().includes(q);
  // com busca, procura em tudo (estilo, geral, ilustrados e importados); sem busca, mostra só a aba aberta
  const shownEmoji = q
    ? [...stickerCatalog[packId], ...generalPack].filter((s) => has(s.label))
    : libTab === "estilo" ? stickerCatalog[packId] : libTab === "geral" ? generalPack : [];
  const shownImages = q
    ? library.filter((image) => has(image.name))
    : libTab === "ilustrados" ? [] : library.filter((image) => (image.scope ?? "geral") === scope);
  const shownIllustrated = q
    ? ILLUSTRATED.filter((s) => has(s.name + " " + s.tags))
    : libTab === "ilustrados" ? ILLUSTRATED.filter((s) => collection === "todas" || s.collection === collection) : [];

  useEffect(() => {
    if (placedRef.current.length > 0) return;
    try {
      const legacy = sanitizePlaced(JSON.parse(window.localStorage.getItem("mednotes:placed-stickers:" + pageId) || "[]"));
      if (legacy.length > 0) { setPlaced(legacy); notifyRef.current?.(legacy); }
    } catch { /* armazenamento local indisponível */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(window.localStorage.getItem(LIBRARY_KEY) || "[]");
      if (Array.isArray(saved)) setLibrary(saved.filter((x): x is LibraryImage => x && typeof x.id === "string" && typeof x.src === "string"));
    } catch { /* sem biblioteca salva */ }
    setLibraryReady(true);
  }, []);
  useEffect(() => {
    if (!libraryReady) return;
    try { window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(library)); } catch { /* armazenamento local indisponível */ }
  }, [library, libraryReady]);

  function commit(next: PlacedSticker[]) {
    setPlaced(next);
    notifyRef.current?.(next);
  }

  function addSticker(kind: "emoji" | "image", value: string) {
    const count = placedRef.current.length;
    const item: PlacedSticker = { uid: newUid(), kind, value, x: 50 + ((count % 4) - 1.5) * 10, y: 8 + (count % 5) * 6, size: kind === "image" ? 120 : 72, rotate: 0 };
    commit([...placedRef.current, item].slice(-120));
    setSelectedId(item.uid);
    setEditStickers(true);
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

  async function importImages(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setStickerError(null);
    const added: LibraryImage[] = [];
    for (const file of Array.from(files).slice(0, 30)) {
      if (!file.type.startsWith("image/")) continue;
      try {
        added.push({ id: newUid(), src: await uploadFile(file), name: file.name, scope });
      } catch {
        setStickerError("Não foi possível enviar “" + file.name + "”. Tente de novo.");
      }
    }
    if (added.length) setLibrary((current) => [...added, ...current].slice(0, 400));
    setUploading(false);
  }

  function begin(event: ReactPointerEvent<HTMLElement>, item: PlacedSticker, mode: "move" | "resize" | "rotate") {
    if (!editStickers) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    event.stopPropagation();
    event.preventDefault();
    setSelectedId(item.uid);

    // segundo dedo no mesmo adesivo: vira pinça
    const running = gestureRef.current;
    if (running) {
      if (running.uid === item.uid) running.addPointer(event.pointerId, event.clientX, event.clientY);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + (item.x / 100) * rect.width;
    const cy = rect.top + (item.y / 100) * rect.height;
    const startX = event.clientX;
    const startY = event.clientY;
    const angleOffset = (Math.atan2(startY - cy, startX - cx) * 180) / Math.PI - item.rotate;
    const pointers = new Map<number, { x: number; y: number }>([[event.pointerId, { x: startX, y: startY }]]);
    let pinch: { dist: number; size: number } | null = null;
    let latest: Partial<PlacedSticker> = {};

    const spread = () => {
      const [a, b] = Array.from(pointers.values());
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const apply = (patch: Partial<PlacedSticker>) => {
      latest = { ...latest, ...patch };
      setPlaced((current) => current.map((entry) => (entry.uid === item.uid ? { ...entry, ...latest } : entry)));
    };

    const move = (ev: PointerEvent) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size >= 2) {
        if (!pinch) pinch = { dist: Math.max(1, spread()), size: latest.size ?? item.size };
        apply({ size: Math.round(clamp(pinch.size * (spread() / pinch.dist), 28, 500)) });
        return;
      }
      if (pinch) return; // depois da pinça, o dedo que sobrou não arrasta
      if (mode === "move") {
        apply({
          x: clamp(item.x + ((ev.clientX - startX) / rect.width) * 100, 0, 100),
          y: clamp(item.y + ((ev.clientY - startY) / rect.height) * 100, 0, 100),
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
      commit(placedRef.current.map((entry) => (entry.uid === item.uid ? { ...entry, ...latest } : entry)));
    };

    gestureRef.current = {
      uid: item.uid,
      addPointer: (id, x, y) => {
        pointers.set(id, { x, y });
        if (pointers.size === 2) pinch = { dist: Math.max(1, spread()), size: latest.size ?? item.size };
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
  const nothingShown = shownEmoji.length + shownImages.length + shownIllustrated.length === 0;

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
            {PAPER_STYLES.map((option) => (
              <button type="button" key={option.id} aria-pressed={paperStyle === option.id} onClick={() => patchPaper({ style: option.id })}>
                <i className="nb-paper-swatch" data-paper={option.id} style={css as React.CSSProperties} />
                {option.label}
              </button>
            ))}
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
          <div><strong>Biblioteca de adesivos</strong><small>Toque para colocar na página. Depois arraste, faça pinça com dois dedos para mudar o tamanho, gire ou duplique.</small></div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar adesivo (ex.: coração, prova, água)…"
            aria-label="Buscar adesivo"
            style={{ padding: "9px 12px", border: "1px solid #e4e7dd", borderRadius: 12, font: "inherit", fontSize: ".85rem", background: "#fffefa" }}
          />
          {!q && (
            <div className="nb-paper-styles" role="tablist" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
              <button type="button" role="tab" aria-pressed={libTab === "estilo"} onClick={() => setLibTab("estilo")}>Estilo {packName}</button>
              <button type="button" role="tab" aria-pressed={libTab === "geral"} onClick={() => setLibTab("geral")}>Geral</button>
              <button type="button" role="tab" aria-pressed={libTab === "ilustrados"} onClick={() => setLibTab("ilustrados")}>Ilustrados</button>
            </div>
          )}
          {!q && libTab === "ilustrados" && (
            <div className="nb-paper-styles" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
              {[{ id: "todas", label: "Todas" }, ...COLLECTIONS].map((c) => (
                <button type="button" key={c.id} aria-pressed={collection === c.id} onClick={() => setCollection(c.id)}>{c.label}</button>
              ))}
            </div>
          )}
          <label className="nb-sticker-upload">
            <Upload size={15} /> {uploading ? "Enviando…" : libTab === "estilo" ? "Importar para o estilo " + packName : "Importar para a biblioteca geral"}
            <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(e) => { void importImages(e.target.files); e.target.value = ""; }} />
          </label>
          {stickerError && <p className="nb-sticker-error">{stickerError}</p>}
          {shownIllustrated.length > 0 && (
            <div className="nb-sticker-library">
              {shownIllustrated.map((sticker) => (
                <div className="nb-sticker-library-item" key={sticker.id}>
                  <button type="button" onClick={() => addSticker("image", sticker.src)} title={"Adicionar " + sticker.name}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={sticker.src} alt={sticker.name} draggable={false} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {shownImages.length > 0 && (
            <div className="nb-sticker-library">
              {shownImages.map((image) => (
                <div className="nb-sticker-library-item" key={image.id}>
                  <button type="button" onClick={() => addSticker("image", image.src)} title={"Adicionar " + image.name}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image.src} alt={image.name} draggable={false} />
                  </button>
                  <button type="button" className="nb-lib-remove" aria-label={"Tirar " + image.name + " da biblioteca"} onClick={() => setLibrary((current) => current.filter((entry) => entry.id !== image.id))}><X size={12} /></button>
                </div>
              ))}
            </div>
          )}
          {shownEmoji.length > 0 && (
            <div className="nb-sticker-drawer-grid">
              {shownEmoji.map((sticker) => (
                <button type="button" key={sticker.id} onClick={() => addSticker("emoji", sticker.emoji)} title={"Adicionar " + sticker.label}>
                  <span>{sticker.emoji}</span><small>{sticker.label}</small>
                </button>
              ))}
            </div>
          )}
          {nothingShown && <p className="nb-sticker-error" style={{ color: "#8d9486" }}>{q ? "Nenhum adesivo encontrado." : "Nada aqui ainda. Importe imagens para esta aba."}</p>}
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
            className="nb-sticker-canvas"
            ref={canvasRef}
            onPointerDown={(event) => { if (editStickers && !(event.target as HTMLElement).closest(".nb-placed-sticker")) setSelectedId(null); }}
          >
            {children}
            {placed.map((item) => {
              const selected = editStickers && selectedId === item.uid;
              return (
                <div
                  key={item.uid}
                  className={"nb-placed-sticker nb-free" + (editStickers ? " is-editing" : "") + (selected ? " is-selected" : "")}
                  style={{ left: item.x + "%", top: item.y + "%", width: item.size, height: item.size, fontSize: item.size * 0.72, transform: "translate(-50%,-50%) rotate(" + item.rotate + "deg)" }}
                  onPointerDown={(event) => begin(event, item, "move")}
                >
                  {item.kind === "image"
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={item.value} alt="" draggable={false} style={item.value.startsWith("data:image/svg") ? { filter: OUTLINE } : undefined} />
                    : <span>{item.value}</span>}
                  {selected && (
                    <>
                      <button type="button" className="nb-sticker-handle nb-sticker-resize" aria-label="Redimensionar adesivo" onPointerDown={(event) => begin(event, item, "resize")}><Move size={13} /></button>
                      <button type="button" className="nb-sticker-handle nb-sticker-rotate" aria-label="Girar adesivo" onPointerDown={(event) => begin(event, item, "rotate")}><RotateCw size={13} /></button>
                      <button type="button" className="nb-sticker-handle" style={{ left: -14, bottom: -14 }} aria-label="Duplicar adesivo" onPointerDown={(event) => event.stopPropagation()} onClick={() => duplicateSticker(item.uid)}><Copy size={13} /></button>
                      <button type="button" className="nb-sticker-handle nb-sticker-delete" aria-label="Remover adesivo" onPointerDown={(event) => event.stopPropagation()} onClick={() => removeSticker(item.uid)}><X size={13} /></button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {placed.length > 0 && (
            <div
              className="nb-sticker-controls"
              style={{ position: "sticky", bottom: 12, zIndex: 20, width: "fit-content", padding: 6, borderRadius: 999, background: "rgba(251,252,248,.94)", boxShadow: "0 4px 14px rgba(32,36,30,.14)" }}
            >
              <button type="button" onClick={() => { setEditStickers((value) => !value); setSelectedId(null); }}>
                {editStickers ? <Check size={14} /> : <Move size={14} />}
                {editStickers ? "Concluir edição" : "Editar adesivos"}
              </button>
              {editStickers && <span className="nb-hint">Arraste para mover · pinça com 2 dedos para aumentar</span>}
            </div>
          )}
        </main>
      </div>
    </section>
  );
}
