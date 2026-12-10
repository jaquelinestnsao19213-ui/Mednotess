// Coleções ilustradas em PNG (fundo transparente), guardadas em public/stickers.
import type { IllustratedSticker } from "./sticker-collections";

export const MEDICAL_COLLECTIONS = [
  { id: "ilu-anatomia", label: "Anatomia" },
  { id: "ilu-laboratorio", label: "Laboratório" },
  { id: "ilu-farmacologia", label: "Farmacologia" },
  { id: "ilu-selos", label: "Selos YA" },
  { id: "ilu-papelaria", label: "Papelaria dourada" },
];

const group = (collection: string, prefix: string, tags: string, list: [string, string][]): IllustratedSticker[] =>
  list.map(([file, name]) => ({
    id: "il-" + prefix + "-" + file,
    name,
    collection,
    tags,
    src: "/stickers/" + prefix + "-" + file + ".png",
  }));

export const MEDICAL_STICKERS: IllustratedSticker[] = [
  ...group("ilu-anatomia", "anat", "anatomia medicina órgão", [
    ["coracao", "Coração anatômico"], ["pulmoes", "Pulmões"], ["cerebro", "Cérebro"], ["rim", "Rim em corte"], ["figado", "Fígado"],
    ["estomago", "Estômago"], ["utero", "Útero e ovários"], ["femur", "Fêmur"], ["olho", "Olho em corte"],
  ]),
  ...group("ilu-laboratorio", "lab", "laboratório medicina exame", [
    ["microscopio", "Microscópio"], ["tubos-coleta", "Tubos de coleta"], ["placa-petri", "Placa de Petri"], ["erlenmeyer", "Erlenmeyer"], ["micropipeta", "Micropipeta"],
    ["lamina", "Lâmina"], ["centrifuga", "Centrífuga"], ["bequer", "Béquer"], ["estante-tubos", "Estante de tubos"],
  ]),
  ...group("ilu-farmacologia", "farma", "farmacologia farmaco remédio medicina", [
    ["cartela", "Cartela de comprimidos"], ["capsulas", "Cápsulas"], ["frasco-ambar", "Frasco âmbar"], ["ampola", "Ampola"], ["frasco-ampola", "Frasco-ampola"],
    ["seringa", "Seringa"], ["conta-gotas", "Conta-gotas"], ["inalador", "Inalador"], ["almofariz", "Almofariz e pistilo"],
  ]),
  ...group("ilu-selos", "selo", "selo cera monograma", [
    ["creme", "Selo creme"], ["rose", "Selo rosé"], ["vinho", "Selo vinho"], ["malva", "Selo malva"], ["champanhe", "Selo champanhe"],
    ["verde", "Selo verde"], ["lilas", "Selo lilás"], ["chocolate", "Selo chocolate"], ["nude", "Selo nude"],
  ]),
  ...group("ilu-papelaria", "papel", "papelaria planner dourado", [
    ["sinete", "Sinete"], ["pinca", "Pinça"], ["estrela", "Estrela"], ["binder", "Binder clip"], ["clipe", "Clipe dourado"],
    ["percevejo", "Percevejo"], ["washi", "Fita washi"], ["prancheta", "Prancheta"], ["roseta", "Roseta"],
  ]),
];
