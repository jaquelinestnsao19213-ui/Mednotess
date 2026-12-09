// Coleções extras de adesivos estilo planner digital (SVG original, fundo transparente).
// Mesmo formato de sticker-collections.ts: PLANNER_COLLECTIONS entra em COLLECTIONS e PLANNER_STICKERS entra em ILLUSTRATED.
import type { IllustratedSticker } from "./sticker-collections";

const uri = (inner: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner}</svg>`)}`;

const S = (id: string, name: string, collection: string, tags: string, inner: string): IllustratedSticker => ({ id, name, collection, tags, src: uri(inner) });

export const PLANNER_COLLECTIONS = [
  { id: "clipes", label: "Clipes" },
  { id: "fotos", label: "Fotos" },
  { id: "papeis", label: "Papéis" },
  { id: "selos", label: "Selos" },
  { id: "charms", label: "Charms" },
  { id: "washi", label: "Washi" },
  { id: "destaque", label: "Marca-texto" },
];

const WASHI_STRIPES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  .map((i) => `<rect x="${14 + i * 8}" y="38" width="4" height="24" fill="#fff" opacity=".45"/>`)
  .join("");

export const PLANNER_STICKERS: IllustratedSticker[] = [
  // Clipes
  S("p-binder", "Binder clip dourado", "clipes", "clipe binder dourado prendedor foto nota", '<path d="M33 46L25 20M67 46L75 20" fill="none" stroke="#b8963f" stroke-width="4" stroke-linecap="round"/><rect x="20" y="44" width="60" height="34" rx="5" fill="#d9b86a" stroke="#b8963f" stroke-width="3"/><rect x="26" y="50" width="48" height="6" rx="3" fill="#f0dc9c" opacity=".8"/>'),
  S("p-clipe-papel", "Clipe de papel", "clipes", "clipe papel gancho metal", '<path d="M62 18v46a13 13 0 0 1-26 0V30a9 9 0 0 1 18 0v32a5 5 0 0 1-10 0V36" fill="none" stroke="#c9a24a" stroke-width="4" stroke-linecap="round"/>'),
  S("p-clipe-rosa", "Clipe de papel rosa", "clipes", "clipe papel rosa pastel", '<path d="M62 18v46a13 13 0 0 1-26 0V30a9 9 0 0 1 18 0v32a5 5 0 0 1-10 0V36" fill="none" stroke="#e8a4b8" stroke-width="5" stroke-linecap="round"/>'),
  S("p-pregador", "Pregador de madeira", "clipes", "pregador prendedor madeira varal", '<rect x="36" y="12" width="28" height="76" rx="7" fill="#ecd0a2" stroke="#b98d5a" stroke-width="3"/><path d="M50 40v46" stroke="#b98d5a" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="32" r="5" fill="#c9a24a" stroke="#b98d5a" stroke-width="2"/>'),

  // Fotos
  S("p-polaroid", "Polaroid", "fotos", "polaroid foto moldura instantanea", '<rect x="19" y="11" width="62" height="78" rx="3" fill="#fff" stroke="#e4ddd3" stroke-width="2"/><rect x="25" y="17" width="50" height="50" fill="#f4cfd8"/><circle cx="60" cy="32" r="7" fill="#fbe9a8"/><path d="M25 67l16-20 12 14 8-8 14 14z" fill="#d79aae"/>'),
  S("p-tirinha", "Tirinha de fotos", "fotos", "tirinha cabine fotos photobooth", '<rect x="32" y="6" width="36" height="88" rx="2" fill="#fff" stroke="#e4ddd3" stroke-width="2"/><rect x="38" y="12" width="24" height="22" fill="#f4cfd8"/><rect x="38" y="39" width="24" height="22" fill="#d9d3ee"/><rect x="38" y="66" width="24" height="22" fill="#cfe3d2"/>'),
  S("p-canto-foto", "Canto de foto", "fotos", "canto foto album moldura cantoneira", '<path d="M14 14h44L14 58z" fill="#d9b0be" stroke="#b98a99" stroke-width="2" stroke-linejoin="round"/><path d="M86 86H42l44-44z" fill="#d9b0be" stroke="#b98a99" stroke-width="2" stroke-linejoin="round"/>'),

  // Papéis
  S("p-postit", "Post-it", "papeis", "post-it nota papel lembrete amarelo", '<path d="M16 16h68v50L66 84H16z" fill="#fbe6a2" stroke="#e0c768" stroke-width="2" stroke-linejoin="round"/><path d="M84 66L66 84V72a6 6 0 0 1 6-6z" fill="#e8cf7e"/><path d="M26 34h48M26 46h48M26 58h30" stroke="#d6b955" stroke-width="2" stroke-linecap="round"/>'),
  S("p-post-it-rosa", "Post-it rosa", "papeis", "post-it nota papel lembrete rosa", '<path d="M16 16h68v50L66 84H16z" fill="#f9cfd9" stroke="#e5a2b5" stroke-width="2" stroke-linejoin="round"/><path d="M84 66L66 84V72a6 6 0 0 1 6-6z" fill="#ebb0c0"/><path d="M26 34h48M26 46h48M26 58h30" stroke="#d98ba2" stroke-width="2" stroke-linecap="round"/>'),
  S("p-papel-rasgado", "Papel rasgado", "papeis", "papel rasgado craft vintage nota", '<path d="M14 20h72v56l-6 4-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-4z" fill="#f4ead8" stroke="#d8c9ac" stroke-width="2" stroke-linejoin="round"/><path d="M24 36h52M24 48h52M24 60h34" stroke="#cdbb98" stroke-width="2" stroke-linecap="round"/>'),
  S("p-pautado", "Papel pautado", "papeis", "papel pautado linhas folha caderno", '<rect x="16" y="14" width="68" height="72" rx="3" fill="#fffdf6" stroke="#e4ddd3" stroke-width="2"/><path d="M28 14v72" stroke="#e8a4a4" stroke-width="2"/><path d="M16 32h68M16 44h68M16 56h68M16 68h68" stroke="#b9cde6" stroke-width="1.6"/>'),

  // Selos
  S("p-selo-cera", "Selo de cera", "selos", "selo cera carimbo lacre coracao", '<circle cx="50" cy="50" r="34" fill="#b5495b"/><circle cx="50" cy="50" r="27" fill="none" stroke="#d4707f" stroke-width="3"/><path d="M50 66C36 55 33 46 38 40c4-4 9-3 12 2 3-5 8-6 12-2 5 6 2 15-12 26z" fill="#e58a98"/>'),
  S("p-selo-postal", "Selo postal", "selos", "selo postal correio carta vintage", '<rect x="18" y="12" width="64" height="76" fill="#fff" stroke="#d8cfc4" stroke-width="4" stroke-dasharray="3 3"/><rect x="26" y="20" width="48" height="60" fill="#d9a0b0"/><circle cx="50" cy="42" r="10" fill="#f6e3e8"/><path d="M34 70q16-14 32 0z" fill="#f6e3e8"/>'),
  S("p-ticket", "Ticket vintage", "selos", "ticket ingresso bilhete vintage", '<path d="M10 30H90V43a7 7 0 0 0 0 14V70H10V57a7 7 0 0 0 0-14z" fill="#f3e2c3" stroke="#d1b886" stroke-width="2" stroke-linejoin="round"/><path d="M68 32v36" stroke="#d1b886" stroke-width="2" stroke-dasharray="3 3"/><path d="M20 42h38M20 50h30M20 58h34" stroke="#b99d63" stroke-width="2.4" stroke-linecap="round"/>'),

  // Charms
  S("p-laco", "Laço", "charms", "laco fita rosa bow", '<path d="M50 50C34 36 18 34 16 48c-2 14 16 18 34 2z" fill="#f2a7bd" stroke="#d97c98" stroke-width="2" stroke-linejoin="round"/><path d="M50 50C66 36 82 34 84 48c2 14-16 18-34 2z" fill="#f2a7bd" stroke="#d97c98" stroke-width="2" stroke-linejoin="round"/><path d="M46 56L36 84l10-6 4 8 4-8 10 6-10-28z" fill="#e88aa7" stroke="#d97c98" stroke-width="2" stroke-linejoin="round"/><rect x="42" y="42" width="16" height="16" rx="6" fill="#f7bfd0" stroke="#d97c98" stroke-width="2"/>'),
  S("p-chaveiro", "Chaveiro coração", "charms", "chaveiro charm pingente coracao argola", '<circle cx="50" cy="20" r="11" fill="none" stroke="#c9a24a" stroke-width="4"/><path d="M50 31v14" stroke="#c9a24a" stroke-width="3"/><path d="M50 86C28 68 24 56 30 49c5-5 14-4 20 4 6-8 15-9 20-4 6 7 2 19-20 37z" fill="#ec8fa6" stroke="#cf6a86" stroke-width="2.4" stroke-linejoin="round"/>'),
  S("p-corrente", "Corrente com pérolas", "charms", "corrente pingente perolas contas colar charm", '<path d="M12 30Q50 80 88 30" fill="none" stroke="#c9a24a" stroke-width="2.4"/><circle cx="22" cy="43" r="5" fill="#fbf3ea" stroke="#d8c7b2" stroke-width="1.6"/><circle cx="34" cy="55" r="5" fill="#fbf3ea" stroke="#d8c7b2" stroke-width="1.6"/><circle cx="50" cy="60" r="6" fill="#f4c4d2" stroke="#d98ba2" stroke-width="1.6"/><circle cx="66" cy="55" r="5" fill="#fbf3ea" stroke="#d8c7b2" stroke-width="1.6"/><circle cx="78" cy="43" r="5" fill="#fbf3ea" stroke="#d8c7b2" stroke-width="1.6"/>'),

  // Washi
  S("p-washi-listras", "Fita washi listrada", "washi", "washi fita listras rosa adesivo", `<g transform="rotate(-6 50 50)"><rect x="10" y="38" width="80" height="24" fill="#f6c6d3" stroke="#e6a0b4" stroke-width="1.6"/>${WASHI_STRIPES}<path d="M10 38l3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3M90 38l-3 3 3 3-3 3 3 3-3 3 3 3-3 3" fill="none" stroke="#e6a0b4" stroke-width="1.4"/></g>`),
  S("p-washi-bolinhas", "Fita washi de bolinhas", "washi", "washi fita bolinhas poa", '<g transform="rotate(4 50 50)"><rect x="10" y="38" width="80" height="24" fill="#e6dff5" stroke="#c4b6e2" stroke-width="1.6"/><circle cx="22" cy="46" r="3" fill="#fff"/><circle cx="38" cy="54" r="3" fill="#fff"/><circle cx="54" cy="46" r="3" fill="#fff"/><circle cx="70" cy="54" r="3" fill="#fff"/><circle cx="84" cy="46" r="3" fill="#fff"/></g>'),
  S("p-washi-xadrez", "Fita washi xadrez", "washi", "washi fita xadrez gingham lilas", '<g transform="rotate(-3 50 50)"><rect x="10" y="38" width="80" height="24" fill="#f2effa" stroke="#c4b6e2" stroke-width="1.6"/><path d="M10 44h80M10 56h80" stroke="#cfc3ea" stroke-width="6" opacity=".7"/><path d="M26 38v24M46 38v24M66 38v24M84 38v24" stroke="#cfc3ea" stroke-width="6" opacity=".7"/></g>'),

  // Marca-texto
  S("p-mt-amarelo", "Marca-texto amarelo", "destaque", "marca texto destaque grifar amarelo pastel", '<path d="M12 52Q50 40 88 50" fill="none" stroke="#f7e48a" stroke-width="18" stroke-linecap="round" opacity=".7"/>'),
  S("p-mt-rosa", "Marca-texto rosa", "destaque", "marca texto destaque grifar rosa pastel", '<path d="M12 52Q50 40 88 50" fill="none" stroke="#f5b5c8" stroke-width="18" stroke-linecap="round" opacity=".7"/>'),
  S("p-mt-verde", "Marca-texto verde", "destaque", "marca texto destaque grifar verde menta pastel", '<path d="M12 52Q50 40 88 50" fill="none" stroke="#b9dfc2" stroke-width="18" stroke-linecap="round" opacity=".75"/>'),
  S("p-mt-azul", "Marca-texto azul", "destaque", "marca texto destaque grifar azul pastel", '<path d="M12 52Q50 40 88 50" fill="none" stroke="#b6d3f0" stroke-width="18" stroke-linecap="round" opacity=".75"/>'),
];
