"use client";

import { useEffect, useMemo, useState, type PointerEvent, type ReactNode } from "react";
import { Sparkles, X, Sticker, Move, Check } from "lucide-react";
import "./notebook-stickers.css";

type NotebookChild = { id: string; title: string | null };
type StickerItem = { id: string; emoji: string; label: string };
type PlacedSticker = { id: string; x: number; y: number; rotate: number };

const stickerCatalog: Record<string, StickerItem[]> = {
  wellness: [{id:"avocado",emoji:"🥑",label:"Abacate"},{id:"matcha",emoji:"🍵",label:"Matcha"},{id:"glasses",emoji:"🕶️",label:"Óculos"},{id:"tennis",emoji:"🎾",label:"Tênis"},{id:"headphones",emoji:"🎧",label:"Fones"},{id:"weights",emoji:"🏋️",label:"Treino"},{id:"journal",emoji:"📔",label:"Diário"},{id:"skincare",emoji:"🧴",label:"Skincare"}],
  girly: [{id:"bow",emoji:"🎀",label:"Laço"},{id:"tulip",emoji:"🌷",label:"Tulipa"},{id:"ballet",emoji:"🩰",label:"Ballet"},{id:"heart",emoji:"💗",label:"Coração"},{id:"mirror",emoji:"🪞",label:"Espelho"},{id:"cupcake",emoji:"🧁",label:"Doce"},{id:"letter",emoji:"💌",label:"Carta"},{id:"sparkle",emoji:"✨",label:"Brilho"}],
  classic: [{id:"books",emoji:"📚",label:"Livros"},{id:"coffee",emoji:"☕",label:"Café"},{id:"pen",emoji:"🖋️",label:"Caneta"},{id:"clock",emoji:"🕰️",label:"Relógio"},{id:"key",emoji:"🗝️",label:"Chave"},{id:"paper",emoji:"📰",label:"Jornal"},{id:"feather",emoji:"🪶",label:"Pena"},{id:"bear",emoji:"🧸",label:"Urso"}],
  dreamy: [{id:"cloud",emoji:"☁️",label:"Nuvem"},{id:"moon",emoji:"🌙",label:"Lua"},{id:"star",emoji:"⭐",label:"Estrela"},{id:"butterfly",emoji:"🦋",label:"Borboleta"},{id:"bubbles",emoji:"🫧",label:"Bolhas"},{id:"lavender",emoji:"🪻",label:"Lavanda"},{id:"wings",emoji:"🪽",label:"Asas"},{id:"comet",emoji:"💫",label:"Cometa"}],
  elegant: [{id:"candle",emoji:"🕯️",label:"Vela"},{id:"ring",emoji:"💍",label:"Anel"},{id:"rose",emoji:"🥀",label:"Rosa"},{id:"fan",emoji:"🪭",label:"Leque"},{id:"needle",emoji:"🪡",label:"Bordado"},{id:"heart",emoji:"🖤",label:"Coração"},{id:"wine",emoji:"🍷",label:"Taça"},{id:"sparkle",emoji:"✨",label:"Brilho"}],
  cozy: [{id:"yarn",emoji:"🧶",label:"Tricô"},{id:"socks",emoji:"🧦",label:"Meias"},{id:"leaves",emoji:"🍂",label:"Outono"},{id:"book",emoji:"📖",label:"Livro"},{id:"tea",emoji:"🫖",label:"Chá"},{id:"candle",emoji:"🕯️",label:"Vela"},{id:"cookie",emoji:"🍪",label:"Cookie"},{id:"cat",emoji:"🐈",label:"Gato"}],
};

