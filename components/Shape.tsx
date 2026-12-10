"use client";

import { createPortal } from "react-dom";

export type ShapeData = { shape?: "circle" | "square" | "arrow"; fill?: string; line?: string; width?: number; dash?: boolean; opacity?: number; curve?: number };

const COLORS = ["#c45c84", "#f2a9bd", "#f6d36b", "#8d9c5a", "#8fa8c8", "#a999c9", "#3b2b30", "#ffffff", "none"];

export default function Shape({ data, selected, onChange }: { data: ShapeData; selected: boolean; onChange: (data: ShapeData) => void }) {
  const arrow = data.shape === "arrow";
  const { fill = "#f2a9bd", line = "#c45c84", width = arrow ? 6 : 2, dash = arrow, opacity = 1, curve = 20 } = data;
  const save = (patch: ShapeData) => onChange({ ...data, ...patch });
  const stroke = { stroke: line, strokeWidth: width, strokeLinecap: "round" as const, strokeDasharray: dash ? "0.1 " + width * 2 : undefined };

  const swatches = (label: string, current: string, key: "fill" | "line") => (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <span style={{ width: 52 }}>{label}</span>
      {COLORS.map((c) => (
        <button type="button" key={c} aria-label={label + " " + c} aria-pressed={current === c} onClick={() => save({ [key]: c })}
          style={{ width: 22, height: 22, padding: 0, borderRadius: "50%", background: c === "none" ? "#fff" : c, border: current === c ? "3px solid #6f8a6c" : "1px solid #ccc" }}>
          {c === "none" ? "×" : ""}
        </button>
      ))}
    </div>
  );
  const slider = (label: string, value: number, min: number, max: number, step: number, key: "width" | "opacity" | "curve") => (
    <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <span style={{ width: 70 }}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => save({ [key]: Number(e.target.value) })} style={{ flex: 1 }} />
    </label>
  );

  return (
    <>
      <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ opacity, overflow: "visible" }}>
        {data.shape === "circle" && <circle cx="50" cy="50" r="46" fill={fill} {...stroke} />}
        {data.shape === "square" && <rect x="4" y="4" width="92" height="92" rx="6" fill={fill} {...stroke} />}
        {arrow && (
          <>
            <path d={"M6 50 Q50 " + (50 - curve) + " 84 50"} fill="none" {...stroke} />
            <path d="M-8 -9 L8 0 L-8 9" transform={"translate(88 50) rotate(" + (Math.atan2(curve, 34) * 180) / Math.PI + ")"} fill="none" stroke={line} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>
      {selected && createPortal(
        <div onPointerDown={(e) => e.stopPropagation()} style={{ position: "fixed", left: 8, right: 8, bottom: 70, margin: "0 auto", maxWidth: 380, zIndex: 1000, display: "grid", gap: 8, padding: 12, borderRadius: 16, background: "#fff", boxShadow: "0 6px 24px rgba(0,0,0,.2)", fontSize: 12 }}>
          {!arrow && swatches("Cor", fill, "fill")}
          {swatches(arrow ? "Cor" : "Borda", line, "line")}
          {slider("Espessura", width, 0, 14, 1, "width")}
          {slider("Opacidade", opacity, 0.1, 1, 0.05, "opacity")}
          {arrow && slider("Curva", curve, -50, 50, 1, "curve")}
          <label><input type="checkbox" checked={dash} onChange={(e) => save({ dash: e.target.checked })} /> Tracejado</label>
        </div>,
        document.body,
      )}
    </>
  );
}
