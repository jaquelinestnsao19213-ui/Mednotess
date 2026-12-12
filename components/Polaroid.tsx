"use client";

import { useRef, useState, type PointerEvent } from "react";
import { uploadFile } from "@/lib/upload";
import Shape, { type ShapeData } from "./Shape";

type Data = { src?: string; x?: number; y?: number; zoom?: number; caption?: string };
type Props = { value: string; selected: boolean; onChange: (value: string) => void; onSelect?: () => void; onDelete?: () => void; onDone?: () => void; onDuplicate?: () => void };

function read(value: string): Data & ShapeData {
  try { return JSON.parse(value.slice("polaroid:".length)) as Data & ShapeData; } catch { return {}; }
}
const limit = (n: number) => Math.max(0, Math.min(100, n));
const stop = (e: PointerEvent) => e.stopPropagation();

export default function Polaroid(props: Props) {
  const data = read(props.value);
  if (data.shape) return <Shape data={data} selected={props.selected} onChange={(next) => props.onChange("polaroid:" + JSON.stringify(next))} onSelect={props.onSelect} onDelete={props.onDelete} onDone={props.onDone} onDuplicate={props.onDuplicate} />;
  return <Photo {...props} />;
}

function Photo({ value, selected, onChange }: Props) {
  const data: Data = read(value);
  const { src, x = 50, y = 50, zoom = 1, caption = "" } = data;
  const [status, setStatus] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const latest = useRef(data);
  latest.current = data;
  const save = (patch: Data) => onChange("polaroid:" + JSON.stringify({ ...latest.current, ...patch }));

  async function pick(file?: File) {
    if (!file) return;
    setStatus("Enviando…");
    try {
      save({ src: await uploadFile(file), x: 50, y: 50, zoom: 1 });
      setStatus("");
    } catch { setStatus("Falhou, tente de novo"); }
  }

  const fill = { position: "absolute", inset: 0, width: "100%", height: "100%" } as const;
  const chip = { background: "#fff", border: "1px solid #e4d5d8", borderRadius: 99, padding: "4px 10px", fontSize: 12, whiteSpace: "nowrap" } as const;

  return (
    <div style={{ position: "relative", height: "100%", aspectRatio: "0.82", margin: "0 auto", background: "#fff", padding: "4%", boxShadow: "0 3px 10px rgba(0,0,0,.18)", fontSize: "0.1em", display: "flex", flexDirection: "column" }}>
      <i style={{ position: "absolute", top: "-4%", left: "30%", width: "40%", height: "9%", zIndex: 2, background: "repeating-linear-gradient(90deg,#f2b8c6cc 0 4px,#f8d5ddcc 4px 8px)", pointerEvents: "none" }} />
      <div
        style={{ position: "relative", flex: 1, overflow: "hidden", background: "#f3eeee", touchAction: adjusting && selected ? "none" : undefined }}
        onPointerDown={(e) => {
          if (!selected || !adjusting) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!last.current) return;
          const box = e.currentTarget.getBoundingClientRect();
          save({ x: limit(x - ((e.clientX - last.current.x) / box.width) * 100), y: limit(y - ((e.clientY - last.current.y) / box.height) * 100) });
          last.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { last.current = null; }}
        onPointerCancel={() => { last.current = null; }}
      >
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={caption} draggable={false} style={{ ...fill, objectFit: "cover", objectPosition: x + "% " + y + "%", transform: "scale(" + zoom + ")", transformOrigin: x + "% " + y + "%", pointerEvents: "none" }} />
        )}
        {(!src || status) && (
          <label onPointerDown={stop} style={{ ...fill, display: "grid", placeItems: "center", textAlign: "center", color: "#a98a91", cursor: "pointer" }}>
            {status || "+ Sua foto"}
            <input type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
        )}
      </div>
      <input value={caption} onChange={(e) => save({ caption: e.target.value })} onPointerDown={selected ? stop : undefined} readOnly={!selected} maxLength={32} placeholder={selected ? "legenda" : ""} aria-label="Legenda da polaroide" style={{ width: "100%", border: 0, background: "transparent", textAlign: "center", font: "inherit", fontFamily: "cursive", padding: "5% 0 3%", color: "#333" }} />
      {selected && src && (
        <div onPointerDown={stop} style={{ position: "absolute", top: "100%", left: "50%", transform: "translate(-50%, 22px)", display: "flex", gap: 6, alignItems: "center", zIndex: 3 }}>
          <button type="button" style={chip} aria-pressed={adjusting} onClick={() => setAdjusting(!adjusting)}>{adjusting ? "Pronto" : "Ajustar foto"}</button>
          {adjusting && <input type="range" min={1} max={3} step={0.05} value={zoom} aria-label="Zoom" onChange={(e) => save({ zoom: Number(e.target.value) })} style={{ width: 90 }} />}
          <label style={chip}>
            Trocar
            <input type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
        </div>
      )}
    </div>
  );
}
