import type { InkItem } from "./types";

type Stroke = {
  item: InkItem;
  minX: number;
  maxX: number;
  centerY: number;
  width: number;
};

/**
 * Arruma marca-textos selecionados sem alterar cor, espessura ou conteúdo fora da seleção.
 * Coordenadas de entrada são normalizadas pela página; ratio = altura / largura.
 * Traços próximos na mesma linha e da mesma cor são unidos em uma faixa única.
 */
export function organizeHighlights(items: InkItem[], ratio: number): InkItem[] {
  if (!items.length || !Number.isFinite(ratio) || ratio <= 0) return items;

  const byStyle = new Map<string, Stroke[]>();
  for (const item of items) {
    if (item.tool !== "highlighter" || item.pts.length < 4) {
      result.push(item);
      continue;
    }
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i + 1 < item.pts.length; i += 2) {
      xs.push(item.pts[i]);
      ys.push(item.pts[i + 1] * ratio);
    }
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const width = Math.max(0.001, item.width);
    const key = item.color;
    const list = byStyle.get(key) ?? [];
    list.push({ item, minX, maxX, centerY, width });
    byStyle.set(key, list);
  }

  const result: InkItem[] = [];
  for (const strokes of byStyle.values()) {
    const sorted = [...strokes].sort((a, b) => a.centerY - b.centerY || a.minX - b.minX);
    const rows: Stroke[][] = [];
    for (const stroke of sorted) {
      const row = rows[rows.length - 1];
      const center = row ? row.reduce((sum, s) => sum + s.centerY, 0) / row.length : 0;
      const width = row ? Math.max(stroke.width, ...row.map((s) => s.width)) : stroke.width;
      if (row && Math.abs(stroke.centerY - center) <= width * 0.8) row.push(stroke);
      else rows.push([stroke]);
    }

    for (const row of rows) {
      const horizontal = [...row].sort((a, b) => a.minX - b.minX);
      const clusters: Stroke[][] = [];
      let cluster: Stroke[] = [];
      let right = -Infinity;
      for (const stroke of horizontal) {
        const gap = stroke.minX - right;
        const maxWidth = Math.max(stroke.width, ...cluster.map((s) => s.width), 0);
        if (!cluster.length || gap <= maxWidth * 0.85) {
          cluster.push(stroke);
          right = Math.max(right, stroke.maxX);
        } else {
          clusters.push(cluster);
          cluster = [stroke];
          right = stroke.maxX;
        }
      }
      if (cluster.length) clusters.push(cluster);

      for (const group of clusters) {
        const x0 = Math.min(...group.map((s) => s.minX));
        const x1 = Math.max(...group.map((s) => s.maxX));
        const y = group.reduce((sum, s) => sum + s.centerY, 0) / group.length;
        const width = group.reduce((sum, s) => sum + s.width, 0) / group.length;
        const source = group[0].item;
        result.push({
          ...source,
          width,
          pts: [x0, y / ratio, x1, y / ratio],
        });
      }
    }
  }
  return result;
}
