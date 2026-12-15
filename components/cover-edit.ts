// Edição das capas ilustradas: trocar cada cor do desenho e mostrar/esconder cada elemento que o compõe.
// Funciona sobre o SVG pronto de qualquer capa (Arte, Fofas, Premium), sem precisar mexer nas capas.

const HEX_SRC = "#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z])";

// #abc vira #aabbcc, tudo em minúsculas, para comparar cores de forma única.
export function normHex(h: string): string {
  const s = h.toLowerCase();
  return /^#[0-9a-f]{3}$/.test(s) ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : s;
}

// Cores distintas usadas no desenho, na ordem em que aparecem.
export function coverColorsOf(svg: string): string[] {
  const out: string[] = [];
  const re = new RegExp(HEX_SRC, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    const h = normHex(m[0]);
    if (!out.includes(h)) out.push(h);
  }
  return out.slice(0, 14);
}

export function recolorSvg(svg: string, map?: Record<string, string>): string {
  if (!map || Object.keys(map).length === 0) return svg;
  return svg.replace(new RegExp(HEX_SRC, "g"), (m) => map[normHex(m)] ?? m);
}

const SHAPES = new Set(["g", "path", "rect", "circle", "ellipse", "text", "polygon", "polyline", "line", "image", "use"]);

function parse(svg: string): Element | null {
  if (typeof DOMParser === "undefined" || !svg) return null;
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (doc.getElementsByTagName("parsererror").length) return null;
  return doc.documentElement;
}
const partsIn = (root: Element) => Array.from(root.children).filter((el) => SHAPES.has(el.localName));

const KIND: Record<string, string> = { g: "Desenho", rect: "Forma", circle: "Círculo", ellipse: "Círculo", path: "Traço", polygon: "Traço", polyline: "Traço", line: "Traço", image: "Imagem", use: "Detalhe" };

// Elementos de primeiro nível do desenho, com um nome legível (o índice é a posição nesta lista).
export function coverPartsOf(svg: string): { label: string }[] {
  const root = parse(svg);
  if (!root) return [];
  const els = partsIn(root);
  const total: Record<string, number> = {};
  const base = els.map((el) => (el.localName === "text" ? `Texto “${(el.textContent ?? "").trim().slice(0, 10)}”` : KIND[el.localName] ?? "Elemento"));
  base.forEach((l) => { total[l] = (total[l] ?? 0) + 1; });
  const seen: Record<string, number> = {};
  return base.map((l) => {
    seen[l] = (seen[l] ?? 0) + 1;
    return { label: total[l] > 1 ? `${l} ${seen[l]}` : l };
  });
}

export function hidePartsSvg(svg: string, hide?: number[]): string {
  if (!hide || hide.length === 0) return svg;
  const root = parse(svg);
  if (!root) return svg;
  const els = partsIn(root);
  hide.forEach((i) => els[i]?.setAttribute("display", "none"));
  return new XMLSerializer().serializeToString(root);
}
