// Coleções de adesivos ilustrados originais (SVG com fundo transparente). Cada um vira uma imagem que se coloca, move, gira e redimensiona na página.
import { PLANNER_COLLECTIONS, PLANNER_STICKERS } from "./sticker-collections-planner";
import { MEDICAL_COLLECTIONS, MEDICAL_STICKERS } from "./sticker-collections-medical";

export type IllustratedSticker = { id: string; name: string; collection: string; tags: string; src: string };

const BASE_COLLECTIONS = [
  { id: "medicina", label: "Medicina" },
  { id: "estudo", label: "Estudo" },
  { id: "wellness", label: "Wellness" },
  { id: "beauty", label: "Beauty" },
  { id: "etiquetas", label: "Etiquetas" },
];

const uri = (inner: string, viewBox = "0 0 100 100") =>
  "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '">' + inner + "</svg>");

const S = (id: string, name: string, collection: string, tags: string, inner: string): IllustratedSticker => ({ id, name, collection, tags, src: uri(inner) });

function pill(id: string, text: string, bg: string, fg: string): IllustratedSticker {
  const w = Math.max(80, text.length * 15 + 56);
  const inner =
    '<rect x="3" y="3" width="' + (w - 6) + '" height="54" rx="27" fill="' + bg + '"/>' +
    '<text x="' + w / 2 + '" y="38" text-anchor="middle" font-family="Georgia,serif" font-size="22" letter-spacing="3" fill="' + fg + '">' + text.toUpperCase() + "</text>";
  return { id, name: text, collection: "etiquetas", tags: "etiqueta label " + text.toLowerCase(), src: uri(inner, "0 0 " + w + " 60") };
}

