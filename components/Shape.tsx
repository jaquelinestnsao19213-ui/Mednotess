"use client";

import { useCallback, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";

type Point = [number, number];
export type ShapeData = { shape?: "circle" | "square" | "arrow"; fill?: string; line?: string; width?: number; dash?: boolean; opacity?: number; arrowHead?: boolean; headSize?: number; points?: Point[]; widthRatio?: number; heightRatio?: number };

const COLORS = ["#c45c84", "#f2a9bd", "#f6d36b", "#8d9c5a", "#8fa8c8", "#a999c9", "#3b2b30", "#ffffff", "none"];

// suaviza o traço do dedo
const toPath = (p: Point[]) =>
  p.length < 2 ? "" : "M" + p[0] + p.slice(1, -1).map((a, i) => " Q" + a + " " + [(a[0] + p[i + 2][0]) / 2, (a[1] + p[i + 2][1]) / 2]).join("") + " L" + p[p.length - 1];

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export default function Shape({ data, selected, onChange }: { data: ShapeData; selected: boolean; onChange: (data: ShapeData) => void }) {
  const arrow = data.shape === "arrow";
  const { fill = "#f2a9bd", line = "#c45c84", width = 2, dash = arrow, opacity = 1 } = data;
  const arrowHead = data.arrowHead ?? true;
  const widthRatio = Math.max(0.45, Math.min(2.4, data.widthRatio ?? 1));
  const heightRatio = Math.max(0.45, Math.min(2.4, data.heightRatio ?? 1));
  const headScale = Math.max(0.5, Math.min(2.5, data.headSize ?? 1));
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
  const w = width / 4; // espessura do traço (em % da largura da página)
  const length = points.reduce((sum, p, i) => (i ? sum + dist(p, points[i - 1]) : 0), 0);
  // A ponta cresce junto com a espessura (traço fino = ponta pequena) e nunca passa de 40% do comprimento da linha.
  const head = Math.min((0.5 + w * 2.2) * headScale, Math.max(0.8, length * 0.4));
  // Direção da ponta: olha para um trecho atrás do fim (proporcional à ponta), assim um tremidinha no fim do traço não entorta a seta.
  let back: Point | undefined;
  if (end) {
    const reach = Math.max(2.5, head * 2);
    let run = 0;
    for (let i = points.length - 1; i > 0; i--) {
      run += dist(points[i], points[i - 1]);
      back = points[i - 1];
      if (run >= reach) break;
    }
  }
  const angle = end && back ? (Math.atan2(end[1] - back[1], end[0] - back[0]) * 180) / Math.PI : 0;
  // Pontilhado acompanha a espessura: bolinhas sempre separadas, mesmo com traço grosso.
  const dots = "0.02 " + Math.max(1.2, w * 2.6);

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
  const slider = (label: string, value: number, min: number, max: number, step: number, key: "width" | "opacity" | "headSize" | "widthRatio" | "heightRatio") => (
    <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <span style={{ width: 70 }}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => save({ [key]: Number(e.target.value) })} style={{ flex: 1 }} />
    </label>
  );

  return (
    <>
      {!arrow && (
        <svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="none" style={{ opacity, overflow: "visible", transform: data.shape === "square" ? `scale(${widthRatio}, ${heightRatio})` : undefined, transformOrigin: "center" }}>
          {data.shape === "circle" && <circle cx="50" cy="50" r="46" fill={fill} stroke={line} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash ? "0.1 " + width * 2 : undefined} />}
          {data.shape === "square" && <rect x="4" y="4" width="92" height="92" rx="6" fill={fill} stroke={line} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash ? "0.1 " + width * 2 : undefined} />}
        </svg>
      )}
      {arrow && <span ref={anchor} aria-hidden="true" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", pointerEvents: "none" }} /> }
      {arrow && canvas && end && createPortal(
        <svg viewBox="0 0 100 1" preserveAspectRatio="xMinYMin meet" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none", opacity, zIndex: 5 }}>
          <g fill="none" stroke={line} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
            {selected && !drawing && <path d={toPath(points)} stroke="#6f8a6c" strokeOpacity={0.28} strokeWidth={w + 1.4} />}
            <path d={toPath(points)} strokeDasharray={dash ? dots : undefined} style={{ pointerEvents: "stroke" }} />
            {arrowHead && end && back && <path d={"M" + -head + " " + -head * 0.62 + " L0 0 L" + -head + " " + head * 0.62} transform={"translate(" + end + ") rotate(" + angle + ")"} /> }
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
              {data.shape === "square" && <>
                {slider("Largura", widthRatio, 0.45, 2.4, 0.05, "widthRatio")}
                {slider("Altura", heightRatio, 0.45, 2.4, 0.05, "heightRatio")}
              </>}
              {swatches(arrow ? "Cor" : "Borda", line, "line")}
              {slider("Espessura", width, arrow ? 1 : 0, 14, 1, "width")}
              {slider("Opacidade", opacity, 0.1, 1, 0.05, "opacity")}
              <label><input type="checkbox" checked={dash} onChange={(e) => save({ dash: e.target.checked })} /> {arrow ? "Pontilhado" : "Tracejado"}</label>
              {arrow && <label><input type="checkbox" checked={arrowHead} onChange={(e) => save({ arrowHead: e.target.checked })} /> Ponta da seta</label>}
              {arrow && arrowHead && slider("Ponta", headScale, 0.5, 2.5, 0.1, "headSize")}
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
