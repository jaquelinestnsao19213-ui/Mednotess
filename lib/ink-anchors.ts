import { moveItem } from "@/components/editor/ink-geometry";
import { unionBox, type LayerItem } from "@/components/editor/ink-text";

// Âncoras da escrita à mão. A escrita é guardada em posições a partir do topo da página (y). Se algum bloco acima
// (imagem, vídeo, tabela, fonte) ocupar uma altura diferente no link do visitante, tudo o que está abaixo desce ou sobe
// e a escrita fica fora do lugar. Por isso, ao salvar, guardamos o topo de cada bloco do texto; no link do visitante
// medimos os mesmos blocos e deslocamos cada traço pelo mesmo tanto que o bloco ao lado dele se deslocou.
//
// Cada bloco também guarda uma "assinatura" curta (tipo + começo do texto, ou o endereço da imagem/vídeo). Assim os blocos
// são casados pelo conteúdo: se a tela do visitante tiver um bloco a mais ou a menos, o resto continua alinhado.

export type BlockMap = { tops: number[]; sigs: string[]; h: number; w: number };
export type Anchors = { o: number[]; v: number[] };

// Referência guardada na página (chave "inkRef"): largura da folha em que a escrita está posicionada e o mapa dos blocos dessa tela.
export type InkRefLike = { w: number; pg: "compact" | "normal" | "airy"; tops?: number[]; h?: number; sigs?: string[] };

export function parseInkRef(value: unknown): InkRefLike | null {
  const r = value as { w?: unknown; pg?: unknown; tops?: unknown; h?: unknown; sigs?: unknown } | null | undefined;
  if (!r || typeof r.w !== "number" || !Number.isFinite(r.w) || r.w < 200 || r.w > 4000) return null;
  const ref: InkRefLike = { w: Math.round(r.w), pg: r.pg === "compact" || r.pg === "airy" ? r.pg : "normal" };
  if (
    Array.isArray(r.tops) &&
    r.tops.length > 0 &&
    r.tops.length <= 5000 &&
    r.tops.every((t) => typeof t === "number" && Number.isFinite(t)) &&
    typeof r.h === "number" &&
    Number.isFinite(r.h) &&
    r.h > 0
  ) {
    ref.tops = r.tops as number[];
    ref.h = r.h;
    if (Array.isArray(r.sigs) && r.sigs.length === r.tops.length && r.sigs.every((s) => typeof s === "string")) {
      ref.sigs = r.sigs as string[];
    }
  }
  return ref;
}

const SKIP = ["ProseMirror-gapcursor", "ProseMirror-widget", "ProseMirror-separator", "ProseMirror-trailingBreak"];

// Blocos de primeiro nível do texto (parágrafos, imagens, tabelas, vídeos...), sem os elementos auxiliares do editor.
export function blockElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.children).filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el.tagName !== "BR" && !SKIP.some((c) => el.classList.contains(c))
  );
}

// Assinatura curta do bloco: igual na tela da dona e na do visitante, desde que o conteúdo seja o mesmo.
function sigOf(el: HTMLElement): string {
  const media = el.matches("img,iframe,video,audio") ? el : el.querySelector<HTMLElement>("img,iframe,video,audio,source");
  if (media) {
    const src = media.getAttribute("src") || media.getAttribute("data-src") || "";
    return `${media.tagName.toLowerCase()}:${src.slice(-32)}`;
  }
  return `${el.tagName.toLowerCase()}:${(el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 24)}`;
}

// Topo de cada bloco, em pixels da folha (já descontando a redução da tela, se houver), a contar do topo da folha.
export function measureBlocks(root: HTMLElement | null, wrap: HTMLElement | null, requireImages: boolean): BlockMap | null {
  if (!root || !wrap) return null;
  if (requireImages && Array.from(root.querySelectorAll("img")).some((img) => !img.complete)) return null;
  const wr = wrap.getBoundingClientRect();
  const cw = wrap.clientWidth;
  if (wr.width < 200 || cw < 200) return null;
  const k = wr.width / cw;
  const els = blockElements(root);
  if (!els.length || els.length > 5000) return null;
  const tops = els.map((el) => Math.round((el.getBoundingClientRect().top - wr.top) / k));
  const sigs = els.map(sigOf);
  return { tops, sigs, h: Math.round(wr.height / k), w: Math.round(cw) };
}

