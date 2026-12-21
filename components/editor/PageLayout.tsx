"use client";

import { useEffect, useState } from "react";

// Largura da área de escrita, espaço entre parágrafos e fontes: preferência do aparelho, vale para todos os cadernos.
const KEY = "mednotes-page-layout";
const WIDTHS = [
  { id: "narrow", name: "Estreita" },
  { id: "medium", name: "Média" },
  { id: "wide", name: "Larga" },
  { id: "full", name: "Tela cheia" },
] as const;
const GAPS = [
  { id: "compact", name: "Compacto" },
  { id: "normal", name: "Normal" },
  { id: "airy", name: "Amplo" },
] as const;
// Fontes para títulos e anotações. As regras de cada uma estão em app/page-layout.css (html[data-ft] e html[data-fb]).
const FONTS = [
  { id: "default", name: "Padrão", family: "", stack: "inherit" },
  { id: "playfair", name: "Playfair", family: "Playfair Display", stack: "'Playfair Display', Georgia, serif" },
  { id: "cormorant", name: "Cormorant", family: "Cormorant Garamond", stack: "'Cormorant Garamond', Georgia, serif" },
  { id: "lora", name: "Lora", family: "Lora", stack: "Lora, Georgia, serif" },
  { id: "nunito", name: "Nunito", family: "Nunito", stack: "Nunito, system-ui, sans-serif" },
  { id: "caveat", name: "Caveat", family: "Caveat", stack: "Caveat, 'Segoe Print', cursive" },
  { id: "patrick", name: "Patrick Hand", family: "Patrick Hand", stack: "'Patrick Hand', 'Segoe Print', cursive" },
] as const;

type FontId = (typeof FONTS)[number]["id"];
type Prefs = { width: (typeof WIDTHS)[number]["id"]; gap: (typeof GAPS)[number]["id"]; title: FontId; body: FontId };
const DEFAULTS: Prefs = { width: "medium", gap: "normal", title: "default", body: "default" };

function read(): Prefs {
  try {
    const p = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Prefs> | null;
    return {
      width: WIDTHS.some((w) => w.id === p?.width) ? (p!.width as Prefs["width"]) : DEFAULTS.width,
      gap: GAPS.some((g) => g.id === p?.gap) ? (p!.gap as Prefs["gap"]) : DEFAULTS.gap,
      title: FONTS.some((f) => f.id === p?.title) ? (p!.title as FontId) : DEFAULTS.title,
      body: FONTS.some((f) => f.id === p?.body) ? (p!.body as FontId) : DEFAULTS.body,
    };
  } catch {
    return DEFAULTS;
  }
}

// Carrega do Google Fonts só as famílias pedidas (um único <link>, atualizado quando a escolha muda).
function loadFonts(ids: FontId[]) {
  const names: string[] = ids.map((id) => String(FONTS.find((f) => f.id === id)?.family ?? ""));
  const families = Array.from(new Set(names.filter((name) => name !== "")));
  if (families.length === 0) return;
  const href = "https://fonts.googleapis.com/css2?" + families.map((f) => "family=" + f.replace(/ /g, "+") + ":wght@400;600").join("&") + "&display=swap";
  let link = document.getElementById("mednotes-fonts") as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.id = "mednotes-fonts";
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }
  if (link.href !== href) link.href = href;
}

function apply(p: Prefs) {
  document.documentElement.dataset.pw = p.width;
  document.documentElement.dataset.pg = p.gap;
  document.documentElement.dataset.ft = p.title;
  document.documentElement.dataset.fb = p.body;
  loadFonts([p.title, p.body]);
}

// Aplica a preferência assim que o app abre (montado uma vez no layout).
export function PageLayoutApply() {
  useEffect(() => apply(read()), []);
  return null;
}

// Botões da aba "Aa" do editor.
export function PageLayoutPicker() {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  useEffect(() => {
    setPrefs(read());
    // Carrega todas as fontes ao abrir a aba, para cada botão aparecer na sua própria letra.
    loadFonts(FONTS.map((f) => f.id));
  }, []);
  const set = (next: Partial<Prefs>) => {
    const merged = { ...prefs, ...next };
    setPrefs(merged);
    apply(merged);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(merged));
    } catch {
      /* sem armazenamento: vale só nesta sessão */
    }
  };
  return (
    <>
      <p className="sheet-label">Largura da página</p>
      <div className="sheet-row">
        {WIDTHS.map((w) => (
          <button type="button" key={w.id} className={prefs.width === w.id ? "chip on" : "chip"} onClick={() => set({ width: w.id })}>
            {w.name}
          </button>
        ))}
      </div>
      <p className="sheet-label">Espaço entre parágrafos</p>
      <div className="sheet-row">
        {GAPS.map((g) => (
          <button type="button" key={g.id} className={prefs.gap === g.id ? "chip on" : "chip"} onClick={() => set({ gap: g.id })}>
            {g.name}
          </button>
        ))}
      </div>
      <p className="sheet-label">Fonte dos títulos</p>
      <div className="sheet-row">
        {FONTS.map((f) => (
          <button type="button" key={f.id} className={prefs.title === f.id ? "chip on" : "chip"} style={{ fontFamily: f.stack }} onClick={() => set({ title: f.id })}>
            {f.name}
          </button>
        ))}
      </div>
      <p className="sheet-label">Fonte das anotações</p>
      <div className="sheet-row">
        {FONTS.map((f) => (
          <button type="button" key={f.id} className={prefs.body === f.id ? "chip on" : "chip"} style={{ fontFamily: f.stack }} onClick={() => set({ body: f.id })}>
            {f.name}
          </button>
        ))}
      </div>
    </>
  );
}