const BASE_ILLUSTRATED: IllustratedSticker[] = [
  S("m-steto", "Estetoscópio", "medicina", "medicina clínica exame", '<path d="M30 14v22a14 14 0 0 0 28 0V14" fill="none" stroke="#5b6b73" stroke-width="5" stroke-linecap="round"/><path d="M44 50v14a16 16 0 0 0 32 0v-8" fill="none" stroke="#5b6b73" stroke-width="5" stroke-linecap="round"/><circle cx="76" cy="50" r="9" fill="#d9b86a" stroke="#b8963f" stroke-width="3"/>'),
  S("m-coracao", "Coração", "medicina", "cardio coração anatomia", '<path d="M50 86C20 62 12 44 24 30c9-10 22-6 26 4 4-10 17-14 26-4 12 14 4 32-26 56z" fill="#d4707a"/><path d="M50 34v20" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>'),
  S("m-capsula", "Cápsula", "medicina", "farmaco farmacologia remédio comprimido", '<g transform="rotate(-35 50 50)"><rect x="18" y="35" width="64" height="30" rx="15" fill="#fff" stroke="#c9d3da" stroke-width="2"/><path d="M50 35H33a15 15 0 0 0 0 30h17z" fill="#e58f9b"/></g>'),
  S("m-seringa", "Seringa", "medicina", "injetável vacina procedimento", '<g transform="rotate(-40 50 50)"><rect x="26" y="40" width="42" height="20" rx="4" fill="#eaf3f7" stroke="#7fa3b5" stroke-width="3"/><rect x="14" y="46" width="14" height="8" fill="#7fa3b5"/><rect x="68" y="44" width="10" height="12" fill="#7fa3b5"/><rect x="78" y="48" width="14" height="4" fill="#b7c4cb"/><rect x="34" y="40" width="14" height="20" fill="#9bd1c0" opacity=".8"/></g>'),
  S("m-dna", "DNA", "medicina", "genética biologia molecular", '<path d="M32 10c30 20 30 30 0 40s-30 20 0 40" fill="none" stroke="#7f6fb0" stroke-width="5" stroke-linecap="round"/><path d="M68 10c-30 20-30 30 0 40s30 20 0 40" fill="none" stroke="#d4707a" stroke-width="5" stroke-linecap="round"/><path d="M40 22h20M36 38h28M36 62h28M40 78h20" stroke="#b9b0cf" stroke-width="3"/>'),
  S("m-micro", "Microscópio", "medicina", "histologia laboratório patologia", '<rect x="22" y="78" width="56" height="8" rx="3" fill="#5b6b73"/><path d="M62 78a24 24 0 0 0 0-44" fill="none" stroke="#5b6b73" stroke-width="6"/><g transform="rotate(25 44 36)"><rect x="34" y="14" width="14" height="38" rx="3" fill="#7fa3b5"/><rect x="37" y="52" width="8" height="8" fill="#5b6b73"/></g><rect x="28" y="66" width="28" height="5" fill="#9aa8af"/>'),
  S("m-cruz", "Cruz médica", "medicina", "saúde hospital urgência", '<rect x="12" y="12" width="76" height="76" rx="14" fill="#fff" stroke="#e58f9b" stroke-width="3"/><path d="M42 24h16v18h18v16H58v18H42V58H24V42h18z" fill="#e58f9b"/>'),
  S("m-prontuario", "Prontuário", "medicina", "anamnese prancheta ficha caso clínico", '<rect x="22" y="16" width="56" height="72" rx="6" fill="#fff" stroke="#b3a58c" stroke-width="3"/><rect x="38" y="10" width="24" height="12" rx="4" fill="#b3a58c"/><path d="M32 40h36M32 52h36M32 64h24" stroke="#c9d3da" stroke-width="4" stroke-linecap="round"/>'),
  S("e-livro", "Livro", "estudo", "leitura estudar caderno", '<path d="M12 24c14-6 28-6 38 2v56c-10-8-24-8-38-2z" fill="#e8b4bc"/><path d="M88 24c-14-6-28-6-38 2v56c10-8 24-8 38-2z" fill="#f3d7da"/><path d="M50 26v56" stroke="#fff" stroke-width="2"/>'),
  S("e-lapis", "Lápis", "estudo", "escrever anotar", '<g transform="rotate(45 50 50)"><rect x="40" y="10" width="20" height="62" rx="3" fill="#f2c94c"/><path d="M40 72h20l-10 18z" fill="#f3dcc0"/><path d="M45 82h10l-5 8z" fill="#444"/><rect x="40" y="10" width="20" height="10" rx="3" fill="#e58f9b"/></g>'),
  S("e-marcatexto", "Marca-texto", "estudo", "destaque grifar", '<g transform="rotate(-35 50 50)"><rect x="30" y="30" width="46" height="22" rx="5" fill="#f6e27a"/><rect x="16" y="35" width="16" height="12" fill="#9aa8af"/><rect x="76" y="36" width="10" height="10" fill="#f6e27a" opacity=".7"/></g>'),
  S("e-postit", "Post-it", "estudo", "nota lembrete recado", '<path d="M16 16h68v50L64 86H16z" fill="#f8e58c"/><path d="M64 86V66h20z" fill="#e2c85f"/><path d="M26 34h48M26 48h40" stroke="#c9ab3a" stroke-width="4" stroke-linecap="round"/>'),
  S("e-relogio", "Despertador", "estudo", "horário prazo tempo", '<circle cx="26" cy="24" r="10" fill="#e58f9b"/><circle cx="74" cy="24" r="10" fill="#e58f9b"/><circle cx="50" cy="54" r="30" fill="#fff" stroke="#e58f9b" stroke-width="5"/><path d="M50 36v18l12 8" stroke="#5b6b73" stroke-width="4" fill="none" stroke-linecap="round"/>'),
  S("e-clipe", "Clipe", "estudo", "anexo papel", '<path d="M64 26L36 58a10 10 0 0 0 14 14l32-34a16 16 0 0 0-22-22L30 54" fill="none" stroke="#9aa8af" stroke-width="5" stroke-linecap="round"/>'),
  S("e-estrela", "Estrela", "estudo", "importante destaque", '<path d="M50 10l12 26 28 4-20 20 5 28-25-14-25 14 5-28L10 40l28-4z" fill="#f2c94c"/>'),
  S("e-alfinete", "Alfinete", "estudo", "fixar marcar", '<circle cx="50" cy="32" r="18" fill="#d4707a"/><path d="M50 50v38" stroke="#7a838a" stroke-width="5" stroke-linecap="round"/><circle cx="44" cy="26" r="5" fill="#fff" opacity=".5"/>'),
  S("w-eucalipto", "Eucalipto", "wellness", "folha planta natureza", '<path d="M50 92V16" stroke="#6f9a82" stroke-width="3"/><g fill="#9cc2ad"><ellipse cx="36" cy="34" rx="12" ry="8" transform="rotate(-30 36 34)"/><ellipse cx="64" cy="44" rx="12" ry="8" transform="rotate(30 64 44)"/><ellipse cx="34" cy="58" rx="12" ry="8" transform="rotate(-30 34 58)"/><ellipse cx="66" cy="70" rx="12" ry="8" transform="rotate(30 66 70)"/><ellipse cx="50" cy="14" rx="8" ry="12"/></g>'),
  S("w-matcha", "Matcha", "wellness", "bebida café chá", '<path d="M24 34h52l-6 50H30z" fill="#b8d8a0"/><rect x="20" y="26" width="60" height="10" rx="4" fill="#f3e3e6"/><path d="M56 26l10-18" stroke="#e58f9b" stroke-width="5" stroke-linecap="round"/><path d="M50 50c-8 8 0 20 0 20s8-12 0-20z" fill="#fff" opacity=".7"/>'),
  S("w-gota", "Gota d'água", "wellness", "hidratação água", '<path d="M50 12C30 38 24 50 24 62a26 26 0 0 0 52 0c0-12-6-24-26-50z" fill="#9bc7e0"/><path d="M38 62a12 12 0 0 0 10 12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>'),
  S("w-halteres", "Halteres", "wellness", "treino academia exercício", '<g transform="rotate(-30 50 50)"><rect x="14" y="36" width="12" height="28" rx="4" fill="#e8a0ae"/><rect x="26" y="30" width="12" height="40" rx="4" fill="#e8a0ae"/><rect x="38" y="46" width="24" height="8" fill="#c9d3da"/><rect x="62" y="30" width="12" height="40" rx="4" fill="#e8a0ae"/><rect x="74" y="36" width="12" height="28" rx="4" fill="#e8a0ae"/></g>'),
  S("w-sol", "Sol", "wellness", "dia manhã energia", '<circle cx="50" cy="50" r="18" fill="#f6c85f"/><g stroke="#f6c85f" stroke-width="5" stroke-linecap="round"><path d="M50 12v10M50 78v10M12 50h10M78 50h10M23 23l7 7M70 70l7 7M77 23l-7 7M30 70l-7 7"/></g>'),
  S("b-batom", "Batom", "beauty", "maquiagem rosa", '<rect x="38" y="52" width="24" height="34" rx="4" fill="#c9a24f"/><rect x="40" y="40" width="20" height="14" fill="#8d6b2f"/><path d="M42 40V22l16-8v26z" fill="#d4707a"/>'),
  S("b-perfume", "Perfume", "beauty", "cheiro frasco", '<rect x="28" y="40" width="44" height="46" rx="8" fill="#f3d7da" stroke="#e0a8b2" stroke-width="3"/><rect x="42" y="26" width="16" height="14" fill="#c9a24f"/><rect x="38" y="14" width="24" height="12" rx="3" fill="#c9a24f"/>'),
  S("b-laco", "Laço", "beauty", "fita rosa girly", '<path d="M50 50L16 30v40z" fill="#f2a9bd"/><path d="M50 50l34-20v40z" fill="#f2a9bd"/><path d="M44 58l-8 28M56 58l8 28" stroke="#e58f9b" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="50" r="9" fill="#e58f9b"/>'),
  S("b-flor", "Flor", "beauty", "flor rosa jardim", '<g fill="#f6c1cf"><circle cx="50" cy="26" r="16"/><circle cx="74" cy="44" r="16"/><circle cx="65" cy="72" r="16"/><circle cx="35" cy="72" r="16"/><circle cx="26" cy="44" r="16"/></g><circle cx="50" cy="52" r="10" fill="#f2c94c"/>'),
  pill("t-prova", "Prova", "#e8b4bc", "#6b3b45"),
  pill("t-revisar", "Revisar", "#cfe0d2", "#3f5a47"),
  pill("t-estudar", "Estudar", "#dcd3ea", "#4a3f66"),
  pill("t-plantao", "Plantão", "#f6e5a8", "#6b5a1f"),
  pill("t-importante", "Importante", "#f2c1c1", "#7a2f2f"),
  pill("t-meta", "Meta", "#cfe3ee", "#2f5568"),
];

// Coleções ilustradas em PNG + originais + estilo planner (clipes, fotos, papéis, selos, charms, washi, marca-texto).
export const COLLECTIONS = [...MEDICAL_COLLECTIONS, ...BASE_COLLECTIONS, ...PLANNER_COLLECTIONS];
export const ILLUSTRATED: IllustratedSticker[] = [...MEDICAL_STICKERS, ...BASE_ILLUSTRATED, ...PLANNER_STICKERS];