// Mede a folha do editor aberta pela dona do caderno (a mesma área sobre a qual a escrita é desenhada).
export function measureOwnerBlocks(): BlockMap | null {
  const tip = document.querySelector<HTMLElement>(".editor .tiptap");
  const wrap = tip?.closest<HTMLElement>('[style*="position: relative"]') ?? tip?.closest<HTMLElement>(".editor") ?? null;
  return measureBlocks(tip ?? null, wrap, true);
}

// Casa os blocos da dona com os do visitante pela assinatura, na ordem, olhando só um pouco à frente.
function alignBlocks(ot: number[], vt: number[], os: string[], vs: string[]): [number, number][] {
  const pairs: [number, number][] = [];
  const WINDOW = 12;
  let j = 0;
  for (let i = 0; i < os.length; i++) {
    const end = Math.min(vs.length, j + WINDOW + 1);
    for (let k = j; k < end; k++) {
      if (vs[k] === os[i]) {
        pairs.push([ot[i], vt[k]]);
        j = k + 1;
        break;
      }
    }
  }
  return pairs;
}

// Pares (altura na folha da dona → altura na folha do visitante). Nulo quando não dá para comparar ou nada mudou.
export function buildAnchors(
  ownerTops: number[],
  ownerH: number,
  visTops: number[],
  visH: number,
  ownerSigs?: string[],
  visSigs?: string[]
): Anchors | null {
  if (!ownerTops.length || !visTops.length) return null;
  let pairs: [number, number][];
  if (ownerSigs && visSigs && ownerSigs.length === ownerTops.length && visSigs.length === visTops.length) {
    pairs = alignBlocks(ownerTops, visTops, ownerSigs, visSigs);
    // Quase nada casou: melhor não mexer na escrita do que deslocar errado.
    if (pairs.length < Math.min(2, ownerTops.length)) return null;
  } else {
    // Referência antiga (sem assinaturas): só dá para comparar por posição quando a quantidade de blocos é a mesma.
    if (ownerTops.length !== visTops.length) return null;
    pairs = ownerTops.map((t, i): [number, number] => [t, visTops[i]]);
  }
  pairs.push([ownerH, visH]);
  const o: number[] = [];
  const v: number[] = [];
  for (const [a, b] of pairs) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (o.length && (a < o[o.length - 1] || b < v[v.length - 1])) continue;
    o.push(a);
    v.push(b);
  }
  if (o.length < 2) return null;
  if (o.every((x, i) => Math.abs(v[i] - x) < 1.5)) return null;
  return { o, v };
}

function mapY(y: number, a: Anchors): number {
  const { o, v } = a;
  const n = o.length;
  if (y <= o[0]) return y + (v[0] - o[0]);
  if (y >= o[n - 1]) return y + (v[n - 1] - o[n - 1]);
  for (let i = 0; i < n - 1; i++) {
    if (y >= o[i] && y < o[i + 1]) {
      const span = o[i + 1] - o[i];
      if (span <= 0) return y + (v[i] - o[i]);
      const t = (y - o[i]) / span;
      return v[i] + t * (v[i + 1] - v[i]);
    }
  }
  return y;
}

// Desloca cada traço ou texto da escrita para acompanhar o bloco em que ele está (w = largura da folha, em pixels).
export function warpItems(items: LayerItem[], w: number, a: Anchors): LayerItem[] {
  if (!w || !items.length) return items;
  return items.map((it): LayerItem => {
    const b = unionBox([it], new Set([it.id]), w);
    if (!b) return it;
    const cy = ((b[1] + b[3]) / 2) * w;
    const dy = (mapY(cy, a) - cy) / w;
    if (Math.abs(dy * w) < 0.5) return it;
    return it.kind === "text" ? { ...it, y: it.y + dy } : moveItem(it, 0, dy);
  });
}

// Igual a warpItems, mas a folha de destino pode ter outra largura (celular, tablet, janela redimensionada).
// As posições da escrita são frações da largura: o centro de cada item é levado para o ponto onde o bloco
// do texto ao lado dele está agora (em pixels) e convertido de volta em fração da nova largura.
export function warpItemsTo(items: LayerItem[], fromW: number, toW: number, a: Anchors): LayerItem[] {
  if (!fromW || !toW || !items.length) return items;
  return items.map((it): LayerItem => {
    const b = unionBox([it], new Set([it.id]), fromW);
    if (!b) return it;
    const c = (b[1] + b[3]) / 2; // centro vertical, em fração da largura de origem
    const dy = mapY(c * fromW, a) / toW - c;
    if (Math.abs(dy * toW) < 0.5) return it;
    return it.kind === "text" ? { ...it, y: it.y + dy } : moveItem(it, 0, dy);
  });
}
