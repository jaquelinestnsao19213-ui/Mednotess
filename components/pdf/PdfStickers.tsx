"use client";

// Adesivos sobre UMA página do PDF. Mesma mecânica do caderno (arrastar, puxar o canto, girar, pinça com 2 dedos,
// duplicar e apagar), mas tudo em fração da página: o adesivo acompanha a página em qualquer zoom.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Move, RotateCw, Copy, X } from "lucide-react";
import Polaroid from "../Polaroid";
import { OUTLINE, clamp } from "../StickerLibrary";
import { STICKER_MAX, STICKER_MIN, type PdfSticker } from "./types";

type Props = {
  stickers: PdfSticker[];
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

export default function PdfStickers({ stickers, width, editing, selectedId, onSelect, onChange, onDuplicate, onDelete }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  // Durante o gesto o adesivo mexe só aqui (sem gravar a cada pixel); ao soltar vai uma única alteração para o histórico.
  const [live, setLive] = useState<{ id: string; patch: Partial<PdfSticker> } | null>(null);
  const gesture = useRef<{ id: string; addPointer: (id: number, x: number, y: number) => void } | null>(null);

  function begin(event: ReactPointerEvent<HTMLElement>, item: PdfSticker, mode: Mode) {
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
    let pinch: { dist: number; size: number } | null = null;
    let latest: Partial<PdfSticker> = {};
    let changed = false;

    const spread = () => {
      const [a, b] = Array.from(pointers.values());
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const apply = (patch: Partial<PdfSticker>) => {
      latest = { ...latest, ...patch };
      changed = true;
      setLive({ id: item.id, patch: latest });
    };

    const move = (ev: PointerEvent) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size >= 2) {
        if (!pinch) pinch = { dist: Math.max(1, spread()), size: latest.size ?? item.size };
        apply({ size: clamp(pinch.size * (spread() / pinch.dist), STICKER_MIN, STICKER_MAX) });
        return;
      }
      if (pinch) return;
      if (mode === "move") {
        apply({
          x: clamp(item.x + (ev.clientX - startX) / rect.width, 0, 1),
          y: clamp(item.y + (ev.clientY - startY) / rect.height, 0, 1),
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
      setLive(null);
      if (changed) onChange(item, { ...item, ...latest }, "gesture");
    };

    gesture.current = {
      id: item.id,
      addPointer: (id, x, y) => {
        pointers.set(id, { x, y });
        if (pointers.size === 2) pinch = { dist: Math.max(1, spread()), size: latest.size ?? item.size };
      },
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  return (
    // "nb-sticker-canvas": as formas (seta, círculo...) e a polaroide procuram este elemento para se posicionar.
    <div ref={layer} className="nb-sticker-canvas pdf-stickers" aria-hidden={stickers.length === 0}>
      {stickers.map((base) => {
        const item = live && live.id === base.id ? { ...base, ...live.patch } : base;
        const px = item.size * width;
        const editable = editing && !item.ro;
        const selected = editable && selectedId === item.id;
        return (
          <div
            key={item.id}
            data-nopan={editable ? "" : undefined}
            className={"nb-placed-sticker nb-free" + (editable ? " is-editing" : "") + (selected ? " is-selected" : "")}
            style={{
              left: item.x * 100 + "%",
              top: item.y * 100 + "%",
              width: px,
              height: px,
              fontSize: px * 0.72,
              transform: "translate(-50%,-50%) rotate(" + item.rotate + "deg)",
            }}
            onPointerDown={(event) => begin(event, item, "move")}
          >
            {item.value.startsWith("polaroid:") ? (
              <Polaroid
                value={item.value}
                selected={selected}
                onChange={(value) => onChange(base, { ...base, value }, "edit")}
              />
            ) : item.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.value} alt="" draggable={false} style={item.value.startsWith("data:image/svg") ? { filter: OUTLINE } : undefined} />
            ) : (
              <span>{item.value}</span>
            )}
            {selected && (
              <>
                <button type="button" className="nb-sticker-handle nb-sticker-resize" aria-label="Redimensionar adesivo" onPointerDown={(event) => begin(event, item, "resize")}><Move size={13} /></button>
                <button type="button" className="nb-sticker-handle nb-sticker-rotate" aria-label="Girar adesivo" onPointerDown={(event) => begin(event, item, "rotate")}><RotateCw size={13} /></button>
                <button type="button" className="nb-sticker-handle" style={{ left: -14, bottom: -14 }} aria-label="Duplicar adesivo" onPointerDown={(event) => event.stopPropagation()} onClick={() => onDuplicate(item.id)}><Copy size={13} /></button>
                <button type="button" className="nb-sticker-handle nb-sticker-delete" aria-label="Remover adesivo" onPointerDown={(event) => event.stopPropagation()} onClick={() => onDelete(item.id)}><X size={13} /></button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
