"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Minus, Pencil, Trash2 } from "lucide-react";

type Point = [number, number];
// "square" é o nome antigo do retângulo (formas já salvas continuam funcionando).
export type ShapeKey = "circle" | "square" | "rect" | "triangle" | "diamond" | "star" | "arrow";
export type ShapeData = { shape?: ShapeKey; fill?: string; line?: string; width?: number; dash?: boolean; opacity?: number; arrowHead?: boolean; headSize?: number; points?: Point[]; widthRatio?: number; heightRatio?: number };
type Panel = "color" | "width" | "more" | "shape" | null;

// Formas disponíveis no menu "Formas". "ratio" = altura / largura da forma recém-criada.
export const SHAPE_CHOICES: { key: string; shape: Exclude<ShapeKey, "square" | "arrow">; label: string; ratio: number }[] = [
  { key: "square", shape: "rect", label: "Quadrado", ratio: 1 },
  { key: "rectangle", shape: "rect", label: "Retângulo", ratio: 0.6 },
  { key: "circle", shape: "circle", label: "Círculo", ratio: 1 },
  { key: "ellipse", shape: "circle", label: "Elipse", ratio: 0.65 },
  { key: "triangle", shape: "triangle", label: "Triângulo", ratio: 0.9 },
  { key: "diamond", shape: "diamond", label: "Losango", ratio: 1 },
  { key: "star", shape: "star", label: "Estrela", ratio: 1 },
];

// Ícone de linha fina, no mesmo traço do resto da interface.
export function ShapeIcon({ kind, size = 24 }: { kind: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {kind === "square" && <rect x="4" y="4" width="16" height="16" rx="3" />}
      {kind === "rectangle" && <rect x="2.5" y="6.5" width="19" height="11" rx="2.5" />}
      {kind === "circle" && <circle cx="12" cy="12" r="8.5" />}
      {kind === "ellipse" && <ellipse cx="12" cy="12" rx="9.5" ry="6.5" />}
      {kind === "triangle" && <path d="M12 4 L21 19.5 H3 Z" />}
      {kind === "diamond" && <path d="M12 2.8 L21.2 12 L12 21.2 L2.8 12 Z" />}
      {kind === "star" && <path d="M12 1.5 L14.8 9 L22.7 9.2 L16.5 14.1 L18.7 21.8 L12 17.4 L5.3 21.8 L7.5 14.1 L1.3 9.2 L9.2 9 Z" />}
    </svg>
  );
}

// suaviza o traço do dedo
const toPath = (p: Point[]) =>
  p.length < 2 ? "" : "M" + p[0] + p.slice(1, -1).map((a, i) => " Q" + a + " " + [(a[0] + p[i + 2][0]) / 2, (a[1] + p[i + 2][1]) / 2]).join("") + " L" + p[p.length - 1];

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const COLORS = ["#c45c84", "#f2a9bd", "#f6d36b", "#8d9c5a", "#8fa8c8", "#a999c9", "#3b2b30", "#ffffff", "none"];

const barButton = (active = false): CSSProperties => ({
  width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: 0, borderRadius: 999,
  background: active ? "#f6e7ec" : "transparent", color: "#3b2b30", cursor: "pointer",
});
const popover: CSSProperties = {
  position: "absolute", left: "50%", bottom: "calc(100% + 8px)", transform: "translateX(-50%)", width: "min(92vw, 320px)",
  display: "grid", gap: 10, padding: 12, borderRadius: 16, background: "#fff", boxShadow: "0 6px 24px rgba(0,0,0,.18)", fontSize: 12, color: "#3b2b30",
};

// Pontos (em um quadrado 100x100) das formas que não são retângulo nem elipse.
const POLYGONS: Record<string, string> = {
  triangle: "50,3 98,97 2,97",
  diamond: "50,1 99,50 50,99 1,50",
  star: "50,4 61.8,36.8 96.6,37.9 69,59.2 78.8,92.6 50,73 21.2,92.6 31,59.2 3.4,37.9 38.2,36.8",
};

