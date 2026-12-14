import { useEffect, useRef } from "react";
import "./cover-letter.css";

export type Letter = { size: number; x: number; y: number };

const MIN = 40, MAX = 200;
const clamp = (v: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, v)));

// Toque na letra da capa (no banner) para selecionar; arraste com um dedo para mover e pince para redimensionar.
// Tocar fora conclui.
export function useLetterResize(enabled: boolean, letter: Letter, onLetter: (next: Letter) => void) {
  const latest = useRef({ letter, onLetter });
  latest.current = { letter, onLetter };

  useEffect(() => {
    if (!enabled) return;
    let art: HTMLElement | null = null;
    let current: Letter = { ...latest.current.letter };
    let start = { ...current, px: 0, py: 0, dist: 0 };
    const touches = new Map<number, { x: number; y: number }>();

    const rebase = () => {
      const p = [...touches.values()];
      start = { ...current, px: p[0]?.x ?? 0, py: p[0]?.y ?? 0, dist: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
    };
    const draw = () => {
      art?.querySelectorAll("svg text").forEach((t) => {
        if (t.textContent?.length !== 1) return;
        t.setAttribute("font-size", String(current.size));
        t.setAttribute("y", String(168 + current.size / 3));
        t.setAttribute("transform", `translate(${current.x} ${current.y})`);
      });
    };
    // Move a letra sem deixar o centro dela sair da parte visível do banner (para poder tocá-la de novo).
    const moveBy = (dx: number, dy: number) => {
      const svg = art?.querySelector("svg");
      const ctm = svg?.getScreenCTM();
      if (!art || !ctm || !ctm.a || !ctm.d) return;
      const r = art.getBoundingClientRect();
      const a = new DOMPoint(r.left, r.top).matrixTransform(ctm.inverse());
      const b = new DOMPoint(r.right, r.bottom).matrixTransform(ctm.inverse());
      current.x = clamp(start.x + dx / ctm.a, Math.max(0, a.x) - 150, Math.min(300, b.x) - 150);
      current.y = clamp(start.y + dy / ctm.d, Math.max(0, a.y) - 168, Math.min(400, b.y) - 168);
    };
    const commit = () => {
      const saved = latest.current.letter;
      if (current.size !== saved.size || current.x !== saved.x || current.y !== saved.y) latest.current.onLetter({ ...current });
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
        current = { ...latest.current.letter };
      }
      e.preventDefault();
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      rebase();
    };
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = [...touches.values()];
      if (p.length > 1) {
        if (start.dist > 0) current.size = clamp((start.size * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / start.dist, MIN, MAX);
      } else if (Math.hypot(p[0].x - start.px, p[0].y - start.py) > 3) {
        moveBy(p[0].x - start.px, p[0].y - start.py);
      }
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
