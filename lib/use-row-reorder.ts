"use client";

import { useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type PointerEvent } from "react";
import { reorderIds } from "@/lib/page-tree";

type Options = {
  /** Ids na ordem em que as linhas aparecem. */
  ids: string[];
  disabled?: boolean;
  /** Recebe a nova ordem completa dos ids. */
  onReorder: (ids: string[]) => void;
};

/**
 * Reordenar linhas arrastando pelo "grip" (mouse, toque e caneta, via Pointer Events)
 * ou com as setas ↑/↓ no grip focado (acessibilidade). Sem dependências.
 */
export function useRowReorder({ ids, disabled = false, onReorder }: Options) {
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const current = useRef<{ from: number; over: number } | null>(null);

  function begin(index: number, e: PointerEvent<HTMLElement>) {
    if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    current.current = { from: index, over: index };
    setDrag({ from: index, over: index });
  }

  function move(e: PointerEvent<HTMLElement>) {
    const state = current.current;
    if (!state) return;
    const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-reorder-index]");
    if (!row) return;
    const over = Number(row.dataset.reorderIndex);
    if (Number.isNaN(over) || over === state.over) return;
    state.over = over;
    setDrag({ from: state.from, over });
  }

  function finish(commit: boolean) {
    const state = current.current;
    current.current = null;
    setDrag(null);
    if (!commit || !state || state.from === state.over) return;
    const next = ids.slice();
    const [moved] = next.splice(state.from, 1);
    next.splice(state.over, 0, moved);
    onReorder(next);
  }

  function onKey(index: number, e: KeyboardEvent<HTMLElement>) {
    if (disabled || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const next = reorderIds(ids, index, e.key === "ArrowUp" ? -1 : 1);
    if (!next) return;
    const id = ids[index];
    onReorder(next);
    // mantém o foco no grip da mesma linha depois que ela troca de lugar
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-reorder-id="${CSS.escape(id)}"] .drag-handle`)?.focus());
  }

  /** Props do botão do grip (espalhe em <PageRowMenu dragHandleProps={...} />). */
  function gripProps(index: number): ButtonHTMLAttributes<HTMLButtonElement> {
    return {
      disabled,
      onPointerDown: (e) => begin(index, e),
      onPointerMove: move,
      onPointerUp: () => finish(true),
      onPointerCancel: () => finish(false),
      onKeyDown: (e) => onKey(index, e),
    };
  }

  /** Atributos da linha (<tr> ou <li>): marcam posição, linha arrastada e linha de destino. */
  function rowProps(index: number) {
    const target = drag && drag.over === index && drag.from !== index ? (drag.over > drag.from ? "after" : "before") : undefined;
    return {
      "data-reorder-index": index,
      "data-reorder-id": ids[index],
      "data-dragging": drag?.from === index ? "true" : undefined,
      "data-drop": target,
    };
  }

  return { gripProps, rowProps, isDragging: drag !== null };
}