export default function NotebookWorkspace({
  pageId, title, items, accentColor = "#526d62", stickers = [], stickerPack = "wellness", children,
}: {
  pageId: string; title: string; items: NotebookChild[]; calendarEnabled?: boolean;
  calendarColor?: string; calendarTitle?: string; widgets?: string[]; accentColor?: string;
  stickers?: string[]; stickerPack?: string; children: ReactNode;
}) {
  const [stickerDrawer, setStickerDrawer] = useState(false);
  const [editStickers, setEditStickers] = useState(false);
  const [placed, setPlaced] = useState<PlacedSticker[]>([]);
  const [stickersReady, setStickersReady] = useState(false);
  const storageKey = "mednotes:placed-stickers:" + pageId;
  const visibleStickers = useMemo(() => {
    const catalog = stickerCatalog[stickerPack] ?? stickerCatalog.wellness;
    return stickers.slice(0, 8).map((id) => catalog.find((item) => item.id === id)).filter((item): item is StickerItem => Boolean(item));
  }, [stickers, stickerPack]);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(saved)) setPlaced(saved.filter((item): item is PlacedSticker =>
        item && typeof item.id === "string" && Number.isFinite(item.x) && Number.isFinite(item.y) && Number.isFinite(item.rotate)
      ).slice(0, 3));
    } catch { setPlaced([]); }
    setStickersReady(true);
  }, [storageKey]);

  useEffect(() => {
    if (!stickersReady) return;
    try { window.localStorage.setItem(storageKey, JSON.stringify(placed)); } catch { /* armazenamento local indisponível */ }
  }, [storageKey, placed, stickersReady]);

  function addSticker(id: string) {
    setPlaced((current) => current.length >= 3 || current.some((item) => item.id === id)
      ? current
      : [...current, { id, x: 18 + current.length * 28, y: 12 + current.length * 18, rotate: current.length % 2 === 0 ? -5 : 4 }]);
  }

  function moveSticker(id: string, event: PointerEvent<HTMLButtonElement>) {
    const canvas = event.currentTarget.parentElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(2, Math.min(96, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(2, Math.min(96, ((event.clientY - rect.top) / rect.height) * 100));
    setPlaced((current) => current.map((item) => item.id === id ? { ...item, x, y } : item));
  }

  return (
    <section className="nb-workspace notebook-paper" style={{ "--nb-widget-accent": accentColor } as React.CSSProperties}>
      <div className="nb-workspace-topline">
        <span><Sparkles size={13} /> {title || "MEU CADERNO"}</span>
        <button type="button" className="nb-sticker-drawer-toggle" onClick={() => setStickerDrawer((value) => !value)} aria-expanded={stickerDrawer}>
          <Sticker size={15} /> Adesivos
        </button>
      </div>
      {stickerDrawer && (
        <section className="nb-sticker-drawer" aria-label="Escolher adesivos">
          <div><strong>Adesivos do seu estilo</strong><small>Escolha até três e posicione sobre a página.</small></div>
          <div className="nb-sticker-drawer-grid">
            {visibleStickers.map((sticker) => (
              <button type="button" key={sticker.id} onClick={() => addSticker(sticker.id)} disabled={placed.length >= 3 || placed.some((item) => item.id === sticker.id)} title={"Adicionar " + sticker.label}>
                <span>{sticker.emoji}</span><small>{sticker.label}</small>
              </button>
            ))}
          </div>
          <button type="button" className="nb-sticker-drawer-close" onClick={() => setStickerDrawer(false)}>Concluir</button>
        </section>
      )}
      <div className="nb-workspace-grid">
        <main className="nb-workspace-main">
          <div className="nb-workspace-section-heading">
            <div><span>SEU ESPAÇO DE ESTUDO</span><h3>{title || "Meu caderno"}</h3></div>
            <span className="nb-workspace-count">{items.length} {items.length === 1 ? "página" : "páginas"}</span>
          </div>
          <div className="nb-sticker-canvas">
            {children}
            {placed.map((item) => {
              const sticker = visibleStickers.find((entry) => entry.id === item.id);
              if (!sticker) return null;
              return (
                <button
                  type="button" key={item.id}
                  className={"nb-placed-sticker" + (editStickers ? " is-editing" : "")}
                  style={{ left: item.x + "%", top: item.y + "%", transform: "translate(-50%,-50%) rotate(" + item.rotate + "deg)" }}
                  onPointerDown={(event) => { if (editStickers) event.currentTarget.setPointerCapture(event.pointerId); }}
                  onPointerUp={(event) => { if (editStickers) moveSticker(item.id, event); }}
                  aria-label={editStickers ? "Reposicionar " + sticker.label : sticker.label}
                  title={sticker.label}
                >{sticker.emoji}</button>
              );
            })}
          </div>
          {placed.length > 0 && (
            <div className="nb-sticker-controls">
              <button type="button" onClick={() => setEditStickers((value) => !value)}>
                {editStickers ? <Check size={14} /> : <Move size={14} />}
                {editStickers ? "Concluir posição" : "Editar posições"}
              </button>
              {placed.map((item) => (
                <button type="button" key={item.id} onClick={() => setPlaced((current) => current.filter((sticker) => sticker.id !== item.id))} aria-label={"Remover adesivo " + item.id}><X size={13} /></button>
              ))}
            </div>
          )}
        </main>
      </div>
    </section>
  );
}
