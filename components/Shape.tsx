"use client";

import { useCallback, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";

type Point = [number, number];
export type ShapeData = { shape?: "circle" | "square" | "arrow"; fill?: string; line?: string; width?: number; dash?: boolean; opacity?: number; arrowHead?: boolean; points?: Point[] };

const COLORS = ["#c45c84", "#f2a9bd", "#f6d36b", "#8d9c5a", "#8fa8c8", "#a999c9", "#3b2b30", "#ffffff", "none"];

// suaviza o traço do dedo
const toPath = (p: Point[]) =>
  p.length < 2 ? "" : "M" + p[0] + p.slice(1, -1).map((a, i) => " Q" + a + " " + [(a[0] + p[i + 2][0]) / 2, (a[1] + p[i + 2][1]) / 2]).join("") + " L" + p[p.length - 1];

export default function Shape({ data, selected, onChange }: { data: ShapeData; selected: boolean; onChange: (data: ShapeData) => void }) {
  const arrow = data.shape === "arrow";
  const { fill = "#f2a9bd", line = "#c45c84", width = 2, dash = arrow, opacity = 1 } = data;
  const arrowHead = data.arrowHead ?? true;
  const save = (patch: ShapeData) => onChange({ ...data, ...patch });
  const [canvas, setCanvas] = useState<Element | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [trace, setTrace] = useState<Point[]>([]);
  const anchor = useCallback((el: HTMLElement | null) => { if (el) setCanvas(el.closest(".nb-sticker-canvas")); }, []);

  // coordenadas em % da largura da página, para o desenho acompanhar o tamanho da tela
  function at(e: PointerEvent): Point {
    const box = canvas!.getBoundingClientRect();
    const n = (v: number) => Math.round((v / box.width) * 1000) / 10;
    return [n(e.clientX - box.left), n(e.clientY - box.top)];
  }
  function finish() {
    if (trace.length > 2) { save({ points: trace }); setDrawing(false); }
    setTrace([]);
  }

  const points = drawing ? trace : data.points ?? [];
  const end = points[points.length - 1];
  const back = end && ([...points].reverse().find((p) => Math.hypot(end[0] - p[0], end[1] - p[1]) > 4) ?? points[0]);
  const angle = end && back ? (Math.atan2(end[1] - back[1], end[0] - back[0]) * 180) / Math.PI : 0;
  const head = 1.5 + (width / 4) * 1.3;
  const w = width / 4;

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
  const slider = (label: string, value: number, min: number, max: number, step: number, key: "width" | "opacity") => (
    <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <span style={{ width: 70 }}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => save({ [key]: Number(e.target.value) })} style={{ flex: 1 }} />
    </label>
  );

  return (
    <>
      {!arrow && (
        <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ opacity, overflow: "visible" }}>
          {data.shape === "circle" && <circle cx="50" cy="50" r="46" fill={fill} stroke={line} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash ? "0.1 " + width * 2 : undefined} />}
          {data.shape === "square" && <rect x="4" y="4" width="92" height="92" rx="6" fill={fill} stroke={line} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash ? "0.1 " + width * 2 : undefined} />}
        </svg>
      )}
      {arrow && <span ref={anchor} aria-hidden="true" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", pointerEvents: "none" }} /> }
      {arrow && canvas && end && createPortal(
        <svg viewBox="0 0 100 1" preserveAspectRatio="xMinYMin meet" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none", opacity, zIndex: 5 }}>
          <g fill="none" stroke={line} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
            <path d={toPath(points)} strokeDasharray={dash ? "0.18 1.05" : undefined} style={{ pointerEvents: "stroke" }} />
            {arrowHead && end && back && <path d={"M" + -head + " " + -head + " L0 0 L" + -head + " " + head} transform={"translate(" + end + ") rotate(" + angle + ")"} /> }
          </g>
        </svg>,
        canvas,
      )}
      {selected && createPortal(
        <div onPointerDown={(e) => e.stopPropagation()}>
          {drawing ? (
            <div
              style={{ position: "fixed", inset: 0, zIndex: 1001, touchAction: "none", cursor: "crosshair" }}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setTrace([at(e)]); }}
              onPointerMove={(e) => {
                if (!trace.length) return;
                const p = at(e);
                const last = trace[trace.length - 1];
                if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 1.2) setTrace([...trace, p]);
              }}
              onPointerUp={finish}
              onPointerCancel={() => setTrace([])}
            >
              <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => { setDrawing(false); setTrace([]); }} style={{ position: "absolute", bottom: 70, left: "50%", transform: "translateX(-50%)", padding: "10px 16px", borderRadius: 99, border: 0, background: "#3b2b30", color: "#fff", whiteSpace: "nowrap" }}>
                Desenhe a linha · Cancelar
              </button>
            </div>
          ) : (
            <div style={{ position: "fixed", left: 8, right: 8, bottom: 70, margin: "0 auto", maxWidth: 380, zIndex: 1000, display: "grid", gap: 8, padding: 12, borderRadius: 16, background: "#fff", boxShadow: "0 6px 24px rgba(0,0,0,.2)", fontSize: 12 }}>
              {arrow && canvas && (
                <button type="button" onClick={() => setDrawing(true)} style={{ padding: 9, borderRadius: 99, border: 0, background: "#c45c84", color: "#fff" }}>
                  {data.points?.length ? "Traçar novamente" : "Desenhar linha pontilhada"}
                </button>
              )}
              {!arrow && swatches("Cor", fill, "fill")}
              {swatches(arrow ? "Cor" : "Borda", line, "line")}
              {slider("Espessura", width, arrow ? 1 : 0, 14, 1, "width")}
              {slider("Opacidade", opacity, 0.1, 1, 0.05, "opacity")}
              <label><input type="checkbox" checked={dash} onChange={(e) => save({ dash: e.target.checked })} /> Tracejado</label>\n              {arrow && <label><input type="checkbox" checked={arrowHead} onChange={(e) => save({ arrowHead: e.target.checked })} /> Ponta da seta</label>}
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
