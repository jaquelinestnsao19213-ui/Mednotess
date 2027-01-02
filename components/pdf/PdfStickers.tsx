"use client";

// Adesivos sobre UMA página do PDF. Mesma mecânica do caderno (arrastar, puxar o canto, girar, pinça com 2 dedos,
// duplicar e apagar), mas tudo em fração da página: o adesivo acompanha a página em qualquer zoom.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Move, RotateCw, Copy, X, Layers } from "lucide-react";
import Polaroid from "../Polaroid";
import { OUTLINE, clamp } from "../StickerLibrary";
import { STICKER_MAX, STICKER_MIN, stickerLayer, type PdfSticker, type StickerLayer } from "./types";

type Props = {
  stickers: PdfSticker[];
  // Camada desta instância: "behind" renderiza atrás da escrita/texto (dá para escrever por cima do adesivo,
  // como fita no papel); "front" renderiza na frente. A página monta uma instância de cada.
  layer: StickerLayer;
  width: number; // largura da página na tela (px)
  editing: boolean; // ferramenta "Adesivos" ligada: dá para mexer nos adesivos
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  // "gesture" = fim de um gesto (mover, redimensionar, girar); "edit" = edição do conteúdo (legenda, foto, cor da forma),
  // que chega a cada toque e é agrupada num único passo do desfazer.
  onChange: (from: PdfSticker, to: PdfSticker, kind: "gesture" | "edit") => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
};

type Mode = "move" | "resize" | "rotate";
// [lado horizontal, lado vertical]: cantos e meios de cada lado, para alargar ou achatar as formas.
const HANDLES: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]];

function shapeOf(value: string): string {
  if (!value.startsWith("polaroid:")) return "";
  try { return (JSON.parse(value.slice("polaroid:".length)) as { shape?: string }).shape ?? ""; } catch { return ""; }
}
function drawnLine(value: string): boolean {
  if (shapeOf(value) !== "arrow") return false;
  try { return (JSON.parse(value.slice("polaroid:".length)) as { points?: unknown[] }).points!.length > 1; } catch { return false; }
}

