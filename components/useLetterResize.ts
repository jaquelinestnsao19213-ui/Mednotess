import { useEffect, useRef } from "react";
import "./cover-letter.css";

const MIN = 40, MAX = 200;
const clamp = (v: number) => Math.round(Math.min(MAX, Math.max(MIN, v)));

// Toque na letra da capa (no banner) para selecionar; arraste para cima/baixo ou pince para redimensionar.
// Tocar fora conclui.
export function useLetterResize(enabled: boolean, size: number, onSize: (next: number) => void) {
  const latest = useRef({ size, onSize });
  latest.current = { size, onSize };

  useEffect(() => {
    if (!enabled) return;
    let art: HTMLElement | null = null;
    let current = latest.current.size;
    let start = { size: current, y: 0, dist: 0 };
    const touches = new Map<number, { x: number; y: number }>();

    const rebase = () => {
      const p = [...touches.values()];
      start = { size: current, y: p[0]?.y ?? 0, dist: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
    };
    const draw = () => {
      art?.querySelectorAll("svg text").forEach((t) => {
        if (t.textContent?.length !== 1) return;
        t.setAttribute("font-size", String(current));
        t.setAttribute("y", String(168 + current / 3));
      });
    };
    const commit = () => {
      if (current !== latest.current.size) latest.current.onSize(current);
    };
    const finish = () => {
      if (!art) return;
      commit();
      delete art.dataset.sizing;
      art = null;
      touches.clear();
    };
    const down = (e: PointerEvent) => {
      const target = e.target as Element;
      const banner = target.closest<HTMLElement>(".subject-banner-art:not(.editing)");
      if (art && banner !== art) return finish();
      if (!art) {
        if (!banner || target.tagName.toLowerCase() !== "text" || target.textContent?.length !== 1) return;
        art = banner;
        art.dataset.sizing = "1";
        current = latest.current.size;
      }
      e.preventDefault();
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      rebase();
    };
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = [...touches.values()];
      if (p.length > 1 && start.dist > 0) current = clamp((start.size * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / start.dist);
      else current = clamp(start.size + (start.y - e.clientY) * 1.2);
      draw();
    };
    const up = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId)) return;
      rebase();
      if (touches.size === 0) commit();
    };

    document.addEventListener("pointerdown", down);
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      if (art) delete art.dataset.sizing;
    };
  }, [enabled]);
}
