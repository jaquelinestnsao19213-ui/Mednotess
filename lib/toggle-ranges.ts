// Faixas escondidas pelos blocos recolhíveis fechados, em pixels a partir do topo da folha (wrap).
// A escrita à mão e os adesivos são posicionados em coordenadas absolutas da folha: sem isto, o que foi
// escrito DENTRO do recolhível continuava visível flutuando sobre o texto de baixo ao recolher.
// A altura escondida é medida e guardada no próprio bloco (data-hidden-h) no momento de recolher;
// blocos antigos, recolhidos antes desta versão, não têm a medida e nada é escondido (compatibilidade).

export type HiddenRange = { top: number; bottom: number };

export function measureClosedToggleRanges(root: HTMLElement | null, wrap: HTMLElement | null): HiddenRange[] {
  if (!root || !wrap) return [];
  const wr = wrap.getBoundingClientRect();
  const cw = wrap.clientWidth;
  if (wr.width < 200 || cw < 200) return [];
  const k = wr.width / cw; // redução da tela (zoom), se houver
  const out: HiddenRange[] = [];
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('.toggle[data-open="false"]'))) {
    const hiddenH = Number(el.dataset.hiddenH);
    if (!Number.isFinite(hiddenH) || hiddenH <= 0) continue;
    const first = el.querySelector<HTMLElement>(".toggle-content > :first-child");
    const titleBottom = first ? first.getBoundingClientRect().bottom : el.getBoundingClientRect().bottom;
    const top = (titleBottom - wr.top) / k;
    out.push({ top: Math.round(top), bottom: Math.round(top + hiddenH) });
  }
  return out;
}

export function inHiddenRange(yPx: number, ranges: HiddenRange[]): boolean {
  return ranges.some((r) => yPx >= r.top && yPx <= r.bottom);
}

export function sameRanges(a: HiddenRange[], b: HiddenRange[]): boolean {
  return a.length === b.length && a.every((r, i) => Math.abs(r.top - b[i].top) < 2 && Math.abs(r.bottom - b[i].bottom) < 2);
}