export default function PdfStickers({ stickers: all, layer: layerKind, width, editing, selectedId, onSelect, onChange, onDuplicate, onDelete }: Props) {
  const stickers = all.filter((s) => stickerLayer(s) === layerKind);
  const layer = useRef<HTMLDivElement>(null);
  // Durante o gesto o adesivo mexe só aqui (sem gravar a cada pixel); ao soltar vai uma única alteração para o histórico.
  const [live, setLive] = useState<{ id: string; patch: Partial<PdfSticker> } | null>(null);
  const gesture = useRef<{ id: string; addPointer: (id: number, x: number, y: number) => void } | null>(null);

  function begin(event: ReactPointerEvent<HTMLElement>, item: PdfSticker, mode: Mode, handle?: [number, number]) {
    if (!editing || item.ro) return;
    const box = layer.current;
    if (!box) return;
    event.stopPropagation();
    event.preventDefault();
    onSelect(item.id);

    // Um segundo dedo no mesmo adesivo vira pinça.
    const running = gesture.current;
    if (running) {
      if (running.id === item.id) running.addPointer(event.pointerId, event.clientX, event.clientY);
      return;
    }

    const rect = box.getBoundingClientRect();
    const cx = rect.left + item.x * rect.width;
    const cy = rect.top + item.y * rect.height;
    const startX = event.clientX;
    const startY = event.clientY;
    const angleOffset = (Math.atan2(startY - cy, startX - cx) * 180) / Math.PI - item.rotate;
    const pointers = new Map<number, { x: number; y: number }>([[event.pointerId, { x: startX, y: startY }]]);
    let pinch: { dist: number; size: number; h?: number } | null = null;
    let frame = 0; // no máximo um redesenho por quadro da tela (arrastar fica leve)
    let latest: Partial<PdfSticker> = {};
    let changed = false;

    const spread = () => {
      const [a, b] = Array.from(pointers.values());
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const apply = (patch: Partial<PdfSticker>) => {
      latest = { ...latest, ...patch };
      changed = true;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; setLive({ id: item.id, patch: latest }); });
    };

    const move = (ev: PointerEvent) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size >= 2) {
        if (!pinch) pinch = { dist: Math.max(1, spread()), size: latest.size ?? item.size, h: latest.h ?? item.h };
        const k = spread() / pinch.dist;
        apply({ size: clamp(pinch.size * k, STICKER_MIN, STICKER_MAX), ...(pinch.h ? { h: clamp(pinch.h * k, 0.02, 1.4) } : {}) });
        return;
      }
      if (pinch) return;
      if (mode === "move") {
        apply({
          x: clamp(item.x + (ev.clientX - startX) / rect.width, 0, 1),
          y: clamp(item.y + (ev.clientY - startY) / rect.height, 0, 1),
        });
      } else if (mode === "resize" && handle) {
        // Estica só o lado puxado (mesmo com a forma girada); o lado oposto fica parado.
        const rad = (item.rotate * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const w0 = item.size * rect.width;
        const h0 = (item.h ?? item.size) * rect.width;
        const nw = handle[0] ? clamp(w0 + handle[0] * (dx * cos + dy * sin), STICKER_MIN * rect.width, STICKER_MAX * rect.width) : w0;
        const nh = handle[1] ? clamp(h0 + handle[1] * (dy * cos - dx * sin), 0.02 * rect.width, 1.4 * rect.width) : h0;
        const ox = (handle[0] * (nw - w0)) / 2;
        const oy = (handle[1] * (nh - h0)) / 2;
        apply({
          size: nw / rect.width,
          h: nh / rect.width,
          x: clamp(item.x + (ox * cos - oy * sin) / rect.width, 0, 1),
          y: clamp(item.y + (ox * sin + oy * cos) / rect.height, 0, 1),
        });
      } else if (mode === "resize") {
        // o canto está a (lado × √2 ÷ 2) do centro
        apply({ size: clamp((Math.hypot(ev.clientX - cx, ev.clientY - cy) * Math.SQRT2) / rect.width, STICKER_MIN, STICKER_MAX) });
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
      gesture.current = null;
      cancelAnimationFrame(frame);
      setLive(null);
      if (changed) onChange(item, { ...item, ...latest }, "gesture");
    };

    gesture.current = {
      id: item.id,
      addPointer: (id, x, y) => {
        pointers.set(id, { x, y });
        if (pointers.size === 2) pinch = { dist: Math.max(1, spread()), size: latest.size ?? item.size, h: latest.h ?? item.h };
      },
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  return (
    // "nb-sticker-canvas": as formas (seta, círculo...) e a polaroide procuram este elemento para se posicionar.
    <div ref={layer} className={"nb-sticker-canvas pdf-stickers" + (editing ? " is-editing-pdf" : "")} data-layer={layerKind} data-nopan={editing ? "" : undefined} aria-hidden={stickers.length === 0}>
      {stickers.map((base) => {
        const item = live && live.id === base.id ? { ...base, ...live.patch } : base;
        const px = item.size * width;
        const editable = editing && !item.ro;
        const selected = editable && selectedId === item.id;
        const shape = shapeOf(item.value);
        const line = shape === "arrow";
        const solid = !!shape && !line;
        const py = item.h ? item.h * width : px;
        return (
          <div
            key={item.id}
            data-nopan={editable ? "" : undefined}
            className={"nb-placed-sticker nb-free" + (editable ? " is-editing" : "") + (selected ? " is-selected" : "")}
            style={{
              left: item.x * 100 + "%",
              top: item.y * 100 + "%",
              width: px,
              height: py,
              fontSize: px * 0.72,
              transform: "translate(-50%,-50%) rotate(" + item.rotate + "deg)",
              // A linha desenhada se seleciona tocando nela; a caixa quadrada invisível só atrapalhava.
              display: drawnLine(item.value) ? "none" : undefined,
            }}
            onPointerDown={(event) => { if (!line) begin(event, item, "move"); }}
          >
            {item.value.startsWith("polaroid:") ? (
              <Polaroid
                value={item.value}
                selected={selected}
                onChange={(value) => onChange(base, { ...base, value }, "edit")}
                onSelect={editable ? () => onSelect(item.id) : undefined}
                onDelete={editable ? () => onDelete(item.id) : undefined}
                onDone={() => onSelect(null)}
                onDuplicate={() => onDuplicate(item.id)}
              />
            ) : item.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.value} alt="" draggable={false} style={item.value.startsWith("data:image/svg") ? { filter: OUTLINE } : undefined} />
            ) : (
              <span>{item.value}</span>
            )}
            {selected && !line && (
              <>
                {solid ? HANDLES.filter(([sx, sy]) => Math.min(px, py) >= 44 || (sx !== 0 && sy !== 0)).map(([sx, sy]) => (
                  <button type="button" key={sx + "," + sy} className="nb-sticker-handle pdf-shape-handle" aria-label="Redimensionar forma"
                    style={{ left: "calc(" + (sx + 1) * 50 + "% - 14px)", top: "calc(" + (sy + 1) * 50 + "% - 14px)" }}
                    onPointerDown={(event) => begin(event, item, "resize", [sx, sy])}><span /></button>
                )) : (
                  <button type="button" className="nb-sticker-handle nb-sticker-resize" aria-label="Redimensionar adesivo" onPointerDown={(event) => begin(event, item, "resize")}><Move size={13} /></button>
                )}
                <button type="button" className="nb-sticker-handle nb-sticker-rotate" aria-label="Girar adesivo" onPointerDown={(event) => begin(event, item, "rotate")}><RotateCw size={13} /></button>
                {/* Camada: atrás da escrita (escrever por cima, como fita) ou na frente. Contra-gira para ficar legível. */}
                <div
                  className="pdf-sticker-layerbar"
                  role="group"
                  aria-label="Camada do adesivo"
                  style={{ transform: `translateX(-50%) rotate(${-item.rotate}deg)` }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <Layers size={13} aria-hidden="true" />
                  <button type="button" aria-pressed={layerKind === "behind"} className={layerKind === "behind" ? "on" : undefined}
                    onClick={() => { if (layerKind !== "behind") onChange(base, { ...base, layer: "behind" }, "gesture"); }}>
                    Atrás da escrita
                  </button>
                  <button type="button" aria-pressed={layerKind === "front"} className={layerKind === "front" ? "on" : undefined}
                    onClick={() => { if (layerKind !== "front") onChange(base, { ...base, layer: "front" }, "gesture"); }}>
                    Na frente
                  </button>
                </div>
                {!solid && <>
                <button type="button" className="nb-sticker-handle" style={{ left: -14, bottom: -14 }} aria-label="Duplicar adesivo" onPointerDown={(event) => event.stopPropagation()} onClick={() => onDuplicate(item.id)}><Copy size={13} /></button>
                <button type="button" className="nb-sticker-handle nb-sticker-delete" aria-label="Remover adesivo" onPointerDown={(event) => event.stopPropagation()} onClick={() => onDelete(item.id)}><X size={13} /></button>
                </>}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
