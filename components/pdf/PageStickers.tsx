"use client";

// Tudo o que os adesivos precisam em UMA página do PDF: o botão, a biblioteca e a camada para mexer neles.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { StickerDrawer, useStickerLibrary, useStickerPack, type StickerRef } from "../StickerLibrary";
import PdfStickers from "./PdfStickers";
import type { PageProps } from "./PdfPageView";
import { opAddSticker, opPatchSticker, opRemoveSticker, uid, type Op, type PdfSticker } from "./types";

type Props = Pick<PageProps, "n" | "width" | "ann" | "tool" | "editable" | "onApply" | "onRecord">;

// Só existe enquanto está aberta, para haver uma única biblioteca por vez.
function Drawer({ onAdd, onClose }: { onAdd: (kind: "emoji" | "image", value: string) => void; onClose: () => void }) {
  const lib = useStickerLibrary(useStickerPack());
  return (
    <StickerDrawer
      lib={lib}
      onClose={onClose}
      onAdd={(kind: "emoji" | "image", value: string, ref?: StickerRef) => {
        if (ref) lib.noteRecent(ref);
        onAdd(kind, value);
      }}
    />
  );
}

export default function PageStickers({ n, width, ann, tool, editable, onApply, onRecord }: Props) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [spot, setSpot] = useState(0.4); // altura onde o próximo adesivo entra (a parte da página que está na tela)
  const stickers = ann.stickers ?? [];

  function stop() {
    setEditing(false);
    setOpen(false);
    setSelected(null);
  }

  // Pegou outra ferramenta: sai do modo adesivo.
  useEffect(() => {
    if (tool !== "hand") stop();
  }, [tool]);

  function commit(op: Op) {
    onApply(n, op.redo(ann));
    onRecord(op);
  }

  function add(kind: "emoji" | "image", value: string) {
    const sticker: PdfSticker = {
      id: uid(),
      kind,
      value,
      x: 0.5,
      y: spot,
      size: value.startsWith("polaroid:") ? 0.3 : 0.16,
      rotate: 0,
    };
    commit(opAddSticker(n, sticker));
    setSelected(sticker.id);
  }

  return (
    <>
      <PdfStickers
        stickers={stickers}
        width={width}
        editing={editing}
        selectedId={selected}
        onSelect={setSelected}
        onChange={(from, to) => commit(opPatchSticker(n, from, to))}
        onDuplicate={(id) => {
          const src = stickers.find((s) => s.id === id);
          if (!src) return;
          const copy = { ...src, id: uid(), x: Math.min(1, src.x + 0.05), y: Math.min(1, src.y + 0.05) };
          commit(opAddSticker(n, copy));
          setSelected(copy.id);
        }}
        onDelete={(id) => {
          const src = stickers.find((s) => s.id === id);
          if (src) commit(opRemoveSticker(n, src));
          setSelected(null);
        }}
      />

      {editable && tool === "hand" && (
        <div data-nopan="" onPointerDown={(e) => e.stopPropagation()} style={{ position: "absolute", right: 8, bottom: 8, zIndex: 25, display: "flex", gap: 6 }}>
          <button
            type="button"
            className={editing ? "pdfnb-btn on" : "pdfnb-btn"}
            onClick={(e) => {
              const r = e.currentTarget.closest("[data-pdfpage]")?.getBoundingClientRect();
              if (r && r.height) setSpot(Math.min(0.95, Math.max(0.05, (window.innerHeight * 0.25 - r.top) / r.height)));
              setEditing(true);
              setOpen(true);
            }}
          >
            🏷 Adesivos
          </button>
          {editing && (
            <button type="button" className="pdfnb-btn" onClick={stop}>Pronto</button>
          )}
        </div>
      )}

      {open &&
        createPortal(
          <div data-nopan="" onPointerDown={(e) => e.stopPropagation()} style={{ position: "fixed", left: 0, right: 0, bottom: 0, maxHeight: "55vh", overflowY: "auto", zIndex: 1000, background: "#fffefa", boxShadow: "0 -6px 24px rgba(0,0,0,.18)" }}>
            <Drawer onAdd={add} onClose={() => setOpen(false)} />
          </div>,
          document.body
        )}
    </>
  );
}
