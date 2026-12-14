import { useEffect, useLayoutEffect, useRef } from "react";
import "./cover-frame.css";

const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;

// Capa ilustrada no banner: arrastar e pinçar reenquadram o desenho (viewBox),
// em vez de empurrar a imagem já cortada e deixar uma faixa vazia.
export function useCoverFrame() {
  const ref = useRef<HTMLDivElement>(null);
  const frame = () => {
    const art = ref.current;
    const pan = art?.parentElement;
    const svg = art?.querySelector("svg");
    if (!art || !svg?.getAttribute("viewBox") || !pan?.classList.contains("subject-banner-pan")) return;
    const W = art.clientWidth, H = art.clientHeight;
    if (!W || !H) return;
    const t = pan.style.transform;
    const move = /translate\((-?[\d.e-]+)%(?:,\s*(-?[\d.e-]+)%)?\)/.exec(t);
    const x = Number(move?.[1] ?? 0) / 100, y = Number(move?.[2] ?? 0) / 100;
    const z = Number(/scale\(([\d.]+)\)/.exec(t)?.[1] ?? 1);
    const w = 300 / z, h = (w * H) / W; // janela visível, em unidades do desenho
    const center = (size: number, win: number, v: number) => size / 2 - (v * Math.max(0, size - win)) / 2;
    svg.setAttribute("viewBox", `${center(300, w, x) - w / 2} ${center(400, h, y) - h / 2} ${w} ${h}`);
  };
  const latest = useRef(frame);
  latest.current = frame;
  useIso(() => latest.current());
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => latest.current());
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return ref;
}