export default function Shape({ data, selected, onChange, onSelect, onDelete, onDone, onDuplicate }: {
  data: ShapeData;
  selected: boolean;
  onChange: (data: ShapeData) => void;
  onSelect?: () => void;
  onDelete?: () => void;
  onDone?: () => void;
  onDuplicate?: () => void;
}) {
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
  const [panel, setPanel] = useState<Panel>(null);
  const [shift, setShift] = useState<Point | null>(null);
  const dragRef = useRef<{ start: Point; moved: boolean; last: Point | null } | null>(null);
  const autoStarted = useRef(false);
  const anchor = useCallback((el: HTMLElement | null) => { if (el) setCanvas(el.closest(".nb-sticker-canvas")); }, []);

  // Fechou a seleção: fecha também o painel aberto da barra.
  useEffect(() => { if (!selected) setPanel(null); }, [selected]);

  // Linha nova (ainda sem traço): já abre o desenho, sem precisar tocar em outro botão.
  useEffect(() => {
    if (arrow && selected && canvas && !data.points?.length && !autoStarted.current) {
      autoStarted.current = true;
      setDrawing(true);
    }
  }, [arrow, selected, canvas, data.points]);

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
  function cancelDrawing() {
    setDrawing(false);
    setTrace([]);
    // Cancelou uma linha que nunca chegou a existir: tira o adesivo vazio da página.
    if (!data.points?.length) onDelete?.();
  }

  // Mover a linha inteira: arraste a linha já selecionada.
  function clampShift(dx: number, dy: number): Point {
    const pts = data.points ?? [];
    if (!pts.length) return [0, 0];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const loX = Math.min(0, -Math.min(...xs));
    const hiX = Math.max(0, 100 - Math.max(...xs));
    const loY = Math.min(0, -Math.min(...ys));
    return [Math.min(hiX, Math.max(loX, dx)), Math.max(loY, dy)];
  }
  function lineDown(e: PointerEvent<SVGPathElement>) {
    e.stopPropagation();
    if (drawing) return;
    // Primeiro toque só seleciona; com a linha selecionada, arrastar move.
    if (!selected) { onSelect?.(); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { start: at(e), moved: false, last: null };
  }
  function lineMove(e: PointerEvent<SVGPathElement>) {
    const d = dragRef.current;
    if (!d) return;
    const p = at(e);
    const next = clampShift(p[0] - d.start[0], p[1] - d.start[1]);
    if (!d.moved && Math.hypot(next[0], next[1]) < 0.8) return;
    d.moved = true;
    d.last = next;
    setShift(next);
  }
  function lineUp() {
    const d = dragRef.current;
    dragRef.current = null;
    if (d?.moved && d.last) {
      const [dx, dy] = d.last;
      save({ points: (data.points ?? []).map(([x, y]) => [Math.round((x + dx) * 10) / 10, Math.round((y + dy) * 10) / 10] as Point) });
    }
    setShift(null);
  }
  function lineCancel() {
    dragRef.current = null;
    setShift(null);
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
  // Área de toque da linha: bem mais larga que o traço, para não precisar acertar o pontilhado.
  const hit = Math.max(w + 1.6, 3.4);

  // ----- Formas sólidas (retângulo, círculo, triângulo, losango, estrela) -----
  // O tamanho da caixa é controlado pela página (alças nos cantos e laterais); aqui só desenhamos dentro dela,
  // com traço de espessura constante em pixels, para a borda não "esticar" quando vira retângulo.
  const sw = width * 1.2;
  const shapeProps = {
    fill,
    stroke: line,
    strokeWidth: sw,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
    strokeDasharray: dash ? "0.1 " + Math.max(2, sw * 2) : undefined,
    vectorEffect: "non-scaling-stroke" as const,
    // Forma sem preenchimento só responde ao toque na borda; assim ela não bloqueia o texto que está dentro dela.
    pointerEvents: fill === "none" ? "visibleStroke" : "visiblePainted",
  };
  const legacyScale = data.shape === "square" && (widthRatio !== 1 || heightRatio !== 1);
  const kindNow = data.shape === "square" ? "rect" : data.shape;

  const swatches = (label: string, current: string, key: "fill" | "line") => {
    const validHex = /^#[0-9a-fA-F]{6}$/.test(current) ? current : "#c45c84";
    return (
      <div style={{ display: "grid", gap: 8 }}>
        <span style={{ fontWeight: 600 }}>{label}</span>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {COLORS.map((c) => (
            <button type="button" key={c} aria-label={label + " " + c} aria-pressed={current === c} onClick={() => save({ [key]: c })}
              style={{ width: 24, height: 24, padding: 0, borderRadius: "50%", background: c === "none" ? "#fff" : c, border: current === c ? "3px solid #6f8a6c" : "1px solid #ccc", lineHeight: 1 }}>
              {c === "none" ? "×" : ""}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label title="Escolher qualquer cor" style={{ width: 38, height: 38, flex: "0 0 38px", borderRadius: 10, overflow: "hidden", border: "1px solid #ddd", background: validHex, cursor: "pointer", position: "relative" }}>
            <input aria-label={"Seletor completo de " + label} type="color" value={validHex}
              onChange={(e) => save({ [key]: e.target.value })} style={{ position: "absolute", inset: -8, width: 54, height: 54, opacity: 0, cursor: "pointer" }} />
          </label>
          <input aria-label={"Código hexadecimal de " + label} type="text" inputMode="text" spellCheck={false}
            value={current === "none" ? "none" : current}
            onChange={(e) => {
              const value = e.target.value.trim();
              if (value.toLowerCase() === "none") save({ [key]: "none" });
              else if (/^#?[0-9a-fA-F]{6}$/.test(value)) save({ [key]: value.startsWith("#") ? value : "#" + value });
            }}
            onBlur={(e) => {
              const value = e.currentTarget.value.trim();
              if (!/^#?[0-9a-fA-F]{6}$/.test(value) && value.toLowerCase() !== "none") e.currentTarget.value = current;
            }}
            placeholder="#RRGGBB" style={{ minWidth: 0, flex: 1, height: 36, boxSizing: "border-box", border: "1px solid #e4d5d8", borderRadius: 9, padding: "0 10px", color: "#3b2b30", font: "12px ui-monospace, monospace" }} />
          <span aria-label="Prévia da cor" title={current} style={{ width: 30, height: 30, flex: "0 0 30px", borderRadius: "50%", background: current === "none" ? "repeating-conic-gradient(#ddd 0% 25%, white 0% 50%) 50% / 10px 10px" : current, border: "1px solid #ccc" }} />
        </div>
        <span style={{ color: "#887b7e", fontSize: 11 }}>Escolha no espectro ou digite o código hexadecimal.</span>
      </div>
    );
  };
  const slider = (label: string, value: number, min: number, max: number, step: number, key: "width" | "opacity" | "headSize") => (
    <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <span style={{ width: 70 }}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => save({ [key]: Number(e.target.value) })} style={{ flex: 1 }} />
    </label>
  );
  const toggle = (next: Exclude<Panel, null>) => setPanel((cur) => (cur === next ? null : next));
  const dotColor = arrow ? line : fill;

  return (
    <>
      {!arrow && data.shape && (
        <svg
          width="100%"
          height="100%"
          style={{ display: "block", opacity, overflow: "visible", touchAction: selected ? "none" : undefined, transform: legacyScale ? `scale(${widthRatio}, ${heightRatio})` : undefined, transformOrigin: "center" }}
        >
          {data.shape === "circle" && <ellipse cx="50%" cy="50%" rx="50%" ry="50%" {...shapeProps} />}
          {(data.shape === "square" || data.shape === "rect") && <rect x="0" y="0" width="100%" height="100%" rx="8" {...shapeProps} />}
          {POLYGONS[data.shape] && (
            <svg x="0" y="0" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
              <polygon points={POLYGONS[data.shape]} {...shapeProps} />
            </svg>
          )}
        </svg>
      )}
      {arrow && <span ref={anchor} aria-hidden="true" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", pointerEvents: "none" }} /> }
      {arrow && canvas && end && createPortal(
        <svg viewBox="0 0 100 1" preserveAspectRatio="xMinYMin meet" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none", opacity, zIndex: 5 }}>
          <g transform={shift ? `translate(${shift[0]} ${shift[1]})` : undefined}>
            <g fill="none" stroke={line} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
              {selected && !drawing && <path d={toPath(points)} stroke="#6f8a6c" strokeOpacity={0.28} strokeWidth={w + 1.4} />}
              <path d={toPath(points)} strokeDasharray={dash ? dots : undefined} />
              {arrowHead && end && back && <path d={"M" + -head + " " + -head * 0.62 + " L0 0 L" + -head + " " + head * 0.62} transform={"translate(" + end + ") rotate(" + angle + ")"} /> }
            </g>
            {/* Tocar na linha seleciona; com ela selecionada, arrastar move. */}
            {!drawing && (
              <path
                d={toPath(points)}
                fill="none"
                stroke="transparent"
                strokeWidth={hit}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ pointerEvents: "stroke", cursor: selected ? "move" : "pointer", touchAction: selected ? "none" : undefined }}
                onPointerDown={lineDown}
                onPointerMove={lineMove}
                onPointerUp={lineUp}
                onPointerCancel={lineCancel}
              />
            )}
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
              <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={cancelDrawing} style={{ position: "absolute", bottom: 70, left: "50%", transform: "translateX(-50%)", padding: "10px 16px", borderRadius: 99, border: 0, background: "#3b2b30", color: "#fff", whiteSpace: "nowrap" }}>
                Desenhe a linha com o dedo · Cancelar
              </button>
            </div>
          ) : (
            <div
              role="toolbar"
              aria-label="Ajustes da forma"
              style={{ position: "fixed", left: "50%", bottom: "calc(76px + env(safe-area-inset-bottom, 0px))", transform: "translateX(-50%)", zIndex: 1000, display: "flex", alignItems: "center", gap: 2, padding: 4, borderRadius: 999, background: "#fff", boxShadow: "0 6px 24px rgba(0,0,0,.2)" }}
            >
              {panel === "shape" && !arrow && (
                <div style={{ ...popover, gridTemplateColumns: "repeat(5, 1fr)", justifyItems: "center", gap: 4 }}>
                  {SHAPE_CHOICES.filter((c) => c.key === "square" || c.key === "circle" || c.key === "triangle" || c.key === "diamond" || c.key === "star").map((c) => (
                    <button type="button" key={c.key} style={barButton(kindNow === c.shape)} aria-label={c.label} aria-pressed={kindNow === c.shape} title={c.label} onClick={() => { save({ shape: c.shape }); setPanel(null); }}>
                      <ShapeIcon kind={c.key} size={22} />
                    </button>
                  ))}
                </div>
              )}
              {panel === "color" && (
                <div style={popover}>
                  {!arrow && swatches("Preenchimento", fill, "fill")}
                  {swatches(arrow ? "Cor" : "Borda", line, "line")}
                </div>
              )}
              {panel === "width" && (
                <div style={popover}>{slider(arrow ? "Espessura" : "Borda", width, arrow ? 1 : 0, 14, 1, "width")}</div>
              )}
              {panel === "more" && (
                <div style={popover}>
                  {slider("Opacidade", opacity, 0.1, 1, 0.05, "opacity")}
                  <label><input type="checkbox" checked={dash} onChange={(e) => save({ dash: e.target.checked })} /> {arrow ? "Pontilhado" : "Tracejado"}</label>
                  {arrow && <label><input type="checkbox" checked={arrowHead} onChange={(e) => save({ arrowHead: e.target.checked })} /> Ponta da seta</label>}
                  {arrow && arrowHead && slider("Ponta", headScale, 0.5, 2.5, 0.1, "headSize")}
                </div>
              )}
              {arrow && canvas && (
                <button type="button" style={barButton()} aria-label="Desenhar a linha de novo" title="Desenhar de novo" onClick={() => { setPanel(null); setDrawing(true); }}><Pencil size={18} /></button>
              )}
              {!arrow && (
                <button type="button" style={barButton(panel === "shape")} aria-label="Trocar de forma" aria-expanded={panel === "shape"} title="Forma" onClick={() => toggle("shape")}>
                  <ShapeIcon kind={kindNow === "circle" ? "circle" : kindNow === "triangle" ? "triangle" : kindNow === "diamond" ? "diamond" : kindNow === "star" ? "star" : "square"} size={20} />
                </button>
              )}
              <button type="button" style={barButton(panel === "color")} aria-label="Cor" aria-expanded={panel === "color"} title="Cor" onClick={() => toggle("color")}>
                <span style={{ width: 22, height: 22, borderRadius: "50%", background: dotColor === "none" ? "#fff" : dotColor, border: "2px solid #fff", boxShadow: "0 0 0 1.5px #c9bcc0" }} />
              </button>
              <button type="button" style={barButton(panel === "width")} aria-label={arrow ? "Espessura" : "Borda"} aria-expanded={panel === "width"} title={arrow ? "Espessura" : "Borda"} onClick={() => toggle("width")}><Minus size={20} strokeWidth={3} /></button>
              <button type="button" style={{ ...barButton(panel === "more"), fontSize: 20, lineHeight: 1, paddingBottom: 6 }} aria-label="Mais opções" aria-expanded={panel === "more"} title="Mais opções" onClick={() => toggle("more")}>⋯</button>
              <span aria-hidden="true" style={{ width: 1, height: 22, background: "#eadfe2", margin: "0 2px" }} />
              {!arrow && onDuplicate && <button type="button" style={barButton()} aria-label="Duplicar" title="Duplicar" onClick={onDuplicate}><Copy size={18} /></button>}
              {onDelete && <button type="button" style={{ ...barButton(), color: "#b34a4a" }} aria-label="Apagar" title="Apagar" onClick={onDelete}><Trash2 size={18} /></button>}
              {onDone && <button type="button" style={barButton()} aria-label="Concluir" title="Concluir" onClick={onDone}><Check size={20} /></button>}
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
