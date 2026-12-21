// Título da capa em miçangas de letra (contas redondas, uma letra em cada), como nos planners.
// Funciona em cima do desenho da capa (SVG): tira o título normal e desenha as contas no lugar.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const AREA_W = 250; // largura útil para as contas
const MAX_H = 118; // altura máxima do bloco de título
const CENTER_X = 156;
const BOTTOM_Y = 304; // as contas terminam aqui; o ano fica logo abaixo

// Quebra o título em linhas de até `perRow` letras, sem cortar palavras (a não ser que sejam maiores que a linha).
function wrap(words: string[], perRow: number): string[] {
  const rows: string[] = [];
  let cur = "";
  for (let word of words) {
    while (word.length > perRow) {
      if (cur) { rows.push(cur); cur = ""; }
      rows.push(word.slice(0, perRow));
      word = word.slice(perRow);
    }
    if (!word) continue;
    if (!cur) cur = word;
    else if (cur.length + 1 + word.length <= perRow) cur += " " + word;
    else { rows.push(cur); cur = word; }
  }
  if (cur) rows.push(cur);
  return rows;
}

// Escolhe o maior tamanho de conta em que o título inteiro cabe no espaço.
function layout(title: string): { rows: string[]; size: number } {
  const words = title.toLocaleUpperCase("pt-BR").split(/\s+/).filter(Boolean);
  let last = { rows: [] as string[], size: 14 };
  for (let size = 34; size >= 14; size -= 2) {
    const pitch = size + 4;
    const rows = wrap(words, Math.max(1, Math.floor(AREA_W / pitch)));
    last = { rows, size };
    if (rows.length * pitch <= MAX_H) return last;
  }
  const pitch = last.size + 4;
  return { rows: last.rows.slice(0, Math.max(1, Math.floor(MAX_H / pitch))), size: last.size };
}

function beads(title: string, uid: string): string {
  const { rows, size } = layout(title);
  if (rows.length === 0) return "";
  const pitch = size + 4;
  const startY = BOTTOM_Y - rows.length * pitch;
  let out = `<g class="nbc-beads"><defs><radialGradient id="bd${uid}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f5efe5"/><stop offset="1" stop-color="#dcd2c2"/></radialGradient></defs>`;
  rows.forEach((row, r) => {
    const chars = [...row];
    const x0 = CENTER_X - (chars.length * pitch - 4) / 2;
    const cy = startY + r * pitch + size / 2;
    chars.forEach((ch, i) => {
      if (ch === " ") return;
      const cx = x0 + i * pitch + size / 2;
      out += `<circle cx="${cx}" cy="${cy + 1.6}" r="${size / 2}" fill="#000" opacity=".16"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${size / 2}" fill="url(#bd${uid})" stroke="#000" stroke-opacity=".12" stroke-width=".6"/>`
        + `<ellipse cx="${cx - size * 0.16}" cy="${cy - size * 0.24}" rx="${size * 0.16}" ry="${size * 0.09}" fill="#fff" opacity=".7"/>`
        + `<text x="${cx}" y="${cy + size * 0.2}" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="700" font-size="${size * 0.56}" fill="#3b3030">${esc(ch)}</text>`;
    });
  });
  return out + "</g>";
}

// Troca o título normal da capa pelas miçangas. Se o título não for encontrado no desenho, deixa a capa como está.
export function applyBeadTitle(svg: string, title: string, uid: string): string {
  const clean = title.trim();
  if (!clean) return svg;
  const found = new RegExp(`<text[^>]*>\\s*${reEsc(esc(title))}\\s*</text>`);
  if (!found.test(svg)) return svg;
  return svg.replace(found, "").replace(/<\/svg>\s*$/, beads(clean, uid) + "</svg>");
}
